// The chart: a 600-wide window onto one day of readings at 100 per half
// hour, so it shows 3 hours; drag it (mouse or touch), scroll sideways, or
// use the arrow keys to see earlier or later in the day. Times are in the
// browser's time zone. The line breaks where readings are missing.
//
// It's drawn in the main panel's own design units (the SVG's viewBox), so it
// scales with the tile like everything else. In those units:
// - the grid lines run from x 22 to 652, at y 100 (the top) to 400 (the
//   bottom), with their values in the 22-52 strip on the left;
// - the window of time runs from x 52 to 652, with a line every half hour
//   from y 100 to 400 and its time centred below, around y 415.

import {
  KeyboardEvent,
  PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { Reading } from '../../iotguru/measurements';
import { PlotSettings, gridValues, showTime } from './plotSettings';

/** Width of the window of time: 3 hours. */
export const VIEW_WIDTH = 600;
/** Pixels per hour. */
export const HOUR_WIDTH = 200;
/** A time line every half hour, 100 apart. */
const TICK_WIDTH = HOUR_WIDTH / 2;

// Where things sit in the panel (see above).
const GRID_LEFT = 22;
const PLOT_LEFT = 52;
const PLOT_RIGHT = PLOT_LEFT + VIEW_WIDTH;
const PLOT_TOP = 100;
const PLOT_BOTTOM = 400;
const VALUE_X = (GRID_LEFT + PLOT_LEFT) / 2;
// Labels sit on a shared baseline, so a number (14) and its smaller unit or
// AM/PM (10) line up at the bottom. Each baseline is half the 14px text's
// cap height (about 5) below where Figma centres the label.
const CAP_HALF = 5;
/** A value's label is centred 7 above its line. */
const VALUE_BASELINE = -7 + CAP_HALF;
/** Times are centred at y 415.5. */
const TIME_BASELINE = 415.5 + CAP_HALF;
/** The gap between a number and its unit or AM/PM. */
const UNIT_GAP = 1;
// The SVG covers the panel's full width, from just above the top value to
// just below the times.
const VIEW_BOX = { x: 0, y: 70, width: 700, height: 370 };

const HOUR = 3600 * 1000;
const TICK = HOUR / 2;
/** Dots on each reading until they'd crowd each other. */
const MAX_DOTS = 300;
/** The line breaks where readings are missing for longer than this, or
 *  three times the usual time between readings, whichever is longer. */
export const MIN_GAP = 5 * 60 * 1000;

// ---------- Text that stays readable at any size ----------
//
// The chart is drawn in design units and scaled to fit its box, so on a small
// screen its 14-unit labels would shrink below what anyone can read. Instead,
// text never goes below MIN_TEXT_PX on screen: when the chart is small, its
// labels get bigger in design units, and fewer of them are drawn so they
// don't overlap. Every grid line is still drawn. At full size nothing changes.

/** The smallest text drawn on screen, in CSS pixels. */
export const MIN_TEXT_PX = 11;
/** The design's label and message sizes, in design units. */
const LABEL_SIZE = 14;
const MESSAGE_SIZE = 18;
/** The unit or AM/PM is 10 where the number is 14. */
const SMALL_RATIO = 10 / 14;
/** Average glyph widths in Roboto Light, in em, to estimate label widths. */
const DIGIT_EM = 0.55;
const SMALL_EM = 0.62;
/** Roboto's cap height, in em. */
const CAP_EM = 0.72;
/** Label every 1st, 2nd, 4th, … half hour, so labels past the first step
 *  always fall on whole hours. */
const TIME_LABEL_STEPS = [1, 2, 4, 6, 8, 12, 24];

/** Roughly how wide a label is in design units: a number at `size`, then a
 *  unit or AM/PM at the small size. */
export const labelWidth = (text: string, small: string, size: number) =>
  text.length * DIGIT_EM * size +
  (small ? UNIT_GAP + small.length * SMALL_EM * size * SMALL_RATIO : 0);

/**
 * Text sizes and label spacing for a chart drawn at `scale` screen pixels per
 * design unit, with `gridLines` horizontal lines.
 */
export const chartText = (scale: number, gridLines: number) => {
  const size = Math.max(LABEL_SIZE, MIN_TEXT_PX / scale);
  // A time label is about as wide as "12:30PM". Label every few half hours,
  // keeping a fifth of a label's width between neighbours.
  const timeWidth = labelWidth('12:30', 'PM', size) * 1.2;
  const timeEvery =
    TIME_LABEL_STEPS.find((n) => n * TICK_WIDTH >= timeWidth) ??
    TIME_LABEL_STEPS[TIME_LABEL_STEPS.length - 1];
  // Value labels sit above their lines, so each needs its own height of room.
  const lineGap = (PLOT_BOTTOM - PLOT_TOP) / Math.max(1, gridLines - 1);
  const valueEvery = Math.max(1, Math.ceil(size / lineGap));
  return {
    size,
    small: size * SMALL_RATIO,
    timeEvery,
    valueEvery,
    /** Times sit just under the plot, lower as they grow. */
    timeBaseline: Math.max(TIME_BASELINE, PLOT_BOTTOM + 6 + CAP_EM * size),
    message: Math.max(MESSAGE_SIZE, MIN_TEXT_PX / scale),
  };
};

/** Splits a message into lines that fit across the plot at `size`. */
export const wrapMessage = (text: string, size: number) => {
  const perLine = Math.max(10, Math.floor(VIEW_WIDTH / (size * 0.5)));
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= perLine) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  return lines;
};

/** The x position of a time, from the start of the day. */
export const timeToX = (time: number, dayStart: number) =>
  ((time - dayStart) / HOUR) * HOUR_WIDTH;

/** The window's position (its left edge, from the start of the day),
 *  kept within the day. */
export const clampOffset = (
  offset: number,
  day: { start: number; end: number }
) =>
  Math.min(
    Math.max(offset, 0),
    Math.max(0, timeToX(day.end, day.start) - VIEW_WIDTH)
  );

/** Where the window starts when a day opens: half an hour before the day's
 *  first reading (or at midnight, if that's earlier). Without readings,
 *  today ends at the half hour after now, and another day starts at
 *  midnight. */
export const startOffset = (
  day: { start: number; end: number },
  readings: Reading[],
  now: number
) => {
  const first = readings[0]?.time;
  if (first !== undefined) {
    return clampOffset(timeToX(first, day.start) - TICK_WIDTH, day);
  }
  const today = now >= day.start && now < day.end;
  if (!today) return 0;
  const endTick = Math.ceil(timeToX(now, day.start) / TICK_WIDTH) * TICK_WIDTH;
  return clampOffset(endTick - VIEW_WIDTH, day);
};

/** The times at the window's left and right edges. */
export const visibleRange = (offset: number, dayStart: number) => ({
  from: dayStart + (offset / HOUR_WIDTH) * HOUR,
  to: dayStart + ((offset + VIEW_WIDTH) / HOUR_WIDTH) * HOUR,
});

/**
 * The readings in runs with no gaps, so the line breaks where a device was
 * offline instead of drawing a straight line across time with no data. A
 * gap is a spell with no readings longer than MIN_GAP and three times the
 * usual (median) time between readings.
 */
export const splitAtGaps = (readings: Reading[]): Reading[][] => {
  if (readings.length < 2) return readings.length ? [readings] : [];
  const steps = readings
    .slice(1)
    .map((r, i) => r.time - readings[i].time)
    .sort((a, b) => a - b);
  const usual = steps[Math.floor(steps.length / 2)];
  const limit = Math.max(MIN_GAP, 3 * usual);

  const runs: Reading[][] = [[readings[0]]];
  for (let i = 1; i < readings.length; i++) {
    if (readings[i].time - readings[i - 1].time > limit) runs.push([]);
    runs[runs.length - 1].push(readings[i]);
  }
  return runs;
};

const formatValue = (value: number) => String(Math.round(value * 100) / 100);

const PlotChart = (props: {
  day: { start: number; end: number };
  readings: Reading[];
  settings: PlotSettings;
  unit?: string;
  offset: number;
  onOffsetChange: (offset: number) => void;
  /** Shown in the middle instead of the line, e.g. while loading. */
  message?: string;
}) => {
  const { day, readings, settings, offset, onOffsetChange } = props;
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; offset: number; scale: number } | null>(
    null
  );

  // How big the chart is on screen, in screen pixels per design unit, so its
  // text can stay readable (see chartText). Measured again on every resize.
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const measure = () => setScale(scaleOf(svg));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  // The latest values, for the wheel listener below.
  const latest = useRef({ offset, onOffsetChange, day });
  latest.current = { offset, onOffsetChange, day };

  const move = (to: number) => onOffsetChange(clampOffset(to, day));

  /** Screen pixels per design unit. */
  const scaleOf = (svg: SVGSVGElement) =>
    svg.getBoundingClientRect().width / VIEW_BOX.width || 1;

  // Sideways scrolling (trackpads, shift + wheel) moves the window. Added by
  // hand because React's wheel listeners can't stop the page scrolling.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      // Mostly-vertical scrolling is left to the page.
      const sideways = event.shiftKey
        ? event.deltaY || event.deltaX
        : Math.abs(event.deltaX) > Math.abs(event.deltaY)
        ? event.deltaX
        : 0;
      if (!sideways) return;
      event.preventDefault();
      const { offset: at, onOffsetChange: change, day: range } = latest.current;
      change(clampOffset(at + sideways / scaleOf(svg), range));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    // Dragging shouldn't focus the chart (and outline it); the keyboard
    // still can, with Tab.
    event.preventDefault();
    drag.current = {
      x: event.clientX,
      offset,
      scale: scaleOf(event.currentTarget),
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const start = drag.current;
    if (!start) return;
    move(start.offset - (event.clientX - start.x) / start.scale);
  };

  const endDrag = (event: PointerEvent<SVGSVGElement>) => {
    drag.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const step = { ArrowLeft: -TICK_WIDTH, ArrowRight: TICK_WIDTH }[event.key];
    if (step !== undefined) move(offset + step);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(Infinity);
    else return;
    event.preventDefault();
  };

  const { ymin, ymax } = settings;
  const y = (value: number) =>
    PLOT_BOTTOM - ((value - ymin) / (ymax - ymin)) * (PLOT_BOTTOM - PLOT_TOP);
  const x = (time: number) => PLOT_LEFT + timeToX(time, day.start) - offset;

  // The half hours in the window. (Within a hair, so rounding doesn't drop
  // the lines on the window's edges.)
  const ticks: number[] = [];
  for (let i = Math.max(0, Math.floor(offset / TICK_WIDTH)); ; i++) {
    const time = day.start + i * TICK;
    if (time > day.end || x(time) > PLOT_RIGHT + 0.01) break;
    if (x(time) >= PLOT_LEFT - 0.01) ticks.push(time);
  }

  const text = chartText(scale, settings.grid);
  /** The line width and dots are in screen pixels, as the settings say. */
  const dotRadius = (settings.width + 1.5) / scale;

  const points = readings.map((r) => [x(r.time), y(r.value)] as const);
  // One stroke per run of readings. A lone reading between gaps gets a
  // zero-length stroke, which the round line cap draws as a dot.
  const path = splitAtGaps(readings)
    .map((run) => {
      const line = run
        .map(
          (r, i) =>
            `${i ? 'L' : 'M'}${x(r.time).toFixed(1)} ${y(r.value).toFixed(1)}`
        )
        .join(' ');
      return run.length === 1 ? `${line} h0` : line;
    })
    .join(' ');
  const { from, to } = visibleRange(offset, day.start);
  const at = (time: number) => {
    const { clock, period } = showTime(time);
    return `${clock} ${period}`;
  };

  return (
    <svg
      ref={svgRef}
      className="plotChart"
      viewBox={`${VIEW_BOX.x} ${VIEW_BOX.y} ${VIEW_BOX.width} ${VIEW_BOX.height}`}
      role="img"
      aria-label={`Chart from ${at(from)} to ${at(
        to
      )}. Drag, or use the arrow keys, to move along the day.`}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={onKeyDown}
    >
      <defs>
        {/* The line stays in the window; a little room above and below
            keeps dots on the top and bottom lines whole. */}
        <clipPath id="plotArea">
          <rect
            x={PLOT_LEFT}
            y={PLOT_TOP - dotRadius - 1}
            width={VIEW_WIDTH}
            height={PLOT_BOTTOM - PLOT_TOP + 2 * (dotRadius + 1)}
          />
        </clipPath>
      </defs>

      {/* The horizontal lines, e.g. at 0, 25, 50, 75 and 100, each with its
          value on the left. */}
      {gridValues(settings).map((value, i) => {
        const label = formatValue(value);
        // Centred in the strip on the left while it fits there; otherwise
        // from the chart's left edge, running along above its line.
        const centred =
          labelWidth(label, props.unit ?? '', text.size) / 2 <= VALUE_X - 2;
        return (
          <g key={value}>
            <line
              className="plotGridLine"
              x1={GRID_LEFT}
              x2={PLOT_RIGHT}
              y1={y(value)}
              y2={y(value)}
            />
            {i % text.valueEvery === 0 && (
              <text
                className="plotAxisLabel"
                x={centred ? VALUE_X : 2}
                y={y(value) + VALUE_BASELINE}
                // Inline, because the stylesheet's sizes and centring would
                // override SVG attributes.
                style={{
                  fontSize: text.size,
                  textAnchor: centred ? undefined : 'start',
                }}
              >
                {label}
                {props.unit && (
                  <tspan
                    className="plotSmall"
                    dx={UNIT_GAP}
                    style={{ fontSize: text.small }}
                  >
                    {props.unit}
                  </tspan>
                )}
              </text>
            )}
          </g>
        );
      })}

      {/* Each half hour: a line in the window and its time below. */}
      {ticks.map((time) => {
        const { clock, period } = showTime(time);
        const px = x(time);
        const midnight = time === day.start || time === day.end;
        const labelled =
          Math.round((time - day.start) / TICK) % text.timeEvery === 0;
        return (
          <g key={time}>
            <line
              className={midnight ? 'plotGridLine plotDayEdge' : 'plotGridLine'}
              x1={px}
              x2={px}
              y1={PLOT_TOP}
              y2={PLOT_BOTTOM}
            />
            {labelled && (
              <text
                className="plotAxisLabel"
                x={px}
                y={text.timeBaseline}
                style={{ fontSize: text.size }}
              >
                {clock}
                <tspan
                  className="plotSmall"
                  dx={UNIT_GAP}
                  style={{ fontSize: text.small }}
                >
                  {period}
                </tspan>
              </text>
            )}
          </g>
        );
      })}

      {!props.message && (
        <g clipPath="url(#plotArea)">
          <path
            className="plotLine"
            d={path}
            stroke={settings.color}
            strokeWidth={settings.width}
            vectorEffect="non-scaling-stroke"
          />
          {points.length <= MAX_DOTS &&
            points.map(([px, py], i) => (
              <circle
                key={readings[i].time}
                cx={px}
                cy={py}
                r={dotRadius}
                fill={settings.color}
              />
            ))}
        </g>
      )}

      {props.message && (
        <text
          className="plotMessage"
          x={(PLOT_LEFT + PLOT_RIGHT) / 2}
          y={(PLOT_TOP + PLOT_BOTTOM) / 2}
          style={{ fontSize: text.message }}
        >
          {wrapMessage(props.message, text.message).map((line, i, lines) => (
            <tspan
              key={i}
              x={(PLOT_LEFT + PLOT_RIGHT) / 2}
              // 1.2em apart, centred on the middle as a block.
              dy={i === 0 ? `${-0.6 * (lines.length - 1)}em` : '1.2em'}
            >
              {line}
            </tspan>
          ))}
        </text>
      )}
    </svg>
  );
};

export default PlotChart;
