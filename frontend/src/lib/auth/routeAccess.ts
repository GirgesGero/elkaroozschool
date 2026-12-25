/**
 * Server-side role gating for page routes.
 *
 * Why this lives here and not only in the page components: the per-page checks in
 * the admin page components run in the browser, after Next.js has already streamed the
 * page's HTML to the client. A logged-in trainee could therefore load the admin
 * markup - the shell, the labels, the data already inlined - before the client-side
 * check pushed them away. The RLS policies stop them reading the rows; nothing was
 * stopping them seeing the screen.
 *
 * This module is consulted from the middleware, so an unauthorized role is redirected
 * before any rendering happens. The client-side checks stay in place as a second layer:
 * they still cover in-app navigation, where the middleware has already run.
 */

export type AppRole = 'admin' | 'supervisor' | 'secretariat' | 'servant' | 'trainee';

/**
 * Paths that require a specific role. A path not listed here needs only a signed-in
 * user; the default is the least restrictive rule, so a new page is not accidentally
 * gated shut.
 */
const ROLE_RULES: { prefix: string; roles: AppRole[] }[] = [
  { prefix: '/admin', roles: ['admin'] },
  { prefix: '/trainees', roles: ['admin', 'supervisor', 'secretariat', 'servant'] },
  { prefix: '/marathon/manage', roles: ['admin', 'supervisor', 'servant', 'secretariat'] },
  { prefix: '/attendance', roles: ['admin', 'supervisor', 'secretariat', 'servant', 'trainee'] },
  { prefix: '/exams', roles: ['admin', 'supervisor', 'secretariat', 'servant', 'trainee'] },
];

/** Only the single system administrator has system-wide authority. */
export const ADMIN_ONLY: AppRole[] = ['admin'];

/** Roles whose reach is limited to their own group unless a DB permission says otherwise. */
export const GROUP_SCOPED: AppRole[] = ['supervisor', 'secretariat', 'servant', 'trainee'];

export function isKnownRole(value: unknown): value is AppRole {
  return (
    value === 'admin' ||
    value === 'supervisor' ||
    value === 'secretariat' ||
    value === 'servant' ||
    value === 'trainee'
  );
}

/**
 * Extract the authorization role from the app_metadata carried by Supabase's
 * signature-verified getClaims() result. user_metadata is user-editable and is
 * deliberately not an authorization source.
 */
export function roleFromVerifiedClaims(claims: unknown): unknown {
  if (claims === null || typeof claims !== 'object' || Array.isArray(claims)) {
    return undefined;
  }

  const appMetadata = (claims as { app_metadata?: unknown }).app_metadata;
  if (
    appMetadata === null ||
    typeof appMetadata !== 'object' ||
    Array.isArray(appMetadata)
  ) {
    return undefined;
  }

  return (appMetadata as { role?: unknown }).role;
}

/**
 * The roles allowed to view 'pathname', or null when the path is not role-gated.
 * Longest prefix wins, so '/marathon/manage' is matched before '/marathon'.
 */
export function requiredRolesFor(pathname: string): AppRole[] | null {
  let match: { prefix: string; roles: AppRole[] } | null = null;

  for (const rule of ROLE_RULES) {
    const isMatch =
      pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`);
    if (isMatch && (!match || rule.prefix.length > match.prefix.length)) {
      match = rule;
    }
  }

  return match ? match.roles : null;
}

/**
 * Whether a user holding 'role' may view 'pathname'.
 * Unknown roles are denied on a gated path: a role the app does not recognise must
 * not be assumed safe.
 */
export function canAccessPath(role: unknown, pathname: string): boolean {
  const required = requiredRolesFor(pathname);
  if (required === null) return true;
  if (!isKnownRole(role)) return false;
  return required.includes(role);
}
