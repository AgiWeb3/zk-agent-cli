import { AgentError, writeLocalFileDurably } from '@zk-agent/agent-core';
import { getAddress, isKeystoreJson, Wallet, type HDNodeWallet, type Signer } from 'ethers';

import { osSignerPath, readOsOperatorFile } from './os-payment-files.js';
import type { OperatorTerminal } from './operator-terminal.js';

export interface UnlockedOsPaymentSigner {
  signer: Pick<Signer, 'getAddress' | 'signTransaction'>;
  dispose(): void;
}
function failed(code: string, message: string): never { throw new AgentError(code, message); }
function readKeystore(name: string): { json: string; address: string } {
  const json = readOsOperatorFile(osSignerPath(name), true);
  try {
    if (!isKeystoreJson(json)) throw new Error('Invalid keystore');
    const data = JSON.parse(json);
    if (typeof data.address !== 'string' || !/^[a-fA-F0-9]{40}$/.test(data.address)) throw new Error('Missing address');
    return { json, address: getAddress(`0x${data.address}`) };
  } catch {
    return failed('OS_PAYMENT_KEYSTORE_INVALID', 'The selected OS signer is not a valid JSON Keystore. No legacy decryption fallback exists.');
  }
}
export function showOsPaymentSigner(name: string) {
  const { address } = readKeystore(name);
  return { name, address, format: 'password-encrypted-json-keystore' as const, passwordStored: false as const };
}

/** Called only by the explicit local operator command, never by an agent tool. */
export async function importOsPaymentSigner(name: string, terminal: OperatorTerminal) {
  terminal.assertInteractive();
  // Validate the name before prompting, but do not initialize legacy storage.
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(name)) {
    return failed('OS_PAYMENT_SIGNER_NAME_INVALID', 'Use a bounded alphanumeric OS signer name, with optional underscores or hyphens.');
  }
  let privateKey = '', password = '', confirmation = '';
  let wallet: Wallet | undefined;
  try {
    privateKey = await terminal.readSecret('Dedicated TEST EOA private key (hidden; never use your main wallet): ');
    if (!/^0x[a-fA-F0-9]{64}$/.test(privateKey)) throw new Error('Invalid key');
    wallet = new Wallet(privateKey);
    privateKey = '';
    password = await terminal.readSecret('New independent Keystore passphrase (at least 16 characters, hidden): ');
    if (password.length < 16 || password.length > 1024) {
      return failed('OS_PAYMENT_PASSPHRASE_INVALID', 'Use an independent passphrase of 16-1024 characters. Nothing was imported.');
    }
    confirmation = await terminal.readSecret('Confirm Keystore passphrase (hidden): ');
    if (password !== confirmation) {
      return failed('OS_PAYMENT_PASSPHRASE_MISMATCH', 'Passphrases did not match. Nothing was imported.');
    }
    const json = await wallet.encrypt(password);
    const file = osSignerPath(name, true);
    if (!writeLocalFileDurably(file, json, { exclusive: true })) {
      return failed('OS_PAYMENT_SIGNER_EXISTS', 'That OS signer name already exists and was not replaced. Select it with show or use a different explicit name.');
    }
    return { name, address: wallet.address, format: 'password-encrypted-json-keystore' as const,
      passwordStored: false as const, imported: true as const };
  } catch (error) {
    if (error instanceof AgentError) throw error;
    return failed('OS_PAYMENT_KEYSTORE_IMPORT_FAILED', 'Unable to import the test signer safely. Secrets and underlying error data are not displayed.');
  } finally {
    // JavaScript strings/ethers objects cannot promise deterministic memory erasure.
    privateKey = ''; password = ''; confirmation = ''; wallet = undefined;
  }
}

/** Short-lived, one-signature handle. Neither the wallet nor its private key escapes. */
export async function unlockOsPaymentSigner(name: string, terminal: OperatorTerminal): Promise<UnlockedOsPaymentSigner> {
  terminal.assertInteractive();
  const { json, address } = readKeystore(name);
  let password = '';
  let wallet: Wallet | HDNodeWallet | undefined;
  try {
    password = await terminal.readSecret('Unlock this OS signer for ONE approved payment (hidden): ');
    wallet = await Wallet.fromEncryptedJson(json, password);
    if (wallet.address !== address) throw new Error('Address mismatch');
  } catch (error) {
    wallet = undefined;
    if (error instanceof AgentError &&
        ['OS_PAYMENT_INPUT_CANCELLED', 'OS_PAYMENT_TERMINAL_FAILED'].includes(error.code)) throw error;
    return failed('OS_PAYMENT_KEYSTORE_UNLOCK_FAILED', 'Unable to unlock the selected signer. No signing or submission attempt was made.');
  } finally { password = ''; }
  return {
    signer: {
      async getAddress() { return address; },
      async signTransaction(transaction) {
        const current = wallet;
        wallet = undefined;
        if (!current) return failed('OS_PAYMENT_SIGNER_CLOSED', 'The one-payment signer is closed; no second signature is allowed.');
        try { return await current.signTransaction(transaction); }
        catch { return failed('OS_PAYMENT_SIGNING_FAILED', 'The approved payment could not be signed. Underlying signer data is not displayed.'); }
      }
    },
    dispose() { wallet = undefined; }
  };
}
