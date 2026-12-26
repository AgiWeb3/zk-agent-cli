import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildAssetsRecommendedCommand,
  buildDefaultsRecommendedCommand,
  buildOwnedTokensRecommendedCommand,
  buildResolveTokenRecommendedCommand,
  buildSuiteRecommendedCommand,
  buildTokensRecommendedCommand,
  buildWalletCreateRecommendedCommand,
  buildWalletCreateRemoteRecommendedCommand,
  buildWalletListRecommendedCommand,
  buildWalletNextRecommendedCommand,
  buildWalletRequestApproveRecommendedCommand,
  buildWalletRequestAwaitLocalRecommendedCommand,
  buildWalletRequestRelayApproveRecommendedCommand,
  buildWalletRequestRelayPublishRecommendedCommand,
  buildWalletRequestRelayStatusRecommendedCommand,
  buildWalletRequestShowRecommendedCommand,
  buildWalletRestoreRecommendedCommand,
  buildWalletSignerAttachRecommendedCommand,
  buildWalletSignerRemoveRecommendedCommand,
  buildWalletSignerShowRecommendedCommand,
  buildWalletStatusRecommendedCommand,
  buildWalletReapproveRecommendedCommand,
  buildWalletReapproveRemoteRecommendedCommand,
  buildWorkflowDeleteRecommendedCommand,
  buildWorkflowListRecommendedCommand,
  buildWorkflowNextRecommendedCommand,
  buildWorkflowResumeRecommendedCommand,
  buildWorkflowShowRecommendedCommand,
  buildWorkflowStatusRecommendedCommand
} from '../src/lib/recommended-commands.ts';

test('recommended defaults command uses the registry readout', () => {
  assert.equal(buildDefaultsRecommendedCommand(), 'zk-agent defaults');
});

test('recommended suite command preserves non-default wallet and chain context', () => {
  assert.equal(buildSuiteRecommendedCommand(), 'zk-agent suite');
  assert.equal(buildSuiteRecommendedCommand('main', 'zksync-era-testnet'), 'zk-agent suite');
  assert.equal(
    buildSuiteRecommendedCommand('main', 'zksync-sepolia'),
    'zk-agent suite --chain zksync-sepolia'
  );
  assert.equal(
    buildSuiteRecommendedCommand('ops-wallet', 'zksync-era'),
    'zk-agent suite --wallet ops-wallet --chain zksync-era'
  );
  assert.equal(
    buildSuiteRecommendedCommand('ops-wallet', 'zksync-era', { includeOnboarding: true }),
    'zk-agent suite --wallet ops-wallet --chain zksync-era --include-onboarding'
  );
});

test('recommended wallet create command uses await-local flow', () => {
  assert.equal(buildWalletCreateRecommendedCommand(), 'zk-agent wallet create --await-local');
  assert.equal(
    buildWalletCreateRecommendedCommand('sponsored'),
    'zk-agent wallet create --await-local --paymaster-mode sponsored'
  );
  assert.equal(
    buildWalletCreateRecommendedCommand(undefined, 'ops-wallet'),
    'zk-agent wallet create --name ops-wallet --await-local'
  );
});

test('recommended wallet create remote command can preserve wallet name and request shape', () => {
  assert.equal(
    buildWalletCreateRemoteRecommendedCommand('http://127.0.0.1:4445'),
    'zk-agent wallet create --relay-url http://127.0.0.1:4445 --wait-relay --prompt-code'
  );
  assert.equal(
    buildWalletCreateRemoteRecommendedCommand(
      'http://127.0.0.1:4445',
      'approval-based',
      'ops-wallet',
      'eoa'
    ),
    'zk-agent wallet create --name ops-wallet --account-kind eoa --relay-url http://127.0.0.1:4445 --wait-relay --prompt-code --paymaster-mode approval-based'
  );
  assert.equal(
    buildWalletCreateRemoteRecommendedCommand(
      'http://127.0.0.1:4445',
      'approval-based',
      'ops-wallet',
      'eoa',
      {
        requestCreatedAt: '2026-08-10T00:00:00.000Z',
        sessionPolicies: {
          expiresAt: '2026-08-10T12:00:00.000Z',
          transfers: [{ to: '0x3333333333333333333333333333333333333333' }],
          contractCalls: []
        }
      }
    ),
    'zk-agent wallet create --name ops-wallet --account-kind eoa --session-hours 12 --allow-transfer-to 0x3333333333333333333333333333333333333333 --disallow-contract-calls --relay-url http://127.0.0.1:4445 --wait-relay --prompt-code --paymaster-mode approval-based'
  );
});

test('recommended wallet list command shows stored wallets', () => {
  assert.equal(buildWalletListRecommendedCommand(), 'zk-agent wallet list');
});

test('recommended wallet next command includes wallet name', () => {
  assert.equal(
    buildWalletNextRecommendedCommand('main'),
    'zk-agent wallet next --name main'
  );
});

test('recommended wallet status command includes wallet name', () => {
  assert.equal(
    buildWalletStatusRecommendedCommand('main'),
    'zk-agent wallet status --name main'
  );
});

test('recommended wallet signer commands include wallet name and placeholder key input', () => {
  assert.equal(
    buildWalletSignerShowRecommendedCommand('main'),
    'zk-agent wallet signer show --name main'
  );
  assert.equal(
    buildWalletSignerAttachRecommendedCommand('main'),
    'zk-agent wallet signer attach --name main --private-key <hex>'
  );
  assert.equal(
    buildWalletSignerRemoveRecommendedCommand('main'),
    'zk-agent wallet signer remove --name main'
  );
});

test('recommended assets command includes wallet name', () => {
  assert.equal(
    buildAssetsRecommendedCommand('main'),
    'zk-agent assets --wallet main'
  );
});

test('recommended token discovery commands include wallet or chain context', () => {
  assert.equal(
    buildOwnedTokensRecommendedCommand('main'),
    'zk-agent tokens --wallet main --owned'
  );
  assert.equal(
    buildTokensRecommendedCommand('zksync-sepolia'),
    'zk-agent tokens --chain zksync-sepolia'
  );
  assert.equal(
    buildResolveTokenRecommendedCommand('zksync-sepolia'),
    'zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>'
  );
  assert.equal(
    buildTokensRecommendedCommand('zksync-sepolia', 'USDC'),
    'zk-agent tokens --chain zksync-sepolia --symbol USDC'
  );
  assert.equal(
    buildResolveTokenRecommendedCommand('zksync-sepolia', 'USDC'),
    'zk-agent resolve-token --chain zksync-sepolia --symbol USDC'
  );
  assert.equal(
    buildTokensRecommendedCommand(
      'zksync-sepolia',
      'USDC',
      'paymaster-fee-token',
      'token-directory'
    ),
    'zk-agent tokens --chain zksync-sepolia --symbol USDC --role paymaster-fee-token --source token-directory'
  );
  assert.equal(
    buildResolveTokenRecommendedCommand(
      'zksync-sepolia',
      'USDC',
      'paymaster-fee-token',
      'token-directory'
    ),
    'zk-agent resolve-token --chain zksync-sepolia --symbol USDC --role paymaster-fee-token --source token-directory'
  );
});

test('recommended wallet reapprove command includes await-local flow', () => {
  assert.equal(
    buildWalletReapproveRecommendedCommand('main'),
    'zk-agent wallet reapprove --name main --await-local'
  );
  assert.equal(
    buildWalletReapproveRemoteRecommendedCommand('main', 'http://127.0.0.1:4445', {
      requestCreatedAt: '2026-08-10T00:00:00.000Z',
      sessionPolicies: {
        expiresAt: '2026-08-10T06:00:00.000Z',
        transfers: [],
        contractCalls: [{ address: '0x4444444444444444444444444444444444444444' }]
      }
    }),
    'zk-agent wallet reapprove --name main --session-hours 6 --disallow-transfers --allow-contract 0x4444444444444444444444444444444444444444 --relay-url http://127.0.0.1:4445 --wait-relay --prompt-code'
  );
});

test('recommended wallet request await-local command includes request id', () => {
  assert.equal(
    buildWalletRequestAwaitLocalRecommendedCommand('req123'),
    'zk-agent wallet request await-local --request-id req123'
  );
});

test('recommended wallet request show command includes request id', () => {
  assert.equal(
    buildWalletRequestShowRecommendedCommand('req123'),
    'zk-agent wallet request show --request-id req123'
  );
});

test('recommended wallet request approve command includes request id and payload ref', () => {
  assert.equal(
    buildWalletRequestApproveRecommendedCommand('req123'),
    'zk-agent wallet request approve --request-id req123 --payload @approved-session.json'
  );
});

test('recommended wallet restore command includes payload ref and restored name', () => {
  assert.equal(
    buildWalletRestoreRecommendedCommand('main'),
    'zk-agent wallet restore --payload @wallet-export.json --name main-restored'
  );
});

test('recommended workflow checkpoint commands include request id', () => {
  assert.equal(buildWorkflowListRecommendedCommand(), 'zk-agent workflow list');
  assert.equal(
    buildWorkflowShowRecommendedCommand('wf123'),
    'zk-agent workflow show --request-id wf123'
  );
  assert.equal(
    buildWorkflowStatusRecommendedCommand('wf123'),
    'zk-agent workflow status --request-id wf123'
  );
  assert.equal(
    buildWorkflowNextRecommendedCommand('wf123'),
    'zk-agent workflow next --request-id wf123'
  );
  assert.equal(
    buildWorkflowResumeRecommendedCommand('wf123'),
    'zk-agent workflow resume --request-id wf123'
  );
  assert.equal(
    buildWorkflowDeleteRecommendedCommand('wf123'),
    'zk-agent workflow delete --request-id wf123'
  );
});

test('recommended wallet request relay publish command includes request id and relay url', () => {
  assert.equal(
    buildWalletRequestRelayPublishRecommendedCommand('req123', 'http://127.0.0.1:4445'),
    'zk-agent wallet request relay-publish --request-id req123 --relay-url http://127.0.0.1:4445'
  );
});

test('recommended wallet request relay status command includes request id and relay url', () => {
  assert.equal(
    buildWalletRequestRelayStatusRecommendedCommand('req123', 'http://127.0.0.1:4445'),
    'zk-agent wallet request relay-status --request-id req123 --relay-url http://127.0.0.1:4445'
  );
});

test('recommended wallet request relay approve command includes request id and relay url', () => {
  assert.equal(
    buildWalletRequestRelayApproveRecommendedCommand('req123', 'http://127.0.0.1:4445'),
    'zk-agent wallet request approve --request-id req123 --relay-url http://127.0.0.1:4445 --code <code> --wait'
  );
});
