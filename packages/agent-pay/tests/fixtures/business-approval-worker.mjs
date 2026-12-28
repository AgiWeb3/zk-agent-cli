import fs from 'node:fs';
import { createLocalBusinessPaymentApprovalStore } from '../../src/business-approval.ts';
import { businessScope } from './business-payment.mjs';
import { approvalClock, approvalExpiry, approvalReview } from './business-approval.mjs';
const [operation, boundary, collection = 'business-payment-approvals'] = process.argv.slice(2);
if (boundary) {
  const link = fs.linkSync;
  fs.linkSync = (source, destination) => {
    if (destination.includes(`/${collection}/`) && destination.endsWith('.json')) {
      if (boundary === 'after') link(source, destination);
      // IPC is async; the parent observes a durable sentinel before SIGKILL instead.
      fs.writeFileSync(`${process.env.ZK_AGENT_STORAGE_DIR}/boundary`, boundary);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
    }
    return link(source, destination);
  };
}
const store = createLocalBusinessPaymentApprovalStore({ scope: businessScope, now: () => approvalClock });
try {
  const review = approvalReview();
  const result = operation === 'verify' ? await store.verifyApproval(review)
    : operation === 'revoke' ? await store.revoke(review.terms) : await store.approve(review, approvalExpiry);
  process.stdout.write(JSON.stringify({ ok: true, ...(operation === 'verify' ? { approved: result } : {}) }));
} catch (error) {
  process.stdout.write(JSON.stringify({ ok: false, code: error.code }));
}
