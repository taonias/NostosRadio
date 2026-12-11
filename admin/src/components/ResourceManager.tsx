import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash2, Trophy, X } from 'lucide-react';
import type { AdminClient, Paged } from '../api/client';

export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'select'
  | 'datetime'
  | 'date'
  | 'time'
  | 'csv'
  | 'showSelect';

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: { value: string; label: string }[];
  defaultValue?: unknown;
}

export interface ColumnDef {
  key: string;
  label: string;
  render?: (row: Record<string, unknown>, showMap: Map<string, string>) => React.ReactNode;
}

export interface ResourceConfig {
  id: string;
  title: string;
  flag: 'manual' | 'mixed';
  endpoint: string;
  description: string;
  syncNames?: ('wordpress' | 'soundcloud')[];
  columns: ColumnDef[];
  fields: FieldDef[];
  toPayload?: (form: Record<string, unknown>) => Record<string, unknown>;
  fromRow?: (row: Record<string, unknown>) => Record<string, unknown>;
  competitionActions?: boolean;
}

interface Props {
  client: AdminClient;
  config: ResourceConfig;
  notify: (msg: string) => void;
}

function toDatetimeLocal(val: unknown): string {
  if (!val || typeof val !== 'string') return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ResourceManager({ client, config, notify }: Props) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shows, setShows] = useState<{ id: string; title: string }[]>([]);

  const [editing, setEditing] = useState<{ id: string | null; form: Record<string, unknown> } | null>(null);
  const [saving, setSaving] = useState(false);

  const [entriesModal, setEntriesModal] = useState<{
    competitionId: string;
    title: string;
    entries: Array<{ id: string; displayName: string; email: string | null; answer: string | null; isWinner: boolean; createdAt: string }>;
  } | null>(null);

  const needsShows = config.fields.some((f) => f.type === 'showSelect') || config.columns.some((c) => c.key === 'showId');

  const showMap = new Map(shows.map((s) => [s.id, s.title]));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await client.request<Paged<Record<string, unknown>>>(`${config.endpoint}?page=${page}&pageSize=50`);
      setRows(res.items ?? []);
      setTotal(res.total ?? 0);
      if (needsShows) {
        const s = await client.request<Paged<{ id: string; title: string }>>('/api/admin/shows?page=1&pageSize=200');
        setShows(s.items ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [client, config.endpoint, page, needsShows]);

  useEffect(() => {
    setPage(1);
  }, [config.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    const form: Record<string, unknown> = {};
    for (const f of config.fields) {
      if (f.defaultValue !== undefined) form[f.key] = f.defaultValue;
      else if (f.type === 'boolean') form[f.key] = false;
      else if (f.type === 'showSelect' && shows[0]) form[f.key] = shows[0].id;
      else form[f.key] = '';
    }
    setEditing({ id: null, form });
  };

  const openEdit = (row: Record<string, unknown>) => {
    const base = config.fromRow ? config.fromRow(row) : row;
    const form: Record<string, unknown> = {};
    for (const f of config.fields) {
      const v = base[f.key];
      if (f.type === 'boolean') form[f.key] = Boolean(v);
      else if (f.type === 'datetime') form[f.key] = toDatetimeLocal(v);
      else if (f.type === 'csv') form[f.key] = Array.isArray(v) ? v.join(', ') : v ?? '';
      else form[f.key] = v ?? '';
    }
    setEditing({ id: String(row.id), form });
  };

  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      const raw: Record<string, unknown> = {};
      for (const f of config.fields) {
        const val = editing.form[f.key];
        if (f.type === 'boolean') {
          raw[f.key] = Boolean(val);
        } else if (f.type === 'number') {
          raw[f.key] = val === '' || val === null || val === undefined ? null : Number(val);
        } else if (f.type === 'datetime') {
          raw[f.key] = val ? new Date(String(val)).toISOString() : null;
        } else if (f.type === 'csv') {
          const str = String(val ?? '').trim();
          raw[f.key] = str ? str.split(',').map((s) => s.trim()).filter(Boolean) : [];
        } else if (f.type === 'time') {
          const str = String(val ?? '').trim();
          raw[f.key] = str.length === 5 ? `${str}:00` : str;
        } else {
          raw[f.key] = val === '' ? null : val;
        }
      }
      const payload = config.toPayload ? config.toPayload(raw) : raw;
      if (editing.id) {
        await client.request(`${config.endpoint}/${editing.id}`, { method: 'PUT', body: payload });
        notify(`${config.title}: updated`);
      } else {
        await client.request(config.endpoint, { method: 'POST', body: payload });
        notify(`${config.title}: created`);
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this item?')) return;
    try {
      await client.request(`${config.endpoint}/${id}`, { method: 'DELETE' });
      notify(`${config.title}: deleted`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const triggerSync = async (name: 'wordpress' | 'soundcloud') => {
    try {
      await client.request(`/api/admin/sync/${name}`, { method: 'POST' });
      notify(`Triggered ${name} sync`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to trigger ${name} sync`);
    }
  };

  const openEntries = async (row: Record<string, unknown>) => {
    try {
      const id = String(row.id);
      const entries = await client.request<
        Array<{ id: string; displayName: string; email: string | null; answer: string | null; isWinner: boolean; createdAt: string }>
      >(`/api/admin/competitions/${id}/entries`);
      setEntriesModal({ competitionId: id, title: String(row.title ?? 'Competition'), entries });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load entries');
    }
  };

  const drawWinner = async () => {
    if (!entriesModal) return;
    try {
      const winners = await client.request<Array<{ displayName: string; email: string | null }>>(
        `/api/admin/competitions/${entriesModal.competitionId}/draw`,
        { method: 'POST', body: { count: 1 } },
      );
      notify(winners.length ? `Drew winner: ${winners.map((w) => w.displayName).join(', ')}` : 'No eligible entries left');
      const entries = await client.request<
        Array<{ id: string; displayName: string; email: string | null; answer: string | null; isWinner: boolean; createdAt: string }>
      >(`/api/admin/competitions/${entriesModal.competitionId}/entries`);
      setEntriesModal({ ...entriesModal, entries });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Draw failed');
    }
  };

  return (
    <div>
      <div className="toolbar">
        <div>
          <span className={`badge badge-${config.flag}`}>{config.flag}</span>
          <span className="muted" style={{ marginLeft: 10 }}>
            {config.description} · {total} total
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {config.syncNames?.map((name) => (
            <button key={name} className="btn" onClick={() => void triggerSync(name)}>
              <RefreshCw size={14} /> Sync {name}
            </button>
          ))}
          <button className="btn" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus size={14} /> New
          </button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {config.columns.map((c) => (
                <th key={c.key}>{c.label}</th>
              ))}
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={config.columns.length + 1} className="muted" style={{ textAlign: 'center', padding: 28 }}>
                  {loading ? 'Loading…' : 'No items yet.'}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={String(row.id)}>
                  {config.columns.map((c) => (
                    <td key={c.key}>
                      {c.render ? c.render(row, showMap) : String(row[c.key] ?? '—')}
                    </td>
                  ))}
                  <td>
                    <div className="row-actions">
                      {config.competitionActions && (
                        <button className="btn btn-sm" onClick={() => void openEntries(row)} title="Entries & Draw">
                          <Trophy size={13} /> Entries
                        </button>
                      )}
                      <button className="btn btn-sm" onClick={() => openEdit(row)}>
                        <Pencil size={13} /> Edit
                      </button>
                      <button className="btn btn-sm btn-danger" onClick={() => void handleDelete(String(row.id))}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {total > 50 && (
        <div className="toolbar" style={{ marginTop: 14 }}>
          <span className="muted">Page {page} of {Math.ceil(total / 50)}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
            <button className="btn btn-sm" disabled={page * 50 >= total} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        </div>
      )}

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editing.id ? `Edit ${config.title}` : `New ${config.title}`}</h3>
              <button className="btn btn-sm" onClick={() => setEditing(null)}><X size={14} /></button>
            </div>
            <div className="modal-body">
              {config.fields.map((f) => {
                const value = editing.form[f.key];
                const update = (v: unknown) =>
                  setEditing((prev) => (prev ? { ...prev, form: { ...prev.form, [f.key]: v } } : prev));

                if (f.type === 'boolean') {
                  return (
                    <div className="field-check" key={f.key}>
                      <input id={f.key} type="checkbox" checked={Boolean(value)} onChange={(e) => update(e.target.checked)} />
                      <label htmlFor={f.key}>{f.label}</label>
                    </div>
                  );
                }

                return (
                  <div className="field" key={f.key}>
                    <label htmlFor={f.key}>
                      {f.label}
                      {f.required ? ' *' : ''}
                    </label>
                    {f.type === 'textarea' ? (
                      <textarea id={f.key} rows={3} value={String(value ?? '')} placeholder={f.placeholder} onChange={(e) => update(e.target.value)} />
                    ) : f.type === 'select' ? (
                      <select id={f.key} value={String(value ?? '')} onChange={(e) => update(e.target.value)}>
                        {!f.required && <option value="">—</option>}
                        {f.options?.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </select>
                    ) : f.type === 'showSelect' ? (
                      <select id={f.key} value={String(value ?? '')} onChange={(e) => update(e.target.value)}>
                        {!f.required && <option value="">— None —</option>}
                        {shows.map((s) => (
                          <option key={s.id} value={s.id}>{s.title}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={f.key}
                        type={f.type === 'datetime' ? 'datetime-local' : f.type === 'csv' ? 'text' : f.type}
                        value={String(value ?? '')}
                        placeholder={f.placeholder}
                        onChange={(e) => update(e.target.value)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={() => void handleSave()} disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {entriesModal && (
        <div className="modal-backdrop" onClick={() => setEntriesModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{entriesModal.title} — Entries ({entriesModal.entries.length})</h3>
              <button className="btn btn-sm" onClick={() => setEntriesModal(null)}><X size={14} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn btn-primary btn-sm" onClick={() => void drawWinner()}>
                  <Trophy size={13} /> Draw 1 Winner
                </button>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Answer</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entriesModal.entries.length === 0 ? (
                      <tr><td colSpan={3} className="muted">No entries yet.</td></tr>
                    ) : (
                      entriesModal.entries.map((e) => (
                        <tr key={e.id}>
                          <td>
                            <div>{e.displayName}</div>
                            <div className="muted" style={{ fontSize: 12 }}>{e.email ?? ''}</div>
                          </td>
                          <td>{e.answer ?? '—'}</td>
                          <td>
                            {e.isWinner ? <span className="badge badge-success">Winner</span> : <span className="badge badge-muted">Entry</span>}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
