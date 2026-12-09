export const SETTINGS_PRIVACY_URL = 'https://wrgram.webrom.cc/android/privacy/index.html#ajustes';

export function SettingsPrivacyLink() {
  return <a className="text-button settings-privacy-link" href={SETTINGS_PRIVACY_URL} target="_blank" rel="noreferrer">Política de privacidad</a>;
}
