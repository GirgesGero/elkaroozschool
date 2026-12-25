'use client';

import { useCallback, useEffect, useState } from 'react';

export interface SavedBibleArticleItem {
  id: number;
  title: string;
  sectionTitle?: string;
  sectionCode?: string;
  bookName?: string | null;
  chapterNum?: number | null;
  savedAt: string;
}

const BOOKMARKS_KEY = 'elkarooz_bible_bookmarks_v1';
const HISTORY_KEY = 'elkarooz_bible_history_v1';
const RECENT_SEARCHES_KEY = 'elkarooz_bible_recent_searches_v1';
const SYNC_EVENT = 'elkarooz-bible-library-sync';

const MAX_BOOKMARKS = 200;
const MAX_HISTORY = 30;
const MAX_RECENT_SEARCHES = 8;

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readJsonArray<T>(key: string): T[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(key: string, items: T[]): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT));
  } catch {
    // Ignore storage quota or private-mode errors cleanly.
  }
}

export function getBookmarks(): SavedBibleArticleItem[] {
  return readJsonArray<SavedBibleArticleItem>(BOOKMARKS_KEY).filter(
    (item) => item && typeof item.id === 'number' && item.id > 1
  );
}

export function isArticleBookmarked(articleId: number): boolean {
  if (!articleId || articleId <= 1) return false;
  return getBookmarks().some((item) => item.id === articleId);
}

export function toggleArticleBookmark(
  article: Omit<SavedBibleArticleItem, 'savedAt'>
): boolean {
  if (!article || article.id <= 1) return false;
  const current = getBookmarks();
  const exists = current.some((item) => item.id === article.id);
  if (exists) {
    writeJsonArray(
      BOOKMARKS_KEY,
      current.filter((item) => item.id !== article.id)
    );
    return false;
  }
  const next: SavedBibleArticleItem[] = [
    { ...article, savedAt: new Date().toISOString() },
    ...current.filter((item) => item.id !== article.id),
  ].slice(0, MAX_BOOKMARKS);
  writeJsonArray(BOOKMARKS_KEY, next);
  return true;
}

export function removeArticleBookmark(articleId: number): void {
  const current = getBookmarks();
  writeJsonArray(
    BOOKMARKS_KEY,
    current.filter((item) => item.id !== articleId)
  );
}

export function getReadingHistory(): SavedBibleArticleItem[] {
  return readJsonArray<SavedBibleArticleItem>(HISTORY_KEY).filter(
    (item) => item && typeof item.id === 'number' && item.id > 1
  );
}

export function recordArticleHistory(
  article: Omit<SavedBibleArticleItem, 'savedAt'>
): void {
  if (!article || article.id <= 1) return;
  const current = getReadingHistory();
  const next: SavedBibleArticleItem[] = [
    { ...article, savedAt: new Date().toISOString() },
    ...current.filter((item) => item.id !== article.id),
  ].slice(0, MAX_HISTORY);
  writeJsonArray(HISTORY_KEY, next);
}

export function clearReadingHistory(): void {
  writeJsonArray<SavedBibleArticleItem>(HISTORY_KEY, []);
}

export function getRecentSearches(): string[] {
  return readJsonArray<string>(RECENT_SEARCHES_KEY).filter(
    (item) => typeof item === 'string' && item.trim().length >= 2
  );
}

export function recordRecentSearch(query: string): void {
  const clean = query.trim();
  if (clean.length < 2) return;
  const current = getRecentSearches();
  const next = [
    clean,
    ...current.filter((item) => item.toLocaleLowerCase() !== clean.toLocaleLowerCase()),
  ].slice(0, MAX_RECENT_SEARCHES);
  writeJsonArray(RECENT_SEARCHES_KEY, next);
}

export function clearRecentSearches(): void {
  writeJsonArray<string>(RECENT_SEARCHES_KEY, []);
}

export function useBibleLibrary() {
  const [bookmarks, setBookmarks] = useState<SavedBibleArticleItem[]>([]);
  const [history, setHistory] = useState<SavedBibleArticleItem[]>([]);

  const sync = useCallback(() => {
    setBookmarks(getBookmarks());
    setHistory(getReadingHistory());
  }, []);

  useEffect(() => {
    sync();
    if (typeof window === 'undefined') return;
    const handleSync = () => sync();
    window.addEventListener(SYNC_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(SYNC_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, [sync]);

  const isBookmarked = useCallback(
    (articleId: number) => bookmarks.some((item) => item.id === articleId),
    [bookmarks]
  );

  const toggleBookmark = useCallback(
    (article: Omit<SavedBibleArticleItem, 'savedAt'>) => toggleArticleBookmark(article),
    []
  );

  const removeBookmark = useCallback((articleId: number) => {
    removeArticleBookmark(articleId);
  }, []);

  const recordHistory = useCallback((article: Omit<SavedBibleArticleItem, 'savedAt'>) => {
    recordArticleHistory(article);
  }, []);

  const clearHistory = useCallback(() => {
    clearReadingHistory();
  }, []);

  return {
    bookmarks,
    history,
    isBookmarked,
    toggleBookmark,
    removeBookmark,
    recordHistory,
    clearHistory,
  };
}
