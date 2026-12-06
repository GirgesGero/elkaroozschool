/**
 * Constrains internal navigation targets (redirectTo, notification action_url) to
 * same-origin relative paths, rejecting protocol-relative ('//'), backslash-escaped
 * ('/\\'), explicit scheme ('https:', 'javascript:'), and control characters.
 */
export function sanitizeInternalPath(candidate: unknown, fallback = '/'): string {
  if (typeof candidate !== 'string') {
    return fallback;
  }

  const trimmed = candidate.trim();
  if (trimmed === '' || !trimmed.startsWith('/')) {
    return fallback;
  }

  if (
    trimmed.startsWith('//') ||
    trimmed.includes('://') ||
    trimmed.includes('\\') ||
    /[\x00-\x1f\x7f]/.test(trimmed)
  ) {
    return fallback;
  }

  return trimmed;
}
