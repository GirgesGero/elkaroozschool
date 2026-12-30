/**
 * Android APK & mobile app download constants and helpers.
 */

export const ANDROID_APK_DOWNLOAD_PATH = '/api/app-download';
export const ANDROID_APK_FILENAME = 'elkarooz-school.apk';
export const APP_DOWNLOAD_PAGE_PATH = '/app';

export const DEFAULT_GITHUB_APK_URL =
  'https://github.com/GirgesGero/elkaroozschool/releases/download/android-latest/elkarooz-school.apk';

export const GITHUB_RELEASE_META_URL =
  'https://api.github.com/repos/GirgesGero/elkaroozschool/releases/tags/android-latest';

export interface AppDownloadMeta {
  available: boolean;
  fileName: string;
  sizeBytes: number | null;
  updatedAt: string | null;
  version: string;
  downloadUrl: string;
}

export function formatFileSizeAr(bytes: number | null | undefined): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
