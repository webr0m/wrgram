import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..');
const read = path => readFileSync(resolve(root, path), 'utf8');
const retired = JSON.parse(read('scripts/legacy-desktop-vitetest-exclusions.json'));

describe('migration desktop MTProto → PWA compartida', () => {
  it('solo aparta auditorías que apuntan a fuentes C# retiradas y no eran coleccionables', () => {
    expect(retired.length).toBe(83);
    for (const { test, missing } of retired) {
      expect(existsSync(resolve(root, test)), test).toBe(true);
      expect(read(test), `${test} ya no cita su fuente antigua`).toContain(missing);
      expect(existsSync(resolve(root, 'apps/desktop/src/WRGram.Desktop', missing)), missing).toBe(false);
    }
  });

  it('Windows crea un WebView2 aislado y navega al /app/ público, sin cliente MTProto paralelo', () => {
    const policy = read('apps/desktop/src/WRGram.Desktop/DesktopPolicy.cs');
    const window = read('apps/desktop/src/WRGram.Desktop/MainWindow.xaml.cs');
    const bridge = read('apps/desktop/src/WRGram.Desktop/desktop-shell.js');
    const project = read('apps/desktop/src/WRGram.Desktop/WRGram.Desktop.csproj');
    expect(policy).toContain('AppAddress = "https://wrgram.webrom.cc/app/"');
    expect(window).toContain('CoreWebView2Environment.CreateAsync(userDataFolder: _profileFolder)');
    expect(window).toContain('core.Navigate(DesktopPolicy.AppAddress)');
    expect(window).toContain('_bridge = new DesktopBridge(core, this)');
    expect(bridge).toContain("platform: 'windows'");
    expect(bridge).not.toMatch(/TelegramService|apiHash|apiId|MTProto/);
    expect(project).toContain('Microsoft.Web.WebView2');
    expect(project).not.toContain('Telegram.Client');
  });

  it('las llamadas corren en la PWA compartida y el host no expone RPC de Telegram', () => {
    const app = read('apps/mobile-ui/src/App.tsx');
    const shell = read('apps/desktop/src/WRGram.Desktop/desktop-shell.js');
    const calls = read('apps/mobile-ui/src/web-calls.ts');
    const scope = read('apps/mobile-ui/src/desktopScope.ts');
    expect(app).toContain('{web&&<WebCallOverlay/>}');
    expect(app).toContain("{(web||android)&&active.type==='private'");
    expect(calls).toContain("this.request('call.open'");
    expect(shell).toContain("['info', 'window.minimize', 'window.restore']");
    expect(shell).not.toContain('call.open');
    const available = scope.slice(scope.indexOf('export const DESKTOP_AVAILABLE'), scope.indexOf('export const DESKTOP_PENDING'));
    const pending = scope.slice(scope.indexOf('export const DESKTOP_PENDING'));
    for (const method of ['call.open', 'account.phone.change', 'groups.stats', 'media.open']) {
      expect(available, `${method} se sirve desde la PWA`).toContain(`'${method}'`);
      expect(pending, `${method} no debe anunciarse como pendiente`).not.toContain(`'${method}'`);
    }
  });
  it('linked documents cannot ask for camera, microphone or clipboard permissions', () => {
    const settings = read('apps/desktop/src/WRGram.Desktop/DesktopWebView.cs');
    const window = read('apps/desktop/src/WRGram.Desktop/MainWindow.xaml.cs');
    const popup = read('apps/desktop/src/WRGram.Desktop/DesktopPopup.cs');
    expect(settings).toContain('bool allowAppPermissions = false');
    expect(settings).toContain('if (!allowAppPermissions || !DesktopPolicy.IsOrigin(e.Uri) || !DesktopPolicy.IsApp(core.Source)) return;');
    expect(window).toContain('DesktopWebView.Configure(core, this, allowAppPermissions: true)');
    expect(popup).toContain('DesktopWebView.Configure(Browser, this);');
    expect(popup).not.toContain('allowAppPermissions: true');
  });
});
