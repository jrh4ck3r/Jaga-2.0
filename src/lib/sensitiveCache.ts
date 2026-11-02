/** Configured accounts use authenticated server reads, not persistent medical caches.
 * Demo-only offline records remain available when Supabase is not configured. */
export function clearSensitiveAccountCache(storage: Pick<Storage,'removeItem'> = localStorage): void {
  for (const key of ['jaga_users','jaga_profiles','jaga_contacts','jaga_scans','jaga_consents','jaga_current_user']) {
    try { storage.removeItem(key); } catch { /* Storage may be disabled in private browsing. */ }
  }
}
