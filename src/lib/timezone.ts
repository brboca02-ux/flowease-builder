import { format } from "date-fns";
import { formatInTimeZone, getTimezoneOffset } from "date-fns-tz";
import { ptBR } from "date-fns/locale";

export interface FormattedScheduled {
  time: string; // "18:00"
  date: string; // "Seg, 21 abr"
  full: string; // "18:00 — Seg, 21 abr"
  tzLabel: string; // "GMT-3 · Horário de Brasília"
  offset: string; // "GMT-3"
  iso: string; // ISO original
}

const TZ_HUMAN: Record<string, string> = {
  "America/Sao_Paulo": "Horário de Brasília",
  "America/New_York": "Horário do Leste (EUA)",
  "America/Los_Angeles": "Horário do Pacífico (EUA)",
  "Europe/London": "Horário de Londres",
  "Europe/Lisbon": "Horário de Lisboa",
  "Europe/Paris": "Horário de Paris",
  UTC: "UTC",
};

export function offsetLabel(tz: string, at: Date = new Date()): string {
  const offsetMs = getTimezoneOffset(tz, at);
  const totalMin = Math.round(offsetMs / 60000);
  const sign = totalMin >= 0 ? "+" : "-";
  const abs = Math.abs(totalMin);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0 ? `GMT${sign}${h}` : `GMT${sign}${h}:${String(m).padStart(2, "0")}`;
}

export function formatScheduledLocal(
  date: Date | string | null | undefined,
  tz: string = "America/Sao_Paulo",
): FormattedScheduled | null {
  if (!date) return null;
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return null;

  const time = formatInTimeZone(d, tz, "HH:mm");
  const dateLabel = formatInTimeZone(d, tz, "EEE, d MMM", { locale: ptBR });
  const offset = offsetLabel(tz, d);
  const tzHuman = TZ_HUMAN[tz] ?? tz;
  const tzLabel = `${offset} · ${tzHuman}`;

  return {
    time,
    date: dateLabel.replace(".", ""),
    full: `${time} — ${dateLabel.replace(".", "")}`,
    tzLabel,
    offset,
    iso: d.toISOString(),
  };
}

/** Build a UTC ISO from a local Y-M-D + HH:mm in a given timezone. */
export function buildScheduledAt(
  ymd: string, // "2026-04-21"
  hm: string, // "08:00"
  tz: string = "America/Sao_Paulo",
): string {
  // Approach: produce ISO using UTC offset for the chosen tz at that local moment.
  // Use the offset at the requested moment to convert correctly across DST.
  const naive = new Date(`${ymd}T${hm}:00.000Z`);
  const offsetMs = getTimezoneOffset(tz, naive);
  const utc = new Date(naive.getTime() - offsetMs);
  return utc.toISOString();
}

export const COMMON_TIMEZONES = [
  "America/Sao_Paulo",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Lisbon",
  "Europe/Paris",
  "UTC",
] as const;

export function startOfWeekLocal(date: Date, tz: string): Date {
  // Monday as start of week
  const ymd = formatInTimeZone(date, tz, "yyyy-MM-dd");
  const noon = new Date(`${ymd}T12:00:00.000Z`);
  const dow = Number(formatInTimeZone(noon, tz, "i")); // 1=Mon..7=Sun
  const diffDays = dow - 1;
  const result = new Date(noon);
  result.setUTCDate(result.getUTCDate() - diffDays);
  return result;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export function ymdInTz(date: Date, tz: string): string {
  return formatInTimeZone(date, tz, "yyyy-MM-dd");
}

export function weekDayLabel(date: Date, tz: string): string {
  return formatInTimeZone(date, tz, "EEE", { locale: ptBR }).replace(".", "");
}

export function weekRangeLabel(start: Date, tz: string): string {
  const end = addDays(start, 6);
  const a = formatInTimeZone(start, tz, "d MMM", { locale: ptBR }).replace(".", "");
  const b = formatInTimeZone(end, tz, "d MMM", { locale: ptBR }).replace(".", "");
  return `${a} — ${b}`;
}

export const DEFAULT_SLOTS = ["08:00", "12:00", "18:00"] as const;
