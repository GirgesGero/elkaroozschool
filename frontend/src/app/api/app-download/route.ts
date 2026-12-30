import { NextRequest, NextResponse } from 'next/server';
import {
  ANDROID_APK_DOWNLOAD_PATH,
  ANDROID_APK_FILENAME,
  DEFAULT_GITHUB_APK_URL,
  GITHUB_RELEASE_META_URL,
  type AppDownloadMeta,
} from '@/lib/mobile/app-download';

export const dynamic = 'force-dynamic';

interface GitHubReleaseAsset {
  name?: string;
  size?: number;
  updated_at?: string;
  browser_download_url?: string;
}

interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

export async function GET(request: NextRequest) {
  const wantMeta = request.nextUrl.searchParams.get('meta') === '1';

  if (wantMeta) {
    const fallback: AppDownloadMeta = {
      available: false,
      fileName: ANDROID_APK_FILENAME,
      sizeBytes: null,
      updatedAt: null,
      version: '1.0.0',
      downloadUrl: ANDROID_APK_DOWNLOAD_PATH,
    };

    try {
      const res = await fetch(GITHUB_RELEASE_META_URL, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'elkarooz-school-web',
        },
        next: { revalidate: 300 },
      });

      if (!res.ok) {
        return NextResponse.json(fallback, { status: 200 });
      }

      const data = (await res.json()) as GitHubReleasePayload;
      const assets = Array.isArray(data.assets) ? data.assets : [];
      const apkAsset =
        assets.find((a) => a.name === ANDROID_APK_FILENAME) ||
        assets.find((a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk'));

      const payload: AppDownloadMeta = {
        available: Boolean(apkAsset),
        fileName: apkAsset?.name || ANDROID_APK_FILENAME,
        sizeBytes: typeof apkAsset?.size === 'number' ? apkAsset.size : null,
        updatedAt: apkAsset?.updated_at || data.published_at || null,
        version: '1.0.0',
        downloadUrl: ANDROID_APK_DOWNLOAD_PATH,
      };

      return NextResponse.json(payload, { status: 200 });
    } catch {
      return NextResponse.json(fallback, { status: 200 });
    }
  }

  const configuredUrl = process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim();
  const targetUrl =
    configuredUrl && /^https:\/\//i.test(configuredUrl)
      ? configuredUrl
      : DEFAULT_GITHUB_APK_URL;

  return NextResponse.redirect(targetUrl, {
    status: 302,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}
