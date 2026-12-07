import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { assertReviewedCallUpgrade, hasCompleteCallRpc } from './deploy-web-calls-policy.mjs';

describe('reviewed gateway upgrades', () => {
  const prior = Buffer.from('installed engine');
  const desired = Buffer.from('audited engine');
  const hash = createHash('sha256').update(prior).digest('hex');
  it('permits a first install or identical bytes without an override', () => {
    expect(() => assertReviewedCallUpgrade(null, desired)).not.toThrow();
    expect(() => assertReviewedCallUpgrade(desired, desired)).not.toThrow();
  });
  it('refuses an unreviewed existing engine', () => {
    expect(() => assertReviewedCallUpgrade(prior, desired)).toThrow('Review');
    expect(() => assertReviewedCallUpgrade(prior, desired, 'invalid')).toThrow('Review');
  });
  it('accepts only the exact reviewed bytes, not an engine changed after review', () => {
    expect(() => assertReviewedCallUpgrade(prior, desired, hash)).not.toThrow();
    expect(() => assertReviewedCallUpgrade(Buffer.from('changed on server'), desired, hash)).toThrow('Review');
  });
});

describe('idempotent call RPC deployment', () => {
  const methods = ['call.open', 'call.capabilities', 'call.accept', 'call.state', 'call.signal', 'call.end', 'call.ping'];
  const source = `export const WEB_METHODS = [${methods.map(method => `'${method}'`).join(',')}] as const;\n` +
    methods.map(method => `case '${method}':`).join('\n');
  it('recognizes an existing integration without inserting more methods', () => {
    expect(hasCompleteCallRpc(source)).toBe(true);
  });
  it('permits preparing the first integration', () => {
    expect(hasCompleteCallRpc("export const WEB_METHODS = ['call.open'] as const;")).toBe(false);
  });
  it('refuses partial and duplicate integrations', () => {
    expect(() => hasCompleteCallRpc(source.replace("'call.ping'", "''"))).toThrow();
    expect(() => hasCompleteCallRpc(source.replace("['call.open'", "['call.capabilities','call.open'"))).toThrow();
    expect(() => hasCompleteCallRpc(source.replace("case 'call.end':", ''))).toThrow();
  });
});
