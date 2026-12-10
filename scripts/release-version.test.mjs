import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const props = read('apps/mobile/android/version.properties');
const version = props.match(/^versionName=(.+)$/m)[1].trim();
const code = Number(props.match(/^versionCode=(\d+)$/m)[1]);

describe('versiones de los componentes distribuidos de WRGram', () => {
  it('mantiene Android, UI, web, servicios, Windows y política alineados', () => {
    for (const file of ['package.json', ...['api', 'edge', 'web', 'mobile-ui'].map(app => `apps/${app}/package.json`)]) {
      expect(JSON.parse(read(file)).version, file).toBe(version);
    }
    expect(read('apps/desktop/src/WRGram.Desktop/WRGram.Desktop.csproj')).toContain(`<Version>${version}</Version>`);
    const contract = read('apps/mobile-ui/src/contract.ts');
    expect(contract).toContain(`version: '${version}'`);
    expect(contract).toContain(`currentVersionCode:${code}`);
    expect(read('apps/api/src/app.ts')).toContain(`version: '${version}'`);
    expect(read('apps/edge/src/index.ts').match(new RegExp(`version: '${version.replaceAll('.', '\\.')}'`, 'g'))).toHaveLength(2);
    expect(read('apps/api/src/telegram/tdlib.ts')).toContain(`application_version: '${version}-web'`);
    expect(read('apps/web/src/features/telegram/TelegramLocalView.tsx')).toContain(`appVersion: '${version}'`);
    expect(read('apps/web/public/android/privacy/index.html')).toContain(`${version} (código ${code})`);
    expect(read('README.md')).toContain(version);
    // These files are explicitly CRLF in .gitattributes. Mixed EOLs made local byte audits differ from CI.
    for (const file of ['apps/api/src/telegram/tdlib.ts', 'apps/mobile/android-contract.test.ts']) {
      expect(read(file), `${file}: use the declared CRLF checkout representation`).not.toMatch(/(?<!\r)\n/);
    }
  });

  it('keeps the reflectively constructed WorkManager database in shrunken releases', () => {
    // Reproduced on an Android emulator: WorkManagerInitializer crashed before any activity
    // when R8 removed androidx.work.impl.WorkDatabase_Impl's generated no-arg constructor.
    expect(read('apps/mobile/android/app/proguard-rules.pro')).toContain('-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }');
  });
});
