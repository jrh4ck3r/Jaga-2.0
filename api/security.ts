// Shared fail-closed boundaries; no database or notification side effects.
export function isPublicProfileWithdrawn(profile: any): boolean {
  return !profile || !!profile.deleted_at || profile.is_hidden === true || profile.is_active === false;
}

export function simulatedPaymentsAllowed(env: Record<string, string | undefined>): boolean {
  if (env.NODE_ENV === 'production' || env.VERCEL_ENV || env.VERCEL) return false;
  if (!['development', 'test'].includes(env.NODE_ENV || '') ||
      env.JAGA_ISOLATED_TEST_MODE !== 'true' || env.ALLOW_SIMULATED_PAYMENTS !== 'true') return false;
  // Only a local Supabase instance is verifiably isolated without a project catalog.
  const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  try {
    const target = new URL(url || '');
    if (!['http:', 'https:'].includes(target.protocol) ||
        !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)) return false;
  } catch { return false; }
  // Test environments must not carry live delivery configuration.
  return !env.SMS_API_KEY && !env.SMS_API_ENDPOINT && !env.RESEND_API_KEY;
}
