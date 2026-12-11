import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  Calendar,
  CalendarClock,
  Disc3,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MessageSquareWarning,
  Mic,
  Music,
  Radio,
  Settings,
  ShieldCheck,
  Sparkles,
  Tag,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import { AdminClient, type AuthUser, type Session } from './api/client';
import { ConfigView, DashboardView, LiveAndScheduleView } from './components/AutomaticViews';
import { BroadcastView, ChatModerationView, TrackRequestsView, UsersView } from './components/OperationsViews';
import { ResourceManager } from './components/ResourceManager';
import { RESOURCES } from './resources';

type PageId =
  | 'dashboard'
  | 'live'
  | 'config'
  | 'slots'
  | 'overrides'
  | 'hosts'
  | 'tags'
  | 'picks'
  | 'collections'
  | 'shows'
  | 'episodes'
  | 'events'
  | 'competitions'
  | 'broadcast'
  | 'users'
  | 'requests'
  | 'moderation';

const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes

export default function App() {
  // Tokens stay strictly in memory — cleared on tab close, refresh, or idle timeout.
  const [session, setSessionState] = useState<Session | null>(null);
  const sessionRef = useRef<Session | null>(session);
  sessionRef.current = session;

  const setSession = useCallback((next: Session | null) => {
    sessionRef.current = next;
    setSessionState(next);
  }, []);

  const client = useMemo(() => new AdminClient(() => sessionRef.current, setSession), [setSession]);

  const [page, setPage] = useState<PageId>('dashboard');
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  // Automatic idle logout for security
  useEffect(() => {
    if (!session) return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void client.logout();
        notify('Signed out after 15 minutes of inactivity.');
      }, IDLE_TIMEOUT_MS);
    };
    const events: (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'click', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [session, client, notify]);

  const handleSignedIn = (s: Session) => {
    setSession(s);
    setPage(s.user.role === 'admin' ? 'dashboard' : 'requests');
  };

  if (!session) {
    return (
      <>
        <LoginScreen client={client} onSignedIn={handleSignedIn} />
        {toast && <div className="toast">{toast}</div>}
      </>
    );
  }

  const isAdmin = session.user.role === 'admin';

  const navItem = (id: PageId, label: string, icon: React.ReactNode) => (
    <button key={id} className={`nav-btn ${page === id ? 'active' : ''}`} onClick={() => setPage(id)}>
      {icon}
      <span>{label}</span>
    </button>
  );

  const titles: Record<PageId, string> = {
    dashboard: 'Dashboard',
    live: 'Live Tracks & Computed Schedule',
    config: 'App Configuration',
    slots: 'Schedule Slots',
    overrides: 'Schedule Overrides',
    hosts: 'Hosts / Presenters',
    tags: 'Genres & Tags',
    picks: 'Editorial Picks',
    collections: 'Collections',
    shows: 'Shows',
    episodes: 'Episodes',
    events: 'Events',
    competitions: 'Competitions',
    broadcast: 'Push Broadcast',
    users: 'Users & Roles',
    requests: 'Track Requests',
    moderation: 'Chat Moderation',
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <h1>Nostos 100.6 Admin</h1>
          <div className="sub">Secure Web Console</div>
        </div>

        <div className="nav-section">
          <div className="nav-section-title">
            <span>Automatic</span>
            <span className="badge badge-automatic">read</span>
          </div>
          {isAdmin && navItem('dashboard', 'Dashboard', <LayoutDashboard size={16} />)}
          {navItem('live', 'Live & Schedule', <Activity size={16} />)}
          {navItem('config', 'App Config', <Settings size={16} />)}
        </div>

        {isAdmin && (
          <div className="nav-section">
            <div className="nav-section-title">
              <span>Manual</span>
              <span className="badge badge-manual">crud</span>
            </div>
            {navItem('slots', 'Schedule Slots', <Calendar size={16} />)}
            {navItem('overrides', 'Schedule Overrides', <CalendarClock size={16} />)}
            {navItem('hosts', 'Hosts', <Mic size={16} />)}
            {navItem('tags', 'Genres & Tags', <Tag size={16} />)}
            {navItem('picks', 'Editorial Picks', <Sparkles size={16} />)}
            {navItem('collections', 'Collections', <FolderKanban size={16} />)}
          </div>
        )}

        {isAdmin && (
          <div className="nav-section">
            <div className="nav-section-title">
              <span>Mixed</span>
              <span className="badge badge-mixed">sync+crud</span>
            </div>
            {navItem('shows', 'Shows', <Radio size={16} />)}
            {navItem('episodes', 'Episodes', <Disc3 size={16} />)}
            {navItem('events', 'Events', <Ticket size={16} />)}
            {navItem('competitions', 'Competitions', <Trophy size={16} />)}
          </div>
        )}

        <div className="nav-section">
          <div className="nav-section-title"><span>Operations</span></div>
          {isAdmin && navItem('broadcast', 'Push Broadcast', <Bell size={16} />)}
          {isAdmin && navItem('users', 'Users & Roles', <Users size={16} />)}
          {navItem('requests', 'Track Requests', <Music size={16} />)}
          {navItem('moderation', 'Chat Moderation', <MessageSquareWarning size={16} />)}
        </div>

        <div className="sidebar-footer">
          <div style={{ padding: '0 6px' }}>
            <div style={{ fontWeight: 600 }}>{session.user.displayName}</div>
            <div className="muted" style={{ fontSize: 12 }}>
              {session.user.email} · <span style={{ textTransform: 'uppercase' }}>{session.user.role}</span>
            </div>
          </div>
          <button className="btn btn-sm" onClick={() => void client.logout()}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-title">
            <h2>{titles[page]}</h2>
          </div>
          <div className="muted" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={14} color="#22c55e" />
            <span>In-memory session · 15m idle timeout</span>
          </div>
        </header>

        <main className="content">
          {page === 'dashboard' && isAdmin && <DashboardView client={client} notify={notify} />}
          {page === 'live' && <LiveAndScheduleView client={client} />}
          {page === 'config' && <ConfigView client={client} />}
          {page === 'broadcast' && isAdmin && <BroadcastView client={client} notify={notify} />}
          {page === 'users' && isAdmin && <UsersView client={client} notify={notify} />}
          {page === 'requests' && <TrackRequestsView client={client} notify={notify} />}
          {page === 'moderation' && <ChatModerationView client={client} notify={notify} />}
          {isAdmin && RESOURCES[page] && <ResourceManager client={client} config={RESOURCES[page]} notify={notify} />}
        </main>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function LoginScreen({ client, onSignedIn }: { client: AdminClient; onSignedIn: (s: Session) => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sendingCode, setSendingCode] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async () => {
    if (!email.trim()) {
      setError('Enter your email address first.');
      return;
    }
    setSendingCode(true);
    setError(null);
    setInfo(null);
    try {
      await client.request('/api/auth/email/start', {
        method: 'POST',
        auth: false,
        body: { email: email.trim(), language: 'en' },
      });
      setInfo('Sign-in code sent to your email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send code');
    } finally {
      setSendingCode(false);
    }
  };

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSigningIn(true);
    setError(null);
    try {
      const res = await client.request<{ accessToken: string; refreshToken: string; user: AuthUser }>(
        '/api/auth/email/verify',
        {
          method: 'POST',
          auth: false,
          body: { email: email.trim(), code: code.trim(), language: 'en' },
        },
      );
      if (res.user.role !== 'admin' && res.user.role !== 'moderator') {
        // Immediately revoke token if a non-staff user tries to sign in
        await client.request('/api/auth/logout', {
          method: 'POST',
          auth: false,
          body: { refreshToken: res.refreshToken },
        }).catch(() => {});
        setError('Access denied. An admin or moderator account is required.');
        return;
      }
      onSignedIn({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        user: res.user,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={(e) => void signIn(e)} autoComplete="off">
        <div>
          <h1>Nostos Radio 100.6</h1>
          <div className="muted">Admin Web Console</div>
        </div>

        {error && <div className="error-box" style={{ marginBottom: 0 }}>{error}</div>}
        {info && <div className="muted" style={{ fontSize: 13 }}>{info}</div>}

        <div className="field">
          <label htmlFor="admin-email">Admin / Moderator Email</label>
          <input
            id="admin-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="username"
            placeholder="you@nostosradio.gr"
          />
        </div>

        <div className="field">
          <label htmlFor="admin-code">6-Digit Sign-In Code</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              id="admin-code"
              inputMode="numeric"
              maxLength={10}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              autoComplete="one-time-code"
              placeholder="123456"
            />
            <button type="button" className="btn" onClick={() => void sendCode()} disabled={sendingCode}>
              {sendingCode ? '…' : 'Send Code'}
            </button>
          </div>
        </div>

        <button className="btn btn-primary" type="submit" disabled={signingIn} style={{ justifyContent: 'center' }}>
          {signingIn ? 'Signing in…' : 'Sign In'}
        </button>

        <div className="muted" style={{ fontSize: 12, textAlign: 'center' }}>
          Tokens are kept in memory only and expire after 15 minutes of inactivity.
        </div>
      </form>
    </div>
  );
}
