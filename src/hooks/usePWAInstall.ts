import { useEffect, useState, useCallback } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let cachedPrompt: BeforeInstallPromptEvent | null = null;
let installedFlag = false;
const listeners = new Set<() => void>();
const promptWaiters = new Set<(prompt: BeforeInstallPromptEvent | null) => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

// Capture beforeinstallprompt globally on module load so switching tabs never loses the event
if (typeof window !== 'undefined') {
  installedFlag = checkIsStandalone();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    cachedPrompt = e as BeforeInstallPromptEvent;
    promptWaiters.forEach((resolve) => resolve(cachedPrompt));
    promptWaiters.clear();
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    installedFlag = true;
    cachedPrompt = null;
    notifyListeners();
  });
}

function waitForInstallPrompt(timeoutMs = 1500): Promise<BeforeInstallPromptEvent | null> {
  if (cachedPrompt) return Promise.resolve(cachedPrompt);
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      promptWaiters.delete(onReady);
      resolve(cachedPrompt);
    }, timeoutMs);
    const onReady = (prompt: BeforeInstallPromptEvent | null) => {
      window.clearTimeout(timer);
      resolve(prompt);
    };
    promptWaiters.add(onReady);
  });
}

export function usePWAInstall() {
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    const sync = () => forceUpdate((n) => n + 1);
    listeners.add(sync);

    if (typeof window !== 'undefined' && checkIsStandalone() && !installedFlag) {
      installedFlag = true;
      sync();
    }

    return () => {
      listeners.delete(sync);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = cachedPrompt || (await waitForInstallPrompt(1500));
    if (!promptEvent) return 'unavailable';
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        installedFlag = true;
        cachedPrompt = null;
        notifyListeners();
      } else {
        // Clear used prompt reference so we don't call prompt() twice on the same event
        cachedPrompt = null;
        notifyListeners();
      }
      return outcome;
    } catch {
      return 'unavailable';
    }
  }, []);

  return {
    isInstallable: !!cachedPrompt,
    isInstalled: installedFlag,
    install,
  };
}
