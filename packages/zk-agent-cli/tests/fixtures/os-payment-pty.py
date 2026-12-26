"""Test-only real POSIX PTY; synthetic inputs only, never an operator automation tool."""
import errno
import hashlib
import json
import os
import pty
import re
import selectors
import signal
import subprocess
import sys
import termios
import time


def main():
    spec = json.load(sys.stdin)
    fixture = json.load(open(os.environ['TEST_OS_FIXTURE'], encoding='utf-8'))
    secrets = [fixture['privateKey'], fixture['privateKey'][2:], fixture['passphrase'], 'WRONG-SYNTHETIC-only']
    answers = {'privateKey': fixture['privateKey'], 'passphrase': fixture['passphrase'],
               'wrongPassword': 'WRONG-SYNTHETIC-only', 'decline': 'no'}
    master, slave = pty.openpty()
    initial = termios.tcgetattr(slave)
    child = None
    selector = selectors.DefaultSelector()
    transcript, stdout, pending = bytearray(), bytearray(), bytearray()
    matched, raw_checks = 0, []
    try:
        child = subprocess.Popen(spec['command'], stdin=slave, stderr=slave, stdout=subprocess.PIPE,
                                 cwd=spec['cwd'], env=os.environ.copy(), start_new_session=True)
        os.set_blocking(master, False)
        os.set_blocking(child.stdout.fileno(), False)
        selector.register(master, selectors.EVENT_READ, 'terminal')
        selector.register(child.stdout, selectors.EVENT_READ, 'stdout')
        deadline = time.monotonic() + 40
        while True:
            if time.monotonic() > deadline:
                raise RuntimeError('PTY acceptance timed out')
            for key, _ in selector.select(0.05):
                fd = key.fd
                try:
                    data = os.read(fd, 65536)
                except OSError as error:
                    if error.errno in (errno.EAGAIN, errno.EIO):
                        continue
                    raise
                if not data:
                    selector.unregister(key.fileobj)
                    continue
                if key.data == 'stdout':
                    stdout.extend(data)
                else:
                    transcript.extend(data)
                    pending.extend(data)
            if len(stdout) + len(transcript) > 1024 * 1024:
                raise RuntimeError('PTY acceptance output exceeded bound')
            if matched < len(spec['steps']):
                step = spec['steps'][matched]
                marker = step['prompt'].encode('utf-8')
                # Wait for the complete prompt suffix: it is emitted only after
                # setRawMode(true), not merely the preceding public review text.
                if marker in pending:
                    attrs = termios.tcgetattr(slave)
                    hidden = not attrs[3] & (termios.ECHO | termios.ICANON)
                    raw_checks.append(hidden)
                    if not hidden:
                        raise RuntimeError('PTY prompt was not in hidden raw mode')
                    if step.get('action') == 'sigterm':
                        os.kill(child.pid, signal.SIGTERM)
                    elif step.get('action') == 'ctrl-c':
                        os.write(master, b'\x03')
                    else:
                        answer = step['answer']
                        if answer == 'approval':
                            match = re.search(rb'Type (approve [a-f0-9]{8}) to approve', pending)
                            if not match:
                                raise RuntimeError('PTY approval token missing')
                            value = match.group(1).decode('ascii')
                        else:
                            value = answers[answer]
                        os.write(master, value.encode('utf-8') + b'\r')
                    pending.clear()
                    matched += 1
            if child.poll() is not None:
                # Collect pipe/PTY bytes already queued at exit; keep the slave
                # open so terminal restoration can be checked before cleanup.
                for fd, target in [(master, transcript), (child.stdout.fileno(), stdout)]:
                    while True:
                        try:
                            data = os.read(fd, 65536)
                        except OSError as error:
                            if error.errno in (errno.EAGAIN, errno.EIO):
                                break
                            raise
                        if not data:
                            break
                        target.extend(data)
                break
        if matched != len(spec['steps']):
            raise RuntimeError('PTY exited before all expected prompts')
        if any(secret.encode('utf-8') in transcript or secret.encode('utf-8') in stdout for secret in secrets):
            raise RuntimeError('PTY synthetic secret appeared in output')
        restored = termios.tcgetattr(slave) == initial
        if not restored:
            raise RuntimeError('PTY terminal attributes were not restored')
        print(json.dumps({'exitCode': child.returncode, 'stdout': stdout.decode('utf-8'),
                          'promptsMatched': matched, 'hiddenRawModeChecks': raw_checks,
                          'terminalRestored': restored, 'syntheticSecretLeaks': False,
                          'terminalOutputSha256': hashlib.sha256(transcript).hexdigest()}))
    finally:
        if child is not None:
            if child.poll() is None:
                os.killpg(child.pid, signal.SIGKILL)
            child.wait()
            child.stdout.close()
        termios.tcsetattr(slave, termios.TCSANOW, initial)
        selector.close()
        os.close(slave)
        os.close(master)


if __name__ == '__main__':
    try:
        main()
    except Exception:
        # Never emit captured terminal bytes, command args or synthetic secrets
        # in a Python exception/traceback; the Node test reports only this code.
        print(json.dumps({'error': 'PTY_ACCEPTANCE_FAILED'}))
        sys.exit(1)
