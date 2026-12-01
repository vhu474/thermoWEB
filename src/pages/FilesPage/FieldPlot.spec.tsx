import { fireEvent, render, screen, within } from '@testing-library/react';
import type { Booth } from '../../storage/booths';
import FieldPlot from './FieldPlot';
import { clampOffset, startOffset } from './PlotChart';

const mocks = vi.hoisted(() => ({ loadReadings: vi.fn() }));

vi.mock('../../iotguru/measurements', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../iotguru/measurements')>()),
  loadReadings: mocks.loadReadings,
}));

// jsdom has no PointerEvent, which drops clientX and button from the
// test's pointer events. A MouseEvent with a pointerId will do.
if (!('PointerEvent' in window)) {
  class PointerEvent extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  }
  Object.assign(window, { PointerEvent });
}

const at = (h: number, m = 0, day = 30) =>
  new Date(2026, 10, day, h, m).getTime();
const now = () => at(13);
const field = { label: 'Temperature', url: 'https://x', unit: '°C' };
const booth: Booth = { id: 'b1.json', name: 'Spray Booth 1', fields: [field] };

const renderPlot = (query = '', onParamsChange = vi.fn()) =>
  render(
    <FieldPlot
      booth={booth}
      field={field}
      params={new URLSearchParams(query)}
      onParamsChange={onParamsChange}
      now={now}
    />
  );

const rows = () =>
  within(screen.getByRole('region', { name: 'Plot chart' }))
    .queryAllByRole('listitem')
    .map((row) => row.textContent);

const allReadings = [
  { time: at(12, 0, 29), value: 99 }, // yesterday
  { time: at(6), value: 20 },
  { time: at(12, 20), value: 30 },
  { time: at(12, 22), value: 45 },
  { time: at(12, 24), value: 55 },
];

beforeEach(() => {
  vi.resetAllMocks();
  // Like IoT GURU: the readings in the requested range.
  mocks.loadReadings.mockImplementation(
    async (_url: string, range: { start: number; end: number }) =>
      allReadings.filter((r) => r.time >= range.start && r.time < range.end)
  );
});

it('asks for the plot date’s readings', async () => {
  renderPlot();
  await screen.findByText('55');
  expect(mocks.loadReadings).toHaveBeenCalledWith(
    'https://x',
    { start: at(0), end: at(0, 0, 31) },
    expect.any(AbortSignal)
  );
});

const allToday = [
  '12:24PM55°C',
  '12:22PM45°C',
  '12:20PM30°C',
  '6:00AM20°C',
];

/** The chart's window, from its accessible name, e.g. '7:00 AM to 1:00 PM'. */
const shownRange = (chart: HTMLElement) =>
  chart.getAttribute('aria-label')?.match(/from (.+?)\./)?.[1];

it('opens half an hour before the day’s first reading, and lists the whole day newest first', async () => {
  renderPlot();

  expect(screen.getByRole('heading', { name: 'Temperature of Spray Booth 1' })).toBeTruthy();
  expect(await screen.findByText('55')).toBeTruthy();
  expect(shownRange(screen.getByRole('img'))).toBe('5:30 AM to 8:30 AM');
  expect(rows()).toEqual(allToday);
  expect(screen.getByText('30/NOV/2026')).toBeTruthy();
});

it('drags back to earlier in the day, still listing the whole day', async () => {
  renderPlot();
  const chart = await screen.findByRole('img');
  await screen.findByText('55');

  // In the tests the chart has no size, so 1 screen px = 1 design px.
  fireEvent.pointerDown(chart, { button: 0, clientX: 100, pointerId: 1 });
  fireEvent.pointerMove(chart, { clientX: 250, pointerId: 1 });
  fireEvent.pointerUp(chart, { clientX: 250, pointerId: 1 });

  // 150 at 100 per half hour: 45 minutes earlier.
  expect(shownRange(chart)).toBe('4:45 AM to 7:45 AM');
  expect(rows()).toEqual(allToday);
});

it('moves with the arrow keys', async () => {
  renderPlot();
  const chart = await screen.findByRole('img');
  await screen.findByText('55');

  // Each press moves half an hour: 5:30-8:30 back to 4:00-7:00.
  for (let i = 0; i < 3; i++) fireEvent.keyDown(chart, { key: 'ArrowLeft' });
  expect(shownRange(chart)).toBe('4:00 AM to 7:00 AM');
  fireEvent.keyDown(chart, { key: 'Home' });
  expect(shownRange(chart)).toBe('12:00 AM to 3:00 AM');
  fireEvent.keyDown(chart, { key: 'End' });
  expect(shownRange(chart)).toBe('9:00 PM to 12:00 AM');
  expect(rows()).toEqual(allToday);
});

it('shows the plot date from the URL', async () => {
  renderPlot('date=2026-11-29');

  expect(await screen.findByText('29/NOV/2026')).toBeTruthy();
  expect(await screen.findByText('99')).toBeTruthy();
  expect(rows()).toEqual(['12:00PM99°C']);
});

it('says when a day has no readings', async () => {
  renderPlot('date=2026-11-01');

  expect(await screen.findByText('No readings on this day.')).toBeTruthy();
});

it('says when the readings can’t be loaded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mocks.loadReadings.mockRejectedValue(new Error('404'));
  renderPlot();

  expect(
    await screen.findByText('Couldn’t load the readings from IoT GURU.')
  ).toBeTruthy();
});

it('saves a new plot date to the URL, leaving today out', () => {
  const onParamsChange = vi.fn();
  renderPlot('date=2026-11-01', onParamsChange);
  const date = screen.getByLabelText(/Plot Date/);

  fireEvent.change(date, { target: { value: '2026-11-20' } });
  expect(onParamsChange.mock.calls[0][0].get('date')).toBe('2026-11-20');

  fireEvent.change(date, { target: { value: '2026-11-30' } });
  expect(onParamsChange.mock.calls[1][0].has('date')).toBe(false);
});

it('says how long ago the plot date was', () => {
  renderPlot();
  expect(screen.getByText('Today, Monday')).toBeTruthy();
});

it('steps a day back and forward with the buttons beside it', () => {
  const onParamsChange = vi.fn();
  const { rerender } = renderPlot('', onParamsChange);
  const next = () => screen.getByRole('button', { name: 'Next day' });

  // Today has no next day.
  expect((next() as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
  expect(onParamsChange.mock.calls[0][0].get('date')).toBe('2026-11-29');

  rerender(
    <FieldPlot
      booth={booth}
      field={field}
      params={new URLSearchParams('date=2026-11-29')}
      onParamsChange={onParamsChange}
      now={now}
    />
  );
  expect(screen.getByText('1 Day Ago, Sunday')).toBeTruthy();
  // Back to today, which is left out of the URL.
  fireEvent.click(next());
  expect(onParamsChange.mock.calls[1][0].has('date')).toBe(false);
});

describe('the window', () => {
  const day = { start: at(0), end: at(0, 0, 31) };

  // 200 per hour from midnight, so 9:30 AM is at 1900.
  it('starts half an hour before the day’s first reading', () => {
    const readings = [
      { time: at(9, 30), value: 1 },
      { time: at(15), value: 2 },
    ];
    expect(startOffset(day, readings, at(16))).toBe(1800);
    expect(startOffset(day, readings, at(12, 0, 31))).toBe(1800);
  });

  it('starts at midnight when the first reading is before 12:30 AM', () => {
    expect(startOffset(day, [{ time: at(0, 10), value: 1 }], at(13))).toBe(0);
  });

  it('ends at the half hour after now, today without readings', () => {
    // 1:00 PM is at 2600, so the window is 2000 to 2600 (10 AM to 1 PM).
    expect(startOffset(day, [], at(13))).toBe(2000);
    expect(startOffset(day, [], at(12, 10))).toBe(1900);
  });

  it('starts at midnight on a past day without readings', () => {
    expect(startOffset(day, [], at(12, 0, 31))).toBe(0);
  });

  it('stays within the day', () => {
    expect(clampOffset(-500, day)).toBe(0);
    expect(clampOffset(99999, day)).toBe(4800 - 600);
  });
});
