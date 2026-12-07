import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const rules = readFileSync(new URL('../apps/web/public/_headers', import.meta.url), 'utf8');
function headersFor(path) {
  const headers = new Map();
  let matches = false;
  for (const line of rules.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      matches = line.endsWith('*') ? path.startsWith(line.slice(0, -1)) : path === line;
    } else if (matches) {
      const value = line.trim();
      if (value.startsWith('! ')) { headers.delete(value.slice(2)); continue; }
      const colon = value.indexOf(':');
      const name = value.slice(0, colon), content = value.slice(colon + 1).trim();
      headers.set(name, headers.has(name) ? `${headers.get(name)}, ${content}` : content);
    }
  }
  return headers;
}
describe('políticas del cliente web usado en Windows', () => {
  it('permite solicitar medios solo al propio origen, sin la política heredada de denegación', () => {
    const headers = headersFor('/app/');
    expect(headers.get('Permissions-Policy')).toBe('camera=(self), microphone=(self), geolocation=(self)');
    const csp = headers.get('Content-Security-Policy');
    expect(csp).not.toContain(',');
    for (const rule of ["style-src 'self' 'unsafe-inline'", "media-src 'self' blob:", "worker-src 'self' blob:", "connect-src 'self'", "frame-ancestors 'none'"]) expect(csp).toContain(rule);
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
  });
  it.each(['/', '/demo/', '/android/privacy/'])('conserva las restricciones fuera de la app: %s', path => {
    const headers = headersFor(path);
    expect(headers.get('Permissions-Policy')).toBe('camera=(), microphone=(), geolocation=()');
    expect(headers.get('Content-Security-Policy')).not.toContain('unsafe-inline');
  });
});
