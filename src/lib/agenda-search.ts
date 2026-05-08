export const AGENDA_VIEWS = ["month", "week"] as const;
export const AGENDA_STATUSES = ["all", "draft", "scheduled", "posted", "error"] as const;
export const AGENDA_MODES = ["create", "generate_week"] as const;
export const MIN_YEAR = 2020;
export const FORBIDDEN_YEARS = new Set([1970]);

export type AgendaView = (typeof AGENDA_VIEWS)[number];
export type AgendaStatus = (typeof AGENDA_STATUSES)[number];
export type AgendaMode = (typeof AGENDA_MODES)[number];

export interface AgendaSearch {
  view: AgendaView;
  month: number; // 0..11 - JS Date index (temporary compatibility)
  year: number;
  status: AgendaStatus;
  mode?: AgendaMode;
}

export interface SanitizeResult {
  search: AgendaSearch;
  wasSanitized: boolean;
  reasons: string[];
}

export interface SanitizeOptions {
  source?: "url" | "internal";
}

export function getCurrentYear(): number {
  return new Date().getFullYear();
}

export function getCurrentMonth(): number {
  return new Date().getMonth();
}

export function getMaxYear(): number {
  return getCurrentYear() + 5;
}

export function sanitizeAgendaParams(
  raw: Record<string, unknown> | undefined | null,
  _opts?: SanitizeOptions,
): SanitizeResult {
  const reasons: string[] = [];
  const res: Partial<AgendaSearch> = {};

  // 1. Year
  const rawYear = Number(raw?.year);
  const currentYear = getCurrentYear();
  const maxYear = getMaxYear();

  if (
    !raw?.year ||
    isNaN(rawYear) ||
    !Number.isFinite(rawYear) ||
    rawYear < MIN_YEAR ||
    rawYear > maxYear ||
    FORBIDDEN_YEARS.has(rawYear)
  ) {
    res.year = currentYear;
    reasons.push(`Invalid year (${raw?.year}), fallback to ${currentYear}`);
  } else {
    res.year = rawYear;
  }

  // 2. Month
  const rawMonth = Number(raw?.month);
  const currentMonth = getCurrentMonth();
  if (
    raw?.month === undefined ||
    raw?.month === null ||
    isNaN(rawMonth) ||
    !Number.isInteger(rawMonth) ||
    rawMonth < 0 ||
    rawMonth > 11
  ) {
    res.month = currentMonth;
    reasons.push(`Invalid month (${raw?.month}), fallback to ${currentMonth}`);
  } else {
    res.month = rawMonth;
  }

  // 3. View
  const rawView = raw?.view as string;
  if (!AGENDA_VIEWS.includes(rawView as AgendaView)) {
    res.view = "month";
    if (rawView) reasons.push(`Invalid view (${rawView}), fallback to month`);
  } else {
    res.view = rawView as AgendaView;
  }

  // 4. Status
  const rawStatus = raw?.status as string;
  if (!AGENDA_STATUSES.includes(rawStatus as AgendaStatus)) {
    res.status = "all";
    if (rawStatus) reasons.push(`Invalid status (${rawStatus}), fallback to all`);
  } else {
    res.status = rawStatus as AgendaStatus;
  }

  // 5. Mode (Optional)
  const rawMode = raw?.mode as string;
  if (rawMode) {
    if (!AGENDA_MODES.includes(rawMode as AgendaMode)) {
      reasons.push(`Invalid mode (${rawMode}) removed`);
    } else {
      res.mode = rawMode as AgendaMode;
    }
  }

  return {
    search: res as AgendaSearch,
    wasSanitized: reasons.length > 0,
    reasons,
  };
}

/**
 * Stable key for validated AgendaSearch object
 */
export function getAgendaSearchKey(s: AgendaSearch): string {
  return `v:${s.view}|m:${s.month}|y:${s.year}|s:${s.status}${s.mode ? `|mode:${s.mode}` : ""}`;
}

/**
 * Stable key for raw/untrusted search params
 */
export function getRawAgendaSearchKey(raw: Record<string, unknown> | undefined | null): string {
  if (!raw) return "empty";
  // Sort keys to ensure stability
  return Object.keys(raw)
    .sort()
    .map((k) => `${k}:${String(raw[k])}`)
    .join("|");
}