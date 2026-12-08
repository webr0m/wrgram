import { describe, expect, it } from 'vitest';
import { approvedProgressPayload } from './deploy-download-progress-policy.mjs';

describe('scoped download progress rollout', () => {
  const bytes = text => Buffer.from(text);
  it('accepts the exact reviewed baseline', () => {
    expect(approvedProgressPayload(bytes('before'), bytes('before'), bytes('after'))).toEqual(bytes('after'));
  });
  it('accepts only line-ending differences', () => {
    expect(approvedProgressPayload(bytes('before\r\n'), bytes('before\n'), bytes('after\n'))).toEqual(bytes('after\n'));
  });
  it('allows an already installed identical payload', () => {
    expect(approvedProgressPayload(bytes('after'), bytes('before'), bytes('after'))).toEqual(bytes('after'));
  });
  it('refuses to overwrite concurrent or unreviewed changes', () => {
    expect(() => approvedProgressPayload(bytes('foreign'), bytes('before'), bytes('after'))).toThrow('refusing replacement');
  });
});
