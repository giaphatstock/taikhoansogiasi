/** Social login is intentionally disabled ("Coming Soon"): no OAuth API is called. */
export function SocialButtons() {
  const base =
    "relative flex h-12 w-full cursor-not-allowed items-center justify-center gap-3 rounded-xl border bg-muted/50 text-sm font-medium text-muted-foreground";
  return (
    <div className="space-y-2.5">
      <button type="button" disabled title="Coming Soon" className={base}>
        <svg viewBox="0 0 24 24" className="size-5 opacity-60" aria-hidden>
          <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.4-4.7 3.4-8z" />
          <path fill="#34A853" d="M12 23c3 0 5.4-1 7.2-2.7l-3.5-2.7c-1 .7-2.2 1-3.7 1-2.8 0-5.3-1.9-6.1-4.5H2.3v2.8A11 11 0 0 0 12 23z" />
          <path fill="#FBBC05" d="M5.9 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.3a11 11 0 0 0 0 9.8l3.6-2.8z" />
          <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.1-3.1A11 11 0 0 0 2.3 7.1l3.6 2.8C6.700 7.300 9.200 5.400 12 5.400z" />
        </svg>
        Đăng nhập với Google
        <span className="absolute right-3 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand">Coming Soon</span>
      </button>
      <button type="button" disabled title="Coming Soon" className={base}>
        <svg viewBox="0 0 24 24" className="size-5 opacity-60" aria-hidden>
          <path fill="#1877F2" d="M24 12a12 12 0 1 0-13.900 11.900v-8.400H7.100V12h3V9.400c0-3 1.800-4.700 4.500-4.700 1.300 0 2.700.2 2.700.2v3h-1.500c-1.500 0-2 .9-2 1.900V12h3.400l-.5 3.500h-2.900v8.400A12 12 0 0 0 24 12z" />
        </svg>
        Đăng nhập với Facebook
        <span className="absolute right-3 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand">Coming Soon</span>
      </button>
    </div>
  );
}
