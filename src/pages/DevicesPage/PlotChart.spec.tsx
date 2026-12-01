import { render } from '@testing-library/react';
import PlotChart, {
  MIN_GAP,
  MIN_TEXT_PX,
  chartText,
  splitAtGaps,
  wrapMessage,
} from './PlotChart';
import { DEFAULT_SETTINGS } from './plotSettings';

const MINUTE = 60 * 1000;
const at = (...minutes: number[]) =>
  minutes.map((m) => ({ time: m * MINUTE, value: m }));
const times = (runs: { time: number }[][]) =>
  runs.map((run) => run.map((r) => r.time / MINUTE));

describe('splitAtGaps', () => {
  it('keeps readings at a steady rate in one run', () => {
    expect(times(splitAtGaps(at(0, 1, 2, 3, 4)))).toEqual([[0, 1, 2, 3, 4]]);
  });

  it('breaks the line where a device went offline', () => {
    // Every minute, then nothing for two hours.
    expect(times(splitAtGaps(at(0, 1, 2, 122, 123)))).toEqual([
      [0, 1, 2],
      [122, 123],
    ]);
  });

  it('allows for devices that report slowly', () => {
    // Every 30 minutes is normal for this device, not a gap.
    expect(times(splitAtGaps(at(0, 30, 60, 90)))).toEqual([[0, 30, 60, 90]]);
  });

  it(`never breaks for a pause of ${MIN_GAP / MINUTE} minutes or less`, () => {
    const seconds = [0, 10, 20, 30, 30 + MIN_GAP / 1000].map((s) => ({
      time: s * 1000,
      value: 1,
    }));
    expect(splitAtGaps(seconds)).toHaveLength(1);
  });

  it('handles no readings and a single reading', () => {
    expect(splitAtGaps([])).toEqual([]);
    expect(times(splitAtGaps(at(5)))).toEqual([[5]]);
  });
});

describe('chartText', () => {
  it('keeps the design at full size', () => {
    expect(chartText(1, 5)).toMatchObject({
      size: 14,
      timeEvery: 1,
      valueEvery: 1,
      message: 18,
    });
    // Even with the most grid lines, every value is labelled.
    expect(chartText(1, 21).valueEvery).toBe(1);
  });

  it(`never lets text drop below ${MIN_TEXT_PX}px on screen`, () => {
    for (const scale of [1, 0.7, 0.4, 0.275, 0.2]) {
      const text = chartText(scale, 5);
      expect(text.size * scale).toBeGreaterThanOrEqual(MIN_TEXT_PX - 1e-9);
      expect(text.message * scale).toBeGreaterThanOrEqual(MIN_TEXT_PX - 1e-9);
    }
  });

  it('labels fewer times and values as the text grows, on whole hours', () => {
    // About a phone held upright: the tile is 275px wide.
    const small = chartText(0.275, 21);
    expect(small.timeEvery).toBeGreaterThan(1);
    expect(small.timeEvery % 2).toBe(0);
    expect(small.valueEvery).toBeGreaterThan(1);
  });

  it('moves the times down as they grow, so they stay under the plot', () => {
    expect(chartText(0.275, 5).timeBaseline).toBeGreaterThan(
      chartText(1, 5).timeBaseline
    );
  });
});

describe('wrapMessage', () => {
  it('keeps a short message on one line', () => {
    expect(wrapMessage('Loading readings…', 18)).toEqual(['Loading readings…']);
  });

  it('wraps a long message at large sizes, keeping every word', () => {
    const message = 'Couldn’t load the readings from IoT GURU.';
    const lines = wrapMessage(message, 40);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe(message);
  });
});

describe('PlotChart at different sizes', () => {
  const dayStart = new Date(2026, 10, 30).getTime();
  const day = { start: dayStart, end: dayStart + 24 * 60 * MINUTE };
  const readings = [
    { time: dayStart + 30 * MINUTE, value: 40 },
    { time: dayStart + 60 * MINUTE, value: 60 },
  ];

  /** Renders the chart as if drawn `width` CSS pixels wide (700 = full). */
  const renderAt = (width: number) => {
    vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width,
    } as DOMRect);
    return render(
      <PlotChart
        day={day}
        readings={readings}
        settings={DEFAULT_SETTINGS}
        unit="°C"
        offset={0}
        onOffsetChange={() => undefined}
      />
    );
  };

  /** The time labels, e.g. "12:30 AM". */
  const timeLabels = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('text.plotAxisLabel'))
      .map((t) => t.textContent ?? '')
      .filter((t) => /AM|PM/.test(t));

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('labels every half hour at full size', () => {
    const { container } = renderAt(700);
    // 3 hours from midnight: 12:00 to 3:00, every half hour.
    expect(timeLabels(container)).toHaveLength(7);
    const label = container.querySelector('text.plotAxisLabel');
    expect(parseFloat((label as SVGElement).style.fontSize)).toBe(14);
  });

  it('keeps text readable on a phone-sized chart', () => {
    const width = 192.5; // the 700-unit chart at --u = 0.275
    const scale = width / 700;
    const { container } = renderAt(width);

    // Hourly labels only, so they don't overlap.
    expect(timeLabels(container)).toHaveLength(4);
    for (const text of Array.from(
      container.querySelectorAll('text.plotAxisLabel')
    )) {
      const size = parseFloat((text as SVGElement).style.fontSize);
      expect(size * scale).toBeGreaterThanOrEqual(MIN_TEXT_PX - 1e-9);
    }
  });

  it('draws the line width in real screen pixels', () => {
    const scale = 192.5 / 700;
    const { container } = renderAt(192.5);
    expect(
      container.querySelector('path.plotLine')?.getAttribute('vector-effect')
    ).toBe('non-scaling-stroke');
    // The dot's radius in design units, scaled to the screen, is the
    // design's 3.5px.
    const r = Number(container.querySelector('circle')?.getAttribute('r'));
    expect(r * scale).toBeCloseTo(DEFAULT_SETTINGS.width + 1.5);
  });
});

it('starts value labels at the left edge when they no longer fit the strip', () => {
  vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 192.5,
  } as DOMRect);
  const dayStart = new Date(2026, 10, 30).getTime();
  const { container } = render(
    <PlotChart
      day={{ start: dayStart, end: dayStart + 24 * 60 * MINUTE }}
      readings={[]}
      settings={DEFAULT_SETTINGS}
      unit="°C"
      offset={0}
      onOffsetChange={() => undefined}
    />
  );
  const hundred = Array.from(
    container.querySelectorAll<SVGElement>('text.plotAxisLabel')
  ).find((t) => t.textContent === '100°C');
  expect(hundred?.style.textAnchor).toBe('start');
  vi.restoreAllMocks();
});
