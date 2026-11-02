import type { Request } from 'express';
import { isIP } from 'node:net';

export function clientAddress(req: Request): string {
  // Vercel overwrites X-Forwarded-For at its ingress. Standalone Express does
  // not trust arbitrary forwarded headers. Do not enable generic trust proxy.
  const forwarded = process.env.VERCEL === '1' ? req.headers['x-forwarded-for'] : undefined;
  const candidate = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '';
  return isIP(candidate) ? candidate : req.socket.remoteAddress || 'unknown';
}

export function boundedWindowLimiter(maximum: number, windowMs: number, capacity = 4096) {
  const entries = new Map<string, { count: number; until: number }>();
  return (key: string, now = Date.now()): boolean => {
    const found = entries.get(key);
    if (found && found.until > now) {
      if (found.count >= maximum) return false;
      found.count++; return true;
    }
    entries.delete(key);
    if (entries.size >= capacity) {
      for (const [k,v] of entries) if (v.until <= now) entries.delete(k);
      // Fail closed rather than evict active limits under attacker churn.
      if (entries.size >= capacity) return false;
    }
    entries.set(key, {count:1,until:now+windowMs});return true;
  };
}

export function internalArtifactPath(value: string): boolean {
  let pathname: string;
  try { pathname = decodeURIComponent(value.split('?')[0]).replace(/\\/g,'/'); } catch { return true; }
  const parts=pathname.split('/').filter(Boolean);
  return parts.some(part=>part.startsWith('.')) || ['build','tmp','node_modules','scripts','docs','output','documents','src','shared'].includes(parts[0]) ||
    /\.(?:cjs|map|sql|zip|bak|ts|tsx)$/i.test(pathname) || /\/(?:package(?:-lock)?\.json|AGENTS\.md)$/i.test(pathname);
}
