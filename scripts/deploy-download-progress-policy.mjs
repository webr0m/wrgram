/** Reject an unrelated production tree; line endings alone are not a source change. */
export function approvedProgressPayload(remote, baseline, desired) {
  const normalize = value => value.toString('utf8').replaceAll('\r\n', '\n');
  if (normalize(remote) !== normalize(baseline) && normalize(remote) !== normalize(desired)) {
    throw new Error('Production source differs from the reviewed baseline; refusing replacement.');
  }
  return Buffer.from(desired);
}
