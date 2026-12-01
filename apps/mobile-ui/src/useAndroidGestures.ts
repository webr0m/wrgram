import { useEffect } from 'react';
import { attachAndroidLongPress } from './androidTouch';

export function useAndroidGestures(scope: string): void {
  useEffect(() => {
    if (!scope) return;
    const root = document.querySelector<HTMLElement>('.workspace[data-platform="android"]');
    if (root) return attachAndroidLongPress(root);
  }, [scope]);
}
