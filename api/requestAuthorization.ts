import type { User } from '@supabase/supabase-js';
import type { Request, RequestHandler } from 'express';

type ApplicationUser = {
  id: string;
  is_admin?: boolean | null;
  auth_user_id?: string | null;
};

type IdentityDatabase = {
  auth: {
    getUser(token: string): Promise<{ data: { user: User | null } | null; error: unknown }>;
  };
  from(table: 'users'): {
    select(columns: '*'): {
      or(filter: string): {
        maybeSingle(): PromiseLike<{ data: ApplicationUser | null; error: unknown }>;
      };
    };
  };
};

type Identity = { authUser: User; dbUser: ApplicationUser };

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers['authorization'];
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function createRequestAuthorization(
  getDatabase: () => IdentityDatabase | null,
  isFounder: (authUser: User, dbUser: ApplicationUser) => boolean
) {
  async function resolveIdentity(req: Request): Promise<Identity | null> {
    const token = extractBearerToken(req);
    if (!token) return null;

    const database = getDatabase();
    if (!database) return null;

    try {
      const { data: authData, error: authError } = await database.auth.getUser(token);
      if (authError || !authData?.user) return null;

      const authUser = authData.user;
      const { data: dbUser, error: dbError } = await database
        .from('users')
        .select('*')
        .or(`auth_user_id.eq.${authUser.id},id.eq.${authUser.id}`)
        .maybeSingle();

      if (dbError || !dbUser) return null;
      return { authUser, dbUser };
    } catch {
      return null;
    }
  }

  function authorize(level: 'user' | 'admin' | 'master'): RequestHandler {
    return async (req, res, next) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      const identity = await resolveIdentity(req);

      if (level === 'user') {
        if (!identity) {
          return res.status(401).json({ success: false, error: 'Unauthorized: Sila log masuk semula / Please log in again.' });
        }
      } else if (!identity || identity.dbUser.is_admin !== true
        || (level === 'master' && !isFounder(identity.authUser, identity.dbUser))) {
        return res.status(404).json({ success: false, error: 'Not Found' });
      }

      Object.assign(req, { user: identity.dbUser, authUser: identity.authUser });
      if (level === 'master') Object.assign(req, { isMasterAdmin: true });
      return next();
    };
  }

  return {
    verifyUserServer: authorize('user'),
    verifyAdminServer: authorize('admin'),
    verifyMasterAdminServer: authorize('master'),
  };
}
