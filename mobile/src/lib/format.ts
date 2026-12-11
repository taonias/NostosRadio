import type { Dictionary } from '@/i18n/en';
import { fmt } from '@/i18n';
import type { DayOfWeek, Slot } from '@/api/types';

export const STATION_TIME_ZONE = 'Europe/Athens';

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = locale + JSON.stringify(options);
  let cached = formatterCache.get(key);
  if (!cached) {
    try {
      cached = new Intl.DateTimeFormat(locale, { timeZone: STATION_TIME_ZONE, ...options });
    } catch {
      cached = new Intl.DateTimeFormat(locale, options);
    }
    formatterCache.set(key, cached);
  }
  return cached;
}

const toDate = (value: string | number | Date) => (value instanceof Date ? value : new Date(value));

/** 18:00 — always in the station's time zone so it matches on-air announcements. */
export const formatTime = (value: string | number | Date, locale: string) =>
  formatter(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(toDate(value));

export const formatTimeRange = (start: string, end: string, locale: string) => `${formatTime(start, locale)}–${formatTime(end, locale)}`;

/** Fri 27 Nov */
export const formatShortDate = (value: string | number | Date, locale: string) =>
  formatter(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(toDate(value));

/** Friday, 27 November */
export const formatLongDate = (value: string | number | Date, locale: string) =>
  formatter(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(toDate(value));

export const formatDate = (value: string | number | Date, locale: string) =>
  formatter(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(toDate(value));

/** YYYY-MM-DD for "today" in the station's time zone. */
export function stationDateKey(value: Date = new Date()): string {
  const parts = formatter('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function stationHour(value: Date = new Date()): number {
  return Number(formatter('en-GB', { hour: '2-digit', hourCycle: 'h23' }).format(value));
}

/** Parses a schedule date key (YYYY-MM-DD) as a calendar day for labels. */
export function dateKeyToDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

export function addDays(key: string, days: number): string {
  const date = dateKeyToDate(key);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** 1h 52m · 45m */
export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  if (h === 0) return `${Math.max(1, m)}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export const formatMinutes = (minutes: number) => formatDuration(minutes * 60);

/** 14:22 · 1:37:48 */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function relativeTime(value: string, t: Dictionary, locale: string): string {
  const diff = Date.now() - Date.parse(value);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return t.time.now;
  if (minutes < 60) return fmt(t.time.minutesAgo, { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return fmt(t.time.hoursAgo, { n: hours });
  const days = Math.floor(hours / 24);
  if (days === 1) return t.time.yesterday;
  if (days < 7) return fmt(t.time.daysAgo, { n: days });
  return formatShortDate(value, locale);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function formatCount(n: number, locale: string): string {
  if (n < 1000) return String(n);
  return `${(n / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })}k`;
}

const dayOrder: DayOfWeek[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

function dayName(day: DayOfWeek, locale: string, style: 'short' | 'long'): string {
  // 2024-01-01 was a Monday.
  const base = new Date(Date.UTC(2024, 0, 1 + dayOrder.indexOf(day), 12));
  return new Intl.DateTimeFormat(locale, { weekday: style, timeZone: 'UTC' }).format(base);
}

/** "Mon–Fri 07:00–10:00 · Sat 20:00–22:00" from recurring slots. */
export function formatSlots(slots: Slot[], locale: string): string {
  const groups = new Map<string, DayOfWeek[]>();
  for (const slot of slots.filter((s) => !s.isReplay)) {
    const start = slot.start.slice(0, 5);
    const [h, m] = start.split(':').map(Number);
    const endMinutes = (h * 60 + m + slot.durationMinutes) % (24 * 60);
    const end = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
    const key = `${start}–${end}`;
    groups.set(key, [...(groups.get(key) ?? []), slot.day]);
  }
  return [...groups.entries()]
    .map(([time, days]) => {
      const sorted = [...new Set(days)].sort((a, b) => dayOrder.indexOf(a) - dayOrder.indexOf(b));
      const indexes = sorted.map((d) => dayOrder.indexOf(d));
      const consecutive = indexes.every((v, i) => i === 0 || v === indexes[i - 1] + 1);
      const label =
        sorted.length > 2 && consecutive
          ? `${dayName(sorted[0], locale, 'short')}–${dayName(sorted[sorted.length - 1], locale, 'short')}`
          : sorted.map((d) => dayName(d, locale, sorted.length === 1 ? 'long' : 'short')).join(', ');
      return `${label} ${time}`;
    })
    .join(' · ');
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
