export type DateParts = {
  year: number;
  month: number;
  day: number;
  hour?: number;
  minute?: number;
  second?: number;
  millisecond?: number;
};

export type FormatOptions = {
  dateStyle?: Intl.DateTimeFormatOptions['dateStyle'];
  timeStyle?: Intl.DateTimeFormatOptions['timeStyle'];
  timeZone?: string;
  seconds?: boolean;
  locale?: string;
};

/** User’s IANA time zone, e.g., "America/Los_Angeles" */
export function getUserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Parse ISO or Date to a Date */
function asDate(input: string | Date): Date {
  return input instanceof Date ? new Date(input.getTime()) : new Date(input);
}

/** Format any instant as local time (optionally in a provided zone) */
export function formatLocal(
  input: string | Date,
  opts: FormatOptions = {}
): string {
  const d = asDate(input);
  const locale = opts.locale || undefined;
  const timeZone = opts.timeZone || getUserTimeZone();
  const fmt = new Intl.DateTimeFormat(locale, {
    dateStyle: opts.dateStyle ?? 'medium',
    timeStyle: opts.timeStyle ?? 'short',
    timeZone,
  });
  return fmt.format(d);
}

/** ISO date (yyyy-mm-dd) in a specific zone for a given instant */
export function toISODateInZone(instant: Date, timeZone: string): string {
  const dtf = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return dtf.format(instant);
}

/** UTC ISO → local formats */
export function fromUtc(
  utcIso: string,
  opts: FormatOptions = {}
): {
  formatted: string;
  date: string;
  time: string;
  zone: string;
  dateObject: Date;
} {
  const zone = opts.timeZone || getUserTimeZone();
  const d = new Date(utcIso);
  if (Number.isNaN(d.getTime())) throw new Error('Invalid UTC ISO datetime');
  const locale = opts.locale || undefined;

  const timeFmt = new Intl.DateTimeFormat(locale, {
    timeStyle: opts.seconds ? 'medium' : 'short',
    timeZone: zone,
  });
  const dtFmt = new Intl.DateTimeFormat(locale, {
    dateStyle: opts.dateStyle ?? 'medium',
    timeStyle: opts.timeStyle ?? 'short',
    timeZone: zone,
  });
  return {
    formatted: dtFmt.format(d),
    date: toISODateInZone(d, zone),
    time: timeFmt.format(d),
    zone,
    dateObject: d,
  };
}

/**
 * Local (user zone by default) → UTC ISO
 * local: Date OR { date: 'yyyy-mm-dd', time?: 'HH:mm[:ss]' }
 */
export function toUtc(
  local: Date | { date: string; time?: string },
  opts: { timeZone?: string } = {}
): string {
  const zone = opts.timeZone || getUserTimeZone();

  // Prefer Temporal when present (exact zone math)
  const hasTemporal =
    typeof (globalThis as any).Temporal !== 'undefined' &&
    !!(globalThis as any).Temporal.ZonedDateTime;
  if (hasTemporal) {
    const T = (globalThis as any).Temporal;
    if (local instanceof Date) {
      const zdt = T.ZonedDateTime.from({
        year: local.getFullYear(),
        month: local.getMonth() + 1,
        day: local.getDate(),
        hour: local.getHours(),
        minute: local.getMinutes(),
        second: local.getSeconds(),
        timeZone: zone,
      });
      return zdt.toInstant().toString();
    } else {
      const [y, m, d] = local.date.split('-').map(Number);
      const [hh, mm = '0', ss = '0'] = (local.time || '00:00').split(':');
      const zdt = T.ZonedDateTime.from({
        year: y,
        month: Number(m),
        day: Number(d),
        hour: Number(hh),
        minute: Number(mm),
        second: Number(ss),
        timeZone: zone,
      });
      return zdt.toInstant().toString();
    }
  }

  // Fallbacks without Temporal
  if (zone === getUserTimeZone()) {
    // User local: construct a local Date and export ISO.
    const d =
      local instanceof Date
        ? new Date(local)
        : new Date(`${local.date}T${local.time || '00:00'}`);
    if (Number.isNaN(d.getTime())) throw new Error('Invalid local date/time');
    return d.toISOString();
  }

  // Best-effort for arbitrary zone: infer offset using Intl.
  const guess = new Date(
    local instanceof Date ? local : `${local.date}T${local.time || '00:00'}`
  );
  let ts = guess.getTime();
  for (let i = 0; i < 3; i++) {
    const off = tzOffsetAt(ts, zone); // minutes like getTimezoneOffset()
    const corrected = new Date(ts - off * 60_000).getTime();
    if (Math.abs(corrected - ts) < 1) break;
    ts = corrected;
  }
  return new Date(ts).toISOString();
}

/** Offset minutes for a timestamp in a zone (same sign as getTimezoneOffset) */
function tzOffsetAt(epochMs: number, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = dtf
    .formatToParts(new Date(epochMs))
    .reduce<Record<string, string>>((acc, p) => {
      if (p.type !== 'literal') acc[p.type] = p.value;
      return acc;
    }, {});
  const yyyy = Number(parts['year']);
  const MM = Number(parts['month']);
  const dd = Number(parts['day']);
  const hh = Number(parts['hour']);
  const mm = Number(parts['minute']);
  const ss = Number(parts['second']);
  const utc = Date.UTC(yyyy, MM - 1, dd, hh, mm, ss);
  return -(utc - epochMs) / 60_000;
}
