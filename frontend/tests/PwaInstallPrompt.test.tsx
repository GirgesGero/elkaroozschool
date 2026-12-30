import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';
vi.mock('next/image', async () => {
  const R = await import('react');
  return {
    default: (props: Record<string, unknown>) => R.createElement('img', props),
  };
});
import MobileAppInstallBanner from '@/components/MobileAppInstallBanner';
import {
  __resetPwaInstallStateForTests,
  PWA_INSTALL_DISMISSED_KEY,
  resetInstallBannerDismissal,
} from '@/lib/mobile/pwa-install';

function setNavigatorState(opts: { userAgent: string; platform?: string; maxTouchPoints?: number; standalone?: boolean }) {
  Object.defineProperty(window.navigator, 'userAgent', {
    configurable: true,
    value: opts.userAgent,
  });
  Object.defineProperty(window.navigator, 'platform', {
    configurable: true,
    value: opts.platform ?? '',
  });
  Object.defineProperty(window.navigator, 'maxTouchPoints', {
    configurable: true,
    value: opts.maxTouchPoints ?? 0,
  });
  Object.defineProperty(window.navigator, 'standalone', {
    configurable: true,
    value: opts.standalone ?? false,
  });
}

function mockMatchMedia(matchesStandalone: boolean, matchesCoarse = false) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches:
        query.includes('display-mode: standalone')
          ? matchesStandalone
          : query.includes('pointer: coarse')
          ? matchesCoarse
          : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('MobileAppInstallBanner (PWA mobile detection & prompt)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetInstallBannerDismissal();
    __resetPwaInstallStateForTests();
    mockMatchMedia(false, false);
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  });

  it('renders nothing on desktop browser without beforeinstallprompt', () => {
    setNavigatorState({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36',
      platform: 'Win32',
    });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });

    const { container } = render(<MobileAppInstallBanner />);
    expect(container.firstChild).toBeNull();
  });

  it('renders Android native install prompt when beforeinstallprompt fires and calls prompt()', async () => {
    setNavigatorState({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36',
      platform: 'Linux armv8l',
      maxTouchPoints: 5,
    });
    mockMatchMedia(false, true);

    render(<MobileAppInstallBanner />);

    const promptMock = vi.fn().mockResolvedValue(undefined);
    const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    };
    event.prompt = promptMock;
    event.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });

    act(() => {
      window.dispatchEvent(event);
    });

    const installBtn = await screen.findByRole('button', { name: 'تثبيت التطبيق' });
    expect(installBtn).toBeInTheDocument();

    fireEvent.click(installBtn);

    await waitFor(() => {
      expect(promptMock).toHaveBeenCalledTimes(1);
    });
  });

  it('renders iOS Safari 2-step Add to Home Screen guide when opened on iPhone', async () => {
    setNavigatorState({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
      maxTouchPoints: 5,
      standalone: false,
    });
    mockMatchMedia(false, true);

    render(<MobileAppInstallBanner />);

    const guideBtn = await screen.findByRole('button', { name: 'طريقة التثبيت' });
    fireEvent.click(guideBtn);

    expect(await screen.findByText(/إضافة إلى الشاشة الرئيسية/)).toBeInTheDocument();
  });

  it('suppresses prompt when already running in standalone PWA mode', () => {
    setNavigatorState({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
      maxTouchPoints: 5,
      standalone: true,
    });
    mockMatchMedia(true, true);

    const { container } = render(<MobileAppInstallBanner />);
    expect(container.firstChild).toBeNull();
  });

  it('dismisses the banner and persists cooldown in localStorage when clicking لاحقاً', async () => {
    setNavigatorState({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
      maxTouchPoints: 5,
      standalone: false,
    });
    mockMatchMedia(false, true);

    render(<MobileAppInstallBanner />);

    const dismissBtn = await screen.findByRole('button', { name: 'لاحقاً' });
    fireEvent.click(dismissBtn);

    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'تثبيت التطبيق على الهاتف' })).toBeNull();
    });
    expect(window.localStorage.getItem(PWA_INSTALL_DISMISSED_KEY)).not.toBeNull();
  });

  it('shows direct Android APK download link on Android native-prompt mode', async () => {
    setNavigatorState({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36',
      platform: 'Linux armv8l',
      maxTouchPoints: 5,
    });
    mockMatchMedia(false, true);

    render(<MobileAppInstallBanner />);

    const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    };
    event.prompt = vi.fn().mockResolvedValue(undefined);
    event.userChoice = Promise.resolve({ outcome: 'dismissed', platform: 'web' });

    act(() => {
      window.dispatchEvent(event);
    });

    const apkLink = await screen.findByRole('link', { name: 'تحميل APK' });
    expect(apkLink).toHaveAttribute('href', '/api/app-download');
  });

  it('shows prominent Android APK download link on Android mobile-browser-guide mode', async () => {
    setNavigatorState({
      userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A546B) AppleWebKit/537.36 Mobile Safari/537.36',
      platform: 'Linux armv8l',
      maxTouchPoints: 5,
    });
    mockMatchMedia(false, true);

    render(<MobileAppInstallBanner />);

    const apkLink = await screen.findByRole('link', { name: 'تحميل تطبيق Android (APK)' });
    expect(apkLink).toHaveAttribute('href', '/api/app-download');
  });

  it('does not show Android APK download link on iOS', async () => {
    setNavigatorState({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
      maxTouchPoints: 5,
      standalone: false,
    });
    mockMatchMedia(false, true);

    render(<MobileAppInstallBanner />);

    await screen.findByRole('button', { name: 'طريقة التثبيت' });
    expect(screen.queryByRole('link', { name: /APK/i })).toBeNull();
  });
});
