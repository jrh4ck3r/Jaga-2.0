const adminSections = {
  master: 'admin-master',
  users: 'admin-users',
  stickers: 'admin-stickers',
  'b2c-print': 'admin-b2c-print',
  'sticker-lookup': 'admin-sticker-lookup',
  orders: 'admin-orders',
  subscriptions: 'admin-subscriptions',
  organizations: 'admin-organizations',
} as const;

type AdminSection = keyof typeof adminSections;
type SimplePage = 'privacy' | 'terms' | 'forgot-password' | 'reset-password' | 'shop';
type RoutePhase = 'initial' | 'startup' | 'after-session' | 'history';
export type AdminIntent =
  | { kind: 'admin'; page: typeof adminSections[AdminSection] | 'admin-dashboard' }
  | { kind: 'admin'; page: 'admin-review'; orgId: string };
export type RouteIntent =
  | AdminIntent
  | { kind: SimplePage | 'root' | 'unknown' }
  | { kind: 'emergency'; profileId: string }
  | { kind: 'physical'; identifier: string }
  | { kind: 'field-collect'; orgId: string }
  | { kind: 'workforce'; orgId: string | null }
  | { kind: 'site-report'; siteCode: string }
  | { kind: 'activate'; pin: string | null; unactivated: boolean };

const startupAdminOrder: AdminSection[] = [
  'master', 'users', 'stickers', 'b2c-print', 'sticker-lookup', 'orders', 'subscriptions', 'organizations',
];
const historyAdminOrder: AdminSection[] = [
  'master', 'b2c-print', 'sticker-lookup', 'organizations', 'users', 'stickers', 'orders', 'subscriptions',
];

export function parseAdminIntent(path: string, history = false): AdminIntent {
  const order = history ? historyAdminOrder : startupAdminOrder;
  const section = order.find(name => path.includes('/admin/' + name));
  if (section === 'organizations' && path.includes('/review')) {
    const parts = path.split('/');
    return { kind: 'admin', page: 'admin-review', orgId: parts[parts.indexOf('organizations') + 1] || '' };
  }
  return { kind: 'admin', page: section ? adminSections[section] : 'admin-dashboard' };
}

export function parseRouteIntent(
  url: URL,
  phase: RoutePhase = 'startup',
  startupPin = url.searchParams.get('pin')
): RouteIntent {
  const path = url.pathname;
  const parts = path.split('/');
  const history = phase === 'history';
  // The server owns sticker entry and resolves it before the SPA loads.
  if (path.startsWith('/s/') && parts[2]) return { kind: 'physical', identifier: parts[2] };
  if (phase === 'initial' && path.startsWith('/p/')) {
    return { kind: 'emergency', profileId: parts[2] || '' };
  }
  if (phase === 'startup') {
    const index = parts.indexOf('p');
    const profileId = (index === -1 ? '' : parts[index + 1]) || url.searchParams.get('p');
    if (profileId) return { kind: 'emergency', profileId };
  }
  if (path.startsWith('/field-collect')) return { kind: 'field-collect', orgId: parts[2] || '' };
  if (path.startsWith('/site-report/')) return { kind: 'site-report', siteCode: parts[2] || '' };
  if (path === '/workforce' || path.startsWith('/workforce/')) {
    return { kind: 'workforce', orgId: parts[2] || null };
  }
  if (history && path.includes('/admin')) return parseAdminIntent(path, true);
  if (path.includes('/privacy')) return { kind: 'privacy' };
  if (path.includes('/terms')) return { kind: 'terms' };
  if (path.includes('/forgot-password')) return { kind: 'forgot-password' };
  if (path.includes('/reset-password') || (!history && url.hash.includes('type=recovery'))) {
    return { kind: 'reset-password' };
  }
  if (history && path.includes('/shop')) return { kind: 'shop' };
  if (path.includes('/activate') || (phase === 'initial' ? url.searchParams.has('pin') : !history && startupPin)) {
    return { kind: 'activate', pin: history ? null : startupPin,
      unactivated: !history && url.searchParams.get('unactivated') === 'true' };
  }
  if (path.includes('/shop')) return { kind: 'shop' };
  if (path.includes('/admin')) return parseAdminIntent(path);
  return { kind: path === '/' || path === '' ? 'root' : 'unknown' };
}
