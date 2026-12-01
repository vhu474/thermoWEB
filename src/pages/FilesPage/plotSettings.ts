// The client page's plot settings, kept in the page's URL so a customer can
// change them, bookmark the link and get the same chart next time. Nothing
// here is stored in Firebase.
//
//   /FilesPage?booth=device-1.json&field=Temperature&date=2026-11-30
//     &temperature.ymin=0&temperature.ymax=100&temperature.grid=5
//     &temperature.width=2&temperature.color=EE2D30
//
// - booth, field: the open booth (its file name) and field (its name).
// - date: the day shown, as YYYY-MM-DD in the browser's time zone. Left out,
//   the chart shows today, so a bookmark keeps following the live data.
// - {field}.ymin / .ymax / .grid / .width / .color: each field's own chart
//   settings ({field} is the field's name in lower case, letters and digits
//   only), so one link can set up every field. Left out, the defaults apply.

export type PlotSettings = {
  ymin: number;
  ymax: number;
  /** How many horizontal lines, evenly spaced from ymin to ymax. */
  grid: number;
  /** Line width in px. */
  width: number;
  /** Line colour, e.g. '#EE2D30'. */
  color: string;
};

export const DEFAULT_SETTINGS: PlotSettings = {
  ymin: 0,
  ymax: 100,
  grid: 5,
  width: 2,
  color: '#EE2D30',
};

export type SettingKey = keyof PlotSettings;

const COLOR = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The URL prefix for a field's settings, e.g. 'Gas Flow' → 'gasflow'. */
export const fieldSlug = (label: string) =>
  label.toLowerCase().replace(/[^a-z0-9]/g, '') || 'field';

const param = (label: string, key: SettingKey) => `${fieldSlug(label)}.${key}`;

/**
 * Checks one setting as typed (in the page or the URL). Returns the value to
 * use, or a message saying what's wrong. `current` is needed to check
 * ymin < ymax.
 */
export const parseSetting = (
  key: SettingKey,
  text: string,
  current: PlotSettings
): { value: number | string } | { error: string } => {
  const trimmed = text.trim();
  if (key === 'color') {
    if (!COLOR.test(trimmed)) {
      return { error: 'Line Color must be a hex colour like #EE2D30.' };
    }
    return { value: `#${trimmed.replace('#', '').toUpperCase()}` };
  }

  const number = Number(trimmed.replace(/\s*(px|pixels?)$/i, ''));
  if (trimmed === '' || !Number.isFinite(number)) {
    return { error: `${LABELS[key]} must be a number.` };
  }
  switch (key) {
    case 'width':
      return number > 0 && number <= 20
        ? { value: number }
        : { error: 'Line Width must be between 0 and 20 pixels.' };
    case 'grid':
      return Number.isInteger(number) && number >= 2 && number <= 21
        ? { value: number }
        : { error: 'Y Grid Lines must be a whole number from 2 to 21.' };
    case 'ymin':
      return number < current.ymax
        ? { value: number }
        : { error: 'Y Scale Min must be less than Y Scale Max.' };
    case 'ymax':
      return number > current.ymin
        ? { value: number }
        : { error: 'Y Scale Max must be more than Y Scale Min.' };
  }
};

export const LABELS: Record<SettingKey, string> = {
  width: 'Line Width',
  color: 'Line Color',
  ymin: 'Y Scale Min',
  ymax: 'Y Scale Max',
  grid: 'Y Grid Lines',
};

/** A field's settings from the URL. Values that don't make sense are
 *  ignored, so a mistyped link still shows a chart. */
export const readSettings = (
  params: URLSearchParams,
  label: string
): PlotSettings => {
  const settings = { ...DEFAULT_SETTINGS };
  // ymin and ymax are checked together, so a link can move both at once
  // (e.g. 100 to 200, where 100 alone would be above the default max).
  const ymin = Number(params.get(param(label, 'ymin')) ?? NaN);
  const ymax = Number(params.get(param(label, 'ymax')) ?? NaN);
  const hasMin = params.has(param(label, 'ymin')) && Number.isFinite(ymin);
  const hasMax = params.has(param(label, 'ymax')) && Number.isFinite(ymax);
  const min = hasMin ? ymin : settings.ymin;
  const max = hasMax ? ymax : settings.ymax;
  if (min < max) {
    settings.ymin = min;
    settings.ymax = max;
  }
  for (const key of ['grid', 'width', 'color'] as const) {
    const text = params.get(param(label, key));
    if (text === null) continue;
    const result = parseSetting(key, text, settings);
    if ('value' in result) {
      (settings as Record<SettingKey, number | string>)[key] = result.value;
    }
  }
  return settings;
};

/** The URL with one of a field's settings changed. */
export const writeSetting = (
  params: URLSearchParams,
  label: string,
  key: SettingKey,
  value: number | string
) => {
  const next = new URLSearchParams(params);
  next.set(
    param(label, key),
    key === 'color' ? String(value).replace('#', '') : String(value)
  );
  return next;
};

/** How a setting reads on the page, e.g. '2 Pixels'. */
export const showSetting = (key: SettingKey, settings: PlotSettings) =>
  key === 'width' ? `${settings.width} Pixels` : String(settings[key]);

/** The values the horizontal lines sit at, e.g. 0, 25, 50, 75, 100. */
export const gridValues = ({ ymin, ymax, grid }: PlotSettings) =>
  Array.from({ length: grid }, (_, i) => {
    const value = ymin + ((ymax - ymin) * i) / (grid - 1);
    return Math.round(value * 1000) / 1000;
  });

// ---------- The plot date ----------

/** YYYY-MM-DD for a time, in the browser's time zone. */
export const toDateParam = (time: number) => {
  const date = new Date(time);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`;
};

/** The start and end (exclusive) of a day in the browser's time zone. The
 *  date comes from the URL; anything that isn't a real date means today. */
export const dayRange = (date: string | null, now = Date.now()) => {
  const match = date?.match(DATE);
  let start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (match) {
    const [year, month, day] = match.slice(1).map(Number);
    const picked = new Date(year, month - 1, day);
    if (
      picked.getFullYear() === year &&
      picked.getMonth() === month - 1 &&
      picked.getDate() === day
    ) {
      start = picked;
    }
  }
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start: start.getTime(), end: end.getTime() };
};

/** A date the way the design shows it, e.g. '30/NOV/2026'. */
export const showDate = (time: number) => {
  const date = new Date(time);
  const month = date
    .toLocaleString('en', { month: 'short' })
    .toUpperCase();
  return `${String(date.getDate()).padStart(2, '0')}/${month}/${date.getFullYear()}`;
};

/** How long ago the plot date was, with its day of the week, in the
 *  browser's time zone: 'Today, Tuesday', '1 Day Ago, Monday',
 *  '2 Days Ago, Sunday'. Counted in calendar days, not 24-hour spans. */
export const showDaysAgo = (time: number, now = Date.now()) => {
  const day = new Date(time);
  const today = new Date(now);
  // UTC dates of the local calendar days, so a daylight-saving change in
  // between doesn't make a day 23 or 25 hours long.
  const days = Math.round(
    (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) -
      Date.UTC(day.getFullYear(), day.getMonth(), day.getDate())) /
      (24 * 60 * 60 * 1000)
  );
  const weekday = day.toLocaleString('en', { weekday: 'long' });
  const ago =
    days === 0 ? 'Today' : days === 1 ? '1 Day Ago' : `${days} Days Ago`;
  return `${ago}, ${weekday}`;
};

/** A time in the browser's own time zone, split as the design shows it,
 *  e.g. { clock: '12:20', period: 'PM' }. */
export const showTime = (time: number) => {
  const parts = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(time));
  const period = parts.find((part) => part.type === 'dayPeriod')?.value ?? '';
  const clock = parts
    .filter((part) => part.type !== 'dayPeriod')
    .map((part) => part.value)
    .join('')
    .trim();
  return { clock, period: period.toUpperCase().replace(/\./g, '') };
};
