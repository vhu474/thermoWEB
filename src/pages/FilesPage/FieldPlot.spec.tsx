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
const booth: Booth = { id: 'b1.json', name: 'Spray Booth 1', key: 'k', fields: [field] };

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

it('shows today’s last 6 hours, newest reading first', async () => {
  renderPlot();

  expect(screen.getByRole('heading', { name: 'Temperature of Spray Booth 1' })).toBeTruthy();
  expect(await screen.findByText('55')).toBeTruthy();
  expect(rows()).toEqual(['12:24PM55°C', '12:22PM45°C', '12:20PM30°C']);
  expect(screen.getByText('30/NOV/2026')).toBeTruthy();
});

it('drags back to earlier in the day', async () => {
  renderPlot();
  const chart = await screen.findByRole('img');
  await screen.findByText('55');

  // In the tests the chart has no size, so 1 screen px = 1 design px.
  fireEvent.pointerDown(chart, { button: 0, clientX: 100, pointerId: 1 });
  fireEvent.pointerMove(chart, { clientX: 250, pointerId: 1 });
  fireEvent.pointerUp(chart, { clientX: 250, pointerId: 1 });

  expect(rows()).toEqual(['6:00AM20°C']);
});

it('moves with the arrow keys', async () => {
  renderPlot();
  const chart = await screen.findByRole('img');
  await screen.findByText('55');

  // Each press moves half an hour: 7:00-1:00 back to 5:30-11:30.
  for (let i = 0; i < 3; i++) fireEvent.keyDown(chart, { key: 'ArrowLeft' });
  expect(rows()).toEqual(['6:00AM20°C']);
  // Midnight to 6 AM, which ends on the 6:00 reading.
  fireEvent.keyDown(chart, { key: 'Home' });
  expect(rows()).toEqual(['6:00AM20°C']);
  fireEvent.keyDown(chart, { key: 'End' });
  expect(rows()).toEqual([]);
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

describe('the window', () => {
  const day = { start: at(0), end: at(0, 0, 31) };

  it('ends at the hour after now, today', () => {
    // 1:00 PM is 1300 along, so the window is 700 to 1300 (7 AM to 1 PM).
    expect(startOffset(day, [], at(13))).toBe(700);
    expect(startOffset(day, [], at(12, 10))).toBe(700);
  });

  it('ends at the hour after the last reading on another day', () => {
    expect(
      startOffset(day, [{ time: at(9, 30), value: 1 }], at(12, 0, 31))
    ).toBe(400);
  });

  it('starts at midnight on a past day without readings', () => {
    expect(startOffset(day, [], at(12, 0, 31))).toBe(0);
  });

  it('stays within the day', () => {
    expect(clampOffset(-500, day)).toBe(0);
    expect(clampOffset(99999, day)).toBe(2400 - 600);
  });
});
