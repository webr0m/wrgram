import { createHash } from 'node:crypto';

/** An existing engine may only be upgraded from bytes that were explicitly reviewed. */
export function assertReviewedCallUpgrade(original, desired, reviewedHash) {
  if (original === null || original.equals(desired)) return;
  const actual = createHash('sha256').update(original).digest('hex');
  if (!/^[a-f0-9]{64}$/.test(reviewedHash ?? '') || reviewedHash !== actual) {
    throw new Error('A different call engine already exists on the server. Review it and supply --expected-calls-sha256=<reviewed hash>.');
  }
}

/** Detect a complete prior integration instead of inserting the six RPC methods twice. */
export function hasCompleteCallRpc(source) {
  const methods = [...(source.match(/export const WEB_METHODS = \[([\s\S]*?)\] as const/)?.[1] ?? '').matchAll(/'([^']+)'/g)].map(match => match[1]);
  const extra = ['call.capabilities', 'call.accept', 'call.state', 'call.signal', 'call.end', 'call.ping'];
  if (!extra.some(method => methods.includes(method))) return false;
  for (const method of ['call.open', ...extra]) {
    if (methods.filter(value => value === method).length !== 1 ||
        source.split(`case '${method}':`).length !== 2) {
      throw new Error('Partial or duplicate deployed call RPC integration: ' + method);
    }
  }
  return true;
}
