/** Auth callbacks return immediately. Resolve identity outside the SDK notification
 * lock, and discard work superseded by logout, account change or unmount. */
export function watchAdminSession(auth: any, handlers: {
  invalidate: () => void;
  loadUser: () => Promise<any>;
  verify: (user: any) => Promise<{ isAdmin: boolean; isMasterAdmin: boolean }>;
  apply: (user: any, access: { isAdmin: boolean; isMasterAdmin: boolean }) => void;
  recovery: () => void;
  accountChanged?: () => void;
}) {
  let revision = 0, stopped = false;
  let identity: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const { data } = auth.onAuthStateChange((event: string, session: any) => {
    if (stopped) return;
    if (!['INITIAL_SESSION','SIGNED_IN','SIGNED_OUT','TOKEN_REFRESHED','USER_UPDATED','PASSWORD_RECOVERY'].includes(event)) return;
    const current = ++revision;
    const nextIdentity = event === 'SIGNED_OUT' ? null : session?.user?.id || null;
    if (identity !== nextIdentity || event === 'SIGNED_OUT') handlers.accountChanged?.();
    identity = nextIdentity;
    clearTimeout(timer);
    handlers.invalidate();
    if (event === 'PASSWORD_RECOVERY') { handlers.recovery(); return; }
    if (!session?.user || event === 'SIGNED_OUT') {
      handlers.apply(null, { isAdmin:false, isMasterAdmin:false }); return;
    }
    timer = setTimeout(async () => {
      try {
        const user = await handlers.loadUser();
        if (stopped || current !== revision) return;
        if (!user) {handlers.accountChanged?.();identity=null;}
        const access = user?.is_admin ? await handlers.verify(user) : { isAdmin:false, isMasterAdmin:false };
        if (!stopped && current === revision) handlers.apply(user, access);
      } catch {
        if (!stopped && current === revision) { handlers.accountChanged?.();identity=null;handlers.apply(null, { isAdmin:false, isMasterAdmin:false }); }
      }
    }, 0);
  });
  return () => { stopped = true; revision++; clearTimeout(timer); data.subscription.unsubscribe(); };
}
