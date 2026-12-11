import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import type { AdminClient, Paged, UserRole } from '../api/client';

export function BroadcastView({ client, notify }: { client: AdminClient; notify: (m: string) => void }) {
  const [shows, setShows] = useState<Array<{ id: string; title: string }>>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [deepLink, setDeepLink] = useState('');
  const [showId, setShowId] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void client.request<Paged<{ id: string; title: string }>>('/api/admin/shows?page=1&pageSize=200')
      .then((r) => setShows(r.items ?? []))
      .catch(() => {});
  }, [client]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      await client.request('/api/admin/notifications/broadcast', {
        method: 'POST',
        body: {
          title,
          body,
          deepLink: deepLink || null,
          category: 'stationNews',
          showId: showId || null,
        },
      });
      notify('Broadcast sent');
      setTitle('');
      setBody('');
      setDeepLink('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Broadcast failed');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="card" style={{ maxWidth: 620 }}>
      <h3>Send Push / Inbox Broadcast</h3>
      <p className="muted" style={{ marginTop: 0 }}>
        Writes to user inboxes and sends Expo push notifications (when enabled).
      </p>
      {error && <div className="error-box">{error}</div>}
      <form onSubmit={(e) => void send(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="field">
          <label>Audience</label>
          <select value={showId} onChange={(e) => setShowId(e.target.value)}>
            <option value="">All Users</option>
            {shows.map((s) => (
              <option key={s.id} value={s.id}>Followers of: {s.title}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Title (max 80 chars) *</label>
          <input value={title} maxLength={80} required onChange={(e) => setTitle(e.target.value)} placeholder="Special live session tonight!" />
        </div>
        <div className="field">
          <label>Message (max 240 chars) *</label>
          <textarea rows={3} value={body} maxLength={240} required onChange={(e) => setBody(e.target.value)} placeholder="Tune in at 22:00 on Nostos 100.6" />
        </div>
        <div className="field">
          <label>Deep Link (optional)</label>
          <input value={deepLink} onChange={(e) => setDeepLink(e.target.value)} placeholder="nostos://live" />
        </div>
        <div>
          <button className="btn btn-primary" type="submit" disabled={sending}>
            <Send size={14} /> {sending ? 'Sending…' : 'Send Broadcast'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface AdminUser {
  id: string;
  email: string | null;
  displayName: string;
  role: UserRole;
  isBanned: boolean;
  createdAt: string;
  lastSeenAt: string;
}

export function UsersView({ client, notify }: { client: AdminClient; notify: (m: string) => void }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = q ? `?q=${encodeURIComponent(q)}` : '';
      setUsers(await client.request<AdminUser[]>(`/api/admin/users${qs}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    }
  }, [client, q]);

  useEffect(() => {
    void load();
  }, [load]);

  const setRole = async (id: string, role: UserRole) => {
    try {
      await client.request(`/api/admin/users/${id}/role`, { method: 'PUT', body: { role } });
      notify(`Updated role to ${role}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role');
    }
  };

  const toggleBan = async (u: AdminUser) => {
    try {
      await client.request(`/api/admin/users/${u.id}/ban`, { method: 'POST', body: { banned: !u.isBanned } });
      notify(u.isBanned ? 'User unbanned' : 'User banned');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update ban');
    }
  };

  return (
    <div>
      <div className="toolbar">
        <input style={{ maxWidth: 320 }} placeholder="Search name or email…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" onClick={() => void load()}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <div className="error-box">{error}</div>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>User</th><th>Role</th><th>Status</th><th>Last Seen</th><th style={{ textAlign: 'right' }}>Actions</th></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <div>{u.displayName}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{u.email ?? '—'}</div>
                </td>
                <td>
                  <select value={u.role} style={{ width: 130 }} onChange={(e) => void setRole(u.id, e.target.value as UserRole)}>
                    <option value="listener">listener</option>
                    <option value="moderator">moderator</option>
                    <option value="admin">admin</option>
                  </select>
                </td>
                <td>{u.isBanned ? <span className="badge badge-danger">Banned</span> : <span className="badge badge-success">Active</span>}</td>
                <td className="mono">{new Date(u.lastSeenAt).toLocaleDateString()}</td>
                <td style={{ textAlign: 'right' }}>
                  <button className={`btn btn-sm ${u.isBanned ? '' : 'btn-danger'}`} onClick={() => void toggleBan(u)}>
                    {u.isBanned ? 'Unban' : 'Ban'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface TrackReq {
  id: string;
  show: string;
  displayName: string;
  artist: string;
  title: string;
  message: string | null;
  status: string;
  createdAt: string;
}

export function TrackRequestsView({ client, notify }: { client: AdminClient; notify: (m: string) => void }) {
  const [status, setStatus] = useState('Pending');
  const [items, setItems] = useState<TrackReq[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await client.request<TrackReq[]>(`/api/admin/requests?status=${status}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load requests');
    }
  }, [client, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const update = async (id: string, next: string) => {
    try {
      await client.request(`/api/admin/requests/${id}`, { method: 'PATCH', body: { status: next } });
      notify(`Marked ${next}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  return (
    <div>
      <div className="toolbar">
        <select style={{ width: 180 }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="Pending">Pending</option>
          <option value="Played">Played</option>
          <option value="Dismissed">Dismissed</option>
        </select>
        <button className="btn" onClick={() => void load()}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <div className="error-box">{error}</div>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Show</th><th>Track</th><th>Listener</th><th>Message</th><th style={{ textAlign: 'right' }}>Actions</th></tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr><td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 24 }}>No {status.toLowerCase()} requests.</td></tr>
            ) : (
              items.map((r) => (
                <tr key={r.id}>
                  <td>{r.show}</td>
                  <td><strong>{r.artist}</strong> — {r.title}</td>
                  <td>{r.displayName}</td>
                  <td>{r.message ?? '—'}</td>
                  <td>
                    <div className="row-actions">
                      {status !== 'Played' && <button className="btn btn-sm btn-primary" onClick={() => void update(r.id, 'Played')}>Played</button>}
                      {status !== 'Dismissed' && <button className="btn btn-sm" onClick={() => void update(r.id, 'Dismissed')}>Dismiss</button>}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface ChatReport {
  messageId: string;
  text: string;
  displayName: string;
  userId: string;
  isHidden: boolean;
  reports: number;
  createdAt: string;
}

export function ChatModerationView({ client, notify }: { client: AdminClient; notify: (m: string) => void }) {
  const [reports, setReports] = useState<ChatReport[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setReports(await client.request<ChatReport[]>('/api/admin/chat/reports'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load chat reports');
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleHide = async (r: ChatReport) => {
    try {
      await client.request(`/api/admin/chat/messages/${r.messageId}/${r.isHidden ? 'unhide' : 'hide'}`, { method: 'POST' });
      notify(r.isHidden ? 'Message unhidden' : 'Message hidden');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const ban = async (userId: string) => {
    if (!window.confirm('Ban this user and hide all their messages?')) return;
    try {
      await client.request(`/api/admin/users/${userId}/ban`, { method: 'POST', body: { banned: true } });
      notify('User banned');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ban failed');
    }
  };

  return (
    <div>
      <div className="toolbar">
        <span className="muted">Reported chat messages</span>
        <button className="btn" onClick={() => void load()}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <div className="error-box">{error}</div>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>User</th><th>Message</th><th>Reports</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr>
          </thead>
          <tbody>
            {reports.length === 0 ? (
              <tr><td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 24 }}>No reported messages.</td></tr>
            ) : (
              reports.map((r) => (
                <tr key={r.messageId}>
                  <td>{r.displayName}</td>
                  <td>{r.text}</td>
                  <td><span className="badge badge-danger">{r.reports}</span></td>
                  <td>{r.isHidden ? <span className="badge badge-muted">Hidden</span> : <span className="badge badge-success">Visible</span>}</td>
                  <td>
                    <div className="row-actions">
                      <button className="btn btn-sm" onClick={() => void toggleHide(r)}>{r.isHidden ? 'Unhide' : 'Hide'}</button>
                      <button className="btn btn-sm btn-danger" onClick={() => void ban(r.userId)}>Ban User</button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
