const day = 86400000;
/** Annual administrative access has 30 days' grace; existing monthly policy stays 14. */
export function subscriptionGraceDays(sub: any): number {
  return Number(sub?.monthly_amount) === 39.90 ? 30 : 14;
}
export function subscriptionEffectiveStatus(sub: any, now = Date.now()): string {
  if (!sub) return 'no_subscription';
  if (!['active', 'past_due'].includes(sub.status)) return sub.status;
  const end = Date.parse(sub.current_period_end);
  const due = Date.parse(sub.past_due_since);
  // Expiry applies to paid and manually granted time-limited entitlements alike.
  // Administrative access remains distinct from verified financial history.
  const expired = sub.status === 'active' && Number.isFinite(end) && end <= now;
  if (sub.status !== 'past_due' && !expired) return sub.status;
  const anchor = Number.isFinite(end) && end <= now ? end : due;
  if (!Number.isFinite(anchor)) return 'past_due';
  return now >= anchor + subscriptionGraceDays(sub) * day ? 'cancelled' : 'past_due';
}

export function subscriptionGraceRemaining(sub: any, now = Date.now()): number {
  const end = Date.parse(sub?.current_period_end);
  const due = Date.parse(sub?.past_due_since);
  const anchor = Number.isFinite(end) && end <= now ? end : due;
  return Number.isFinite(anchor) ? Math.max(0, subscriptionGraceDays(sub) - Math.floor((now-anchor)/day)) : subscriptionGraceDays(sub);
}
