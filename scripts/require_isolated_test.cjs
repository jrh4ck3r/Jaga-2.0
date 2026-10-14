// Must run before dotenv or server imports. Never discover credentials from .env.
const dotenv = require('dotenv');
const target = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
let isolated = false;
try { isolated = ['localhost','127.0.0.1','[::1]'].includes(new URL(target).hostname); } catch {}
if (process.env.NODE_ENV !== 'test' || process.env.JAGA_ISOLATED_TEST_MODE !== 'true' ||
    process.env.VERCEL || process.env.VERCEL_ENV || !isolated ||
    process.env.RESEND_API_KEY || process.env.SMS_API_KEY || process.env.SMS_API_ENDPOINT) {
  throw new Error('Integration tests require explicitly configured loopback isolation and no live notification credentials. No .env loaded.');
}
// API imports dotenv too; prevent it reading workspace production configuration.
dotenv.config = () => ({ parsed: {} });
