export type NotificationState = 'disabled' | 'unconfigured' | 'skipped' | 'attempted' | 'accepted' | 'failed';
/** Procurement is pending. There is deliberately no dispatch/override path here. */
export function smsAvailability(env: Record<string, string | undefined>): NotificationState {
  return env.SMS_API_ENDPOINT && env.SMS_API_KEY ? 'disabled' : 'unconfigured';
}
export function escapeEmailHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
}
