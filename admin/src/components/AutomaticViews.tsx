import { useCallback, useEffect, useState } from 'react';
import { Radio, RefreshCw } from 'lucide-react';
import type { AdminClient } from '../api/client';

interface Stats {
  users: number;
  devices: number;
  shows: number;
  episodes: number;
  follows: number;
  pendingRequests: number;
  topEpisodes: Array<{ id: string; title: string; playCount: number }>;
}

interface LiveState {
  show: { title: string; hosts: string[]; startsAt: string; endsAt: string } | null;
  next: { title: string; startsAt: string } | null;
  nowPlaying: { artist: string | null; title: string; startedAt: string | null } | null;
  listeners: number | null;
  streamOnline: boolean;
  recentTracks: Array<{ artist: string | null; title: string; playedAt: string }>;
}

interface ScheduleDay {
  date: string;
  items: Array<{ title: string; startsAt: string; endsAt: string; isLive: boolean; isSpecial: boolean; isFallback: boolean }>;
}

export function DashboardView({ client, notify }: { client: AdminClient; notify: (m: string) => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [live, setLive] = useState<LiveState | null>(null);
  const [health, setHealth] = useState<string>('checking…');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [s, l, h] = await Promise.all([
        client.request<Stats>('/api/admin/stats'),
        client.request<LiveState>('/api/live', { auth: false }),
        client.request<string>('/health/ready', { auth: false }).catch(() => 'Unavailable'),
      ]);
      setStats(s);
      setLive(l);
      setHealth(typeof h === 'string' ? h : 'Healthy');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    }
  }, [client]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 15_000);
    return () => clearInterval(id);
  }, [load]);

  const sync = async (name: 'wordpress' | 'soundcloud') => {
    try {
      await client.request(`/api/admin/sync/${name}`, { method: 'POST' });
      notify(`Triggered ${name} sync`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="badge badge-automatic">automatic</span>
          <span className={`badge ${health === 'Healthy' ? 'badge-success' : 'badge-danger'}`}>API: {health}</span>
          {live && (
            <span className={`badge ${live.streamOnline ? 'badge-success' : 'badge-danger'}`}>
              Stream: {live.streamOnline ? 'Online' : 'Offline'}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" onClick={() => void sync('wordpress')}><RefreshCw size={14} /> Sync WordPress</button>
          <button className="btn" onClick={() => void sync('soundcloud')}><RefreshCw size={14} /> Sync SoundCloud</button>
          <button className="btn" onClick={() => void load()}><RefreshCw size={14} /> Refresh</button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}

      <div className="grid-4">
        <div className="card">
          <div className="stat-label">Users / Push Devices</div>
          <div className="stat-value">{stats ? `${stats.users} / ${stats.devices}` : '—'}</div>
        </div>
        <div className="card">
          <div className="stat-label">Shows / Published Episodes</div>
          <div className="stat-value">{stats ? `${stats.shows} / ${stats.episodes}` : '—'}</div>
        </div>
        <div className="card">
          <div className="stat-label">Live Listeners</div>
          <div className="stat-value">{live?.listeners ?? '—'}</div>
        </div>
        <div className="card">
          <div className="stat-label">Pending Track Requests</div>
          <div className="stat-value">{stats?.pendingRequests ?? '—'}</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3><Radio size={15} style={{ verticalAlign: -2, marginRight: 6 }} /> On Air Now (auto-refreshes 15s)</h3>
          {live ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div><span className="muted">Show: </span><strong>{live.show?.title ?? '—'}</strong></div>
              <div>
                <span className="muted">Now Playing: </span>
                <strong>{live.nowPlaying ? `${live.nowPlaying.artist ? `${live.nowPlaying.artist} — ` : ''}${live.nowPlaying.title}` : '—'}</strong>
              </div>
              <div><span className="muted">Up Next: </span>{live.next?.title ?? '—'}</div>
            </div>
          ) : (
            <div className="muted">Loading…</div>
          )}
        </div>

        <div className="card">
          <h3>Top Episodes</h3>
          {stats?.topEpisodes?.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {stats.topEpisodes.slice(0, 6).map((ep) => (
                <div key={ep.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ep.title}</span>
                  <span className="muted">{ep.playCount} plays</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="muted">No episode plays recorded yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}

export function LiveAndScheduleView({ client }: { client: AdminClient }) {
  const [tracks, setTracks] = useState<Array<{ artist: string | null; title: string; playedAt: string }>>([]);
  const [days, setDays] = useState<ScheduleDay[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const [t, s] = await Promise.all([
        client.request<Array<{ artist: string | null; title: string; playedAt: string }>>('/api/live/tracks?limit=50', { auth: false }),
        client.request<ScheduleDay[]>(`/api/schedule?from=${today}&days=7`, { auth: false }),
      ]);
      setTracks(t);
      setDays(s);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load live data');
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <div>
          <span className="badge badge-automatic">automatic</span>
          <span className="muted" style={{ marginLeft: 10 }}>
            Live track history from Icecast + computed 7-day schedule preview
          </span>
        </div>
        <button className="btn" onClick={() => void load()}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <div className="error-box">{error}</div>}

      <div className="grid-2">
        <div className="card">
          <h3>Recent Live Tracks ({tracks.length})</h3>
          <div className="table-wrap" style={{ maxHeight: 460 }}>
            <table>
              <thead>
                <tr><th>Time</th><th>Artist</th><th>Title</th></tr>
              </thead>
              <tbody>
                {tracks.length === 0 ? (
                  <tr><td colSpan={3} className="muted">No tracks recorded yet.</td></tr>
                ) : (
                  tracks.map((t, i) => (
                    <tr key={`${t.playedAt}-${i}`}>
                      <td className="mono">{new Date(t.playedAt).toLocaleTimeString()}</td>
                      <td>{t.artist ?? '—'}</td>
                      <td>{t.title}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h3>Computed 7-Day Schedule</h3>
          <div style={{ maxHeight: 460, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {days.map((d) => (
              <div key={d.date}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{d.date}</div>
                {d.items.map((item, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                    <span>
                      {item.isLive && <span className="badge badge-success" style={{ marginRight: 6 }}>LIVE</span>}
                      {item.isSpecial && <span className="badge badge-mixed" style={{ marginRight: 6 }}>SPECIAL</span>}
                      <span className={item.isFallback ? 'muted' : ''}>{item.title}</span>
                    </span>
                    <span className="mono muted">
                      {new Date(item.startsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}–
                      {new Date(item.endsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ConfigView({ client }: { client: AdminClient }) {
  const [cfg, setCfg] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setCfg(await client.request('/api/config', { auth: false }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load config');
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <div className="toolbar">
        <div>
          <span className="badge badge-manual">manual (env / appsettings)</span>
          <span className="muted" style={{ marginLeft: 10 }}>Read-only view of public /api/config</span>
        </div>
        <button className="btn" onClick={() => void load()}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <div className="error-box">{error}</div>}
      <pre className="json-view">{cfg ? JSON.stringify(cfg, null, 2) : 'Loading…'}</pre>
    </div>
  );
}
