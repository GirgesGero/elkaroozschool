'use client';

/**
 * PWA Install Prompt Manager & React Hook
 * Detects mobile browsers (Android/Chromium via beforeinstallprompt, iOS Safari A2HS guide,
 * and other mobile browsers), suppresses prompts when already running standalone/native,
 * and persists dismissals with a 7-day cooldown.
 */

import { useCallback, useEffect, useState } from 'react';
import { getPlatformInfo, type PlatformInfo } from './platform';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export type PwaInstallMode =
  | 'installed'
  | 'native-prompt'
  | 'ios-guide'
  | 'mobile-browser-guide'
  | 'hidden';

export const PWA_INSTALL_DISMISSED_KEY = 'elkarooz-pwa-install-dismissed-at';
export const PWA_INSTALL_DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
export const PWA_OPEN_INSTALL_EVENT = 'elkarooz:open-install-prompt';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedInSession = false;
let listenersInitialized = false;
const subscribers = new Set<() => void>();

function notifySubscribers(): void {
  subscribers.forEach((cb) => cb());
}

function initGlobalListeners(): void {
  if (listenersInitialized || typeof window === 'undefined') return;
  listenersInitialized = true;

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedInSession = true;
    notifySubscribers();
  });
}

/** Testing helper to clear module-level singleton state between unit tests. */
export function __resetPwaInstallStateForTests(): void {
  deferredPrompt = null;
  installedInSession = false;
  notifySubscribers();
}

export function isMobileBrowser(info: PlatformInfo = getPlatformInfo()): boolean {
  if (!info.isBrowser || info.isPWA || info.isNative) return false;

  if (
    info.isAndroid ||
    info.isIOS ||
    /Mobile|Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(info.userAgent)
  ) {
    return true;
  }

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    if (isCoarsePointer && window.innerWidth <= 1024) {
      return true;
    }
  }

  return false;
}

export function getInstallMode(
  info: PlatformInfo = getPlatformInfo(),
  hasDeferredPrompt = Boolean(deferredPrompt),
): PwaInstallMode {
  if (info.isPWA || info.isNative || installedInSession) {
    return 'installed';
  }
  if (hasDeferredPrompt) {
    return 'native-prompt';
  }
  if (info.isIOS) {
    return 'ios-guide';
  }
  if (isMobileBrowser(info)) {
    return 'mobile-browser-guide';
  }
  return 'hidden';
}

export function isInstallBannerDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(PWA_INSTALL_DISMISSED_KEY);
    if (!raw) return false;
    const timestamp = Number(raw);
    if (!Number.isFinite(timestamp) || timestamp <= 0) return false;
    return Date.now() - timestamp < PWA_INSTALL_DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function dismissInstallBanner(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PWA_INSTALL_DISMISSED_KEY, String(Date.now()));
  } catch {
    // Safe ignore in restricted/private storage contexts
  }
}

export function resetInstallBannerDismissal(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PWA_INSTALL_DISMISSED_KEY);
  } catch {
    // Safe ignore
  }
}

export function openPwaInstallPrompt(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(PWA_OPEN_INSTALL_EVENT));
}

export interface UsePwaInstallResult {
  isReady: boolean;
  isMobile: boolean;
  isAndroid: boolean;
  isIOS: boolean;
  isInstalled: boolean;
  canNativeInstall: boolean;
  mode: PwaInstallMode;
  isDismissed: boolean;
  isInstalling: boolean;
  openGuide: boolean;
  setOpenGuide: (open: boolean) => void;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  dismiss: () => void;
}

export function usePwaInstall(): UsePwaInstallResult {
  const [isReady, setIsReady] = useState(false);
  const [, setTick] = useState(0);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [openGuide, setOpenGuide] = useState(false);

  useEffect(() => {
    initGlobalListeners();
    setIsDismissed(isInstallBannerDismissed());
    setIsReady(true);

    const onStoreChange = () => setTick((t) => t + 1);
    subscribers.add(onStoreChange);

    const onManualOpen = () => {
      resetInstallBannerDismissal();
      setIsDismissed(false);
      setOpenGuide(true);
    };
    window.addEventListener(PWA_OPEN_INSTALL_EVENT, onManualOpen);

    return () => {
      subscribers.delete(onStoreChange);
      window.removeEventListener(PWA_OPEN_INSTALL_EVENT, onManualOpen);
    };
  }, []);

  const info = isReady ? getPlatformInfo() : {
    platform: 'WEB' as const,
    isBrowser: false,
    isSSR: true,
    isPWA: false,
    isNative: false,
    isAndroid: false,
    isIOS: false,
    userAgent: 'SSR',
  };

  const hasDeferredPrompt = deferredPrompt !== null;
  const isInstalled = info.isPWA || info.isNative || installedInSession;
  const isMobile = isReady ? isMobileBrowser(info) : false;
  const mode: PwaInstallMode = isReady ? getInstallMode(info, hasDeferredPrompt) : 'hidden';

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    setIsInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        deferredPrompt = null;
        installedInSession = true;
        setOpenGuide(false);
        notifySubscribers();
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    } finally {
      setIsInstalling(false);
    }
  }, []);

  const dismiss = useCallback(() => {
    dismissInstallBanner();
    setIsDismissed(true);
    setOpenGuide(false);
  }, []);

  return {
    isReady,
    isMobile,
    isAndroid: info.isAndroid,
    isIOS: info.isIOS,
    isInstalled,
    canNativeInstall: hasDeferredPrompt,
    mode,
    isDismissed,
    isInstalling,
    openGuide,
    setOpenGuide,
    promptInstall,
    dismiss,
  };
}
