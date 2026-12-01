import {
  DEFAULT_SETTINGS,
  dayRange,
  fieldSlug,
  gridValues,
  parseSetting,
  readSettings,
  showDate,
  showDaysAgo,
  showTime,
  toDateParam,
  writeSetting,
} from './plotSettings';

const at = (h: number, m = 0) => new Date(2026, 10, 30, h, m).getTime();

describe('readSettings', () => {
  it('uses the defaults when the URL has none', () => {
    expect(readSettings(new URLSearchParams(), 'Temperature')).toEqual(
      DEFAULT_SETTINGS
    );
  });

  it('reads each field’s own settings', () => {
    const params = new URLSearchParams(
      'temperature.ymax=120&temperature.color=112233&gas.width=4&temperature.grid=7'
    );
    expect(readSettings(params, 'Temperature')).toEqual({
      ...DEFAULT_SETTINGS,
      ymax: 120,
      grid: 7,
      color: '#112233',
    });
    expect(readSettings(params, 'Gas').width).toBe(4);
  });

  it('lets a link move both ends of the scale past the defaults', () => {
    const params = new URLSearchParams('t.ymin=100&t.ymax=200');
    expect(readSettings(params, 'T')).toMatchObject({ ymin: 100, ymax: 200 });
  });

  it('ignores settings that make no sense', () => {
    const params = new URLSearchParams(
      't.ymin=90&t.ymax=10&t.width=-1&t.color=red&t.grid=1'
    );
    expect(readSettings(params, 'T')).toEqual(DEFAULT_SETTINGS);
  });
});

describe('parseSetting', () => {
  it.each([
    ['width', '3', 3],
    ['width', '1.5 Pixels', 1.5],
    ['width', '2px', 2],
    ['color', 'ee2d30', '#EE2D30'],
    ['color', '#fff', '#FFF'],
    ['ymin', '-10', -10],
    ['ymax', '100', 100],
    ['grid', '9', 9],
  ] as const)('%s %s → %s', (key, text, value) => {
    expect(parseSetting(key, text, DEFAULT_SETTINGS)).toEqual({ value });
  });

  it.each([
    ['width', '0', /Line Width/],
    ['width', 'thick', /number/],
    ['color', 'red', /hex/],
    ['ymin', '100', /less than/],
    ['ymax', '0', /more than/],
    ['grid', '2.5', /whole number/],
    ['grid', '1', /whole number/],
    ['ymax', '', /number/],
  ] as const)('rejects %s %s', (key, text, message) => {
    const result = parseSetting(key, text, DEFAULT_SETTINGS);
    expect('error' in result && result.error).toMatch(message);
  });
});

it('writes a setting without the colour’s #', () => {
  const params = new URLSearchParams('booth=b1.json');
  expect(writeSetting(params, 'Gas Flow', 'color', '#ABCDEF').toString()).toBe(
    'booth=b1.json&gasflow.color=ABCDEF'
  );
  expect(params.toString()).toBe('booth=b1.json');
});

it('names fields in the URL by letters and digits only', () => {
  expect(fieldSlug('Gas Flow (m³)')).toBe('gasflowm');
  expect(fieldSlug('°')).toBe('field');
});

it('spaces the default 5 grid lines from 0 to 100 as 0, 25, 50, 75, 100', () => {
  expect(gridValues(DEFAULT_SETTINGS)).toEqual([0, 25, 50, 75, 100]);
  expect(gridValues({ ...DEFAULT_SETTINGS, ymin: 0, ymax: 1, grid: 4 })).toEqual(
    [0, 0.333, 0.667, 1]
  );
});

describe('the plot date', () => {
  const now = at(15, 30);

  it('is today without a date in the URL', () => {
    expect(dayRange(null, now)).toEqual({
      start: at(0),
      end: new Date(2026, 11, 1).getTime(),
    });
  });

  it('is the date in the URL, in local time', () => {
    expect(dayRange('2026-11-02', now).start).toBe(
      new Date(2026, 10, 2).getTime()
    );
  });

  it('falls back to today for a date that doesn’t exist', () => {
    expect(dayRange('2026-02-30', now).start).toBe(at(0));
    expect(dayRange('yesterday', now).start).toBe(at(0));
  });

  it('round-trips through the URL form', () => {
    expect(toDateParam(now)).toBe('2026-11-30');
  });

  it('shows as in the design', () => {
    expect(showDate(now)).toBe('30/NOV/2026');
  });

  it('says how many days ago it was, with the day of the week', () => {
    expect(showDaysAgo(at(0), now)).toBe('Today, Monday');
    expect(showDaysAgo(new Date(2026, 10, 29).getTime(), now)).toBe(
      '1 Day Ago, Sunday'
    );
    expect(showDaysAgo(new Date(2026, 10, 2).getTime(), now)).toBe(
      '28 Days Ago, Monday'
    );
    // Just after midnight it's already the next day.
    expect(showDaysAgo(at(0), new Date(2026, 11, 1, 0, 1).getTime())).toBe(
      '1 Day Ago, Monday'
    );
  });
});

it('shows times as hour:minute and AM or PM', () => {
  expect(showTime(at(12, 20))).toEqual({ clock: '12:20', period: 'PM' });
  expect(showTime(at(9, 5))).toEqual({ clock: '9:05', period: 'AM' });
});
