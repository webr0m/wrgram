import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import ast from 'ts-ast-api';

const text = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const json = file => JSON.parse(text(file));

describe('reviewed dependency maintenance', () => {
  it('retains the real JavaScript AST API independently of the typecheck compiler', () => {
    expect(json('package.json').devDependencies['ts-ast-api']).toBe('npm:typescript@5.9.3');
    expect(text('scripts/check-web-parity.mjs')).toContain("from 'ts-ast-api'");
    const tree = ast.createSourceFile('audit.ts', "invoke({ _: 'getMe', unexpected: true });", ast.ScriptTarget.Latest, true);
    const fields = [];
    const visit = node => {
      if (ast.isPropertyAssignment(node)) fields.push(node.name.getText(tree));
      ast.forEachChild(node, visit);
    };
    visit(tree);
    expect(fields).toEqual(['_', 'unexpected']);
  });
  it('keeps prebuilt TDLib and its generated Node types at the same version', () => {
    const api = json('apps/api/package.json');
    expect(api.dependencies['prebuilt-tdlib']).toBe(api.devDependencies['@prebuilt-tdlib/types']);
  });
  it('keeps the two mtcute packages and shared web/mobile dependencies in sync', () => {
    const web = json('apps/web/package.json'), mobile = json('apps/mobile-ui/package.json');
    expect(web.dependencies['@mtcute/core']).toBe(web.dependencies['@mtcute/web']);
    for (const name of ['react', 'react-dom', 'lucide-react']) expect(web.dependencies[name]).toBe(mobile.dependencies[name]);
    for (const name of ['vite', '@vitejs/plugin-react']) expect(web.devDependencies[name]).toBe(mobile.devDependencies[name]);
  });
  it('uses read-only CI and no deployment, signing or privileged PR event', () => {
    const workflow = text('.github/workflows/validation.yml');
    expect(workflow).toContain('contents: read');
    expect(workflow).toContain('persist-credentials: false');
    expect(workflow).toContain('pnpm install --frozen-lockfile');
    expect(workflow).not.toMatch(/pull_request_target|\$\{\{\s*secrets\.|wrangler deploy|bundleRelease|gh pr merge/);
  });
  it('never approves, force pushes, or merges TDLib proposals', () => {
    const source = text('scripts/tdlib-pull-request.mjs');
    expect(source).toContain("'--draft'");
    expect(source).toContain("'workflow', 'run', 'validation.yml'");
    expect(source).not.toMatch(/['"]--force|['"]merge['"]|['"]approve['"]/);
  });
  it('rejects local major jumps and runs Corepack without a Windows shell', () => {
    const source = text('scripts/update-dependencies.mjs');
    expect(source).toContain("value.current.split('.')[0] !== value.latest.split('.')[0]");
    expect(source).toContain("name === 'pnpm'");
    expect(source).not.toContain('shell: true');
  });
});
