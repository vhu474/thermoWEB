// A field's readings for one day, from IoT GURU: fetched when the day opens
// and, while it's today, again every minute.

import { useEffect, useState } from 'react';
import { Reading, loadReadings } from '../../iotguru/measurements';

/** How often to fetch new readings. */
export const REFRESH_MS = 60 * 1000;

type Readings =
  | { kind: 'loading' }
  | { kind: 'ready'; readings: Reading[] }
  | { kind: 'error' };

/** A day's readings for a field, fetched now and, while the day isn't over,
 *  every REFRESH_MS. A failed refresh keeps showing the last readings. */
export const useReadings = (
  url: string,
  day: { start: number; end: number },
  now: () => number
): Readings => {
  // Tagged with the day they're for, so a different day's readings are
  // never shown (or used to place the window) while the new ones load.
  const [state, setState] = useState<{ day: number; readings: Readings }>({
    day: day.start,
    readings: { kind: 'loading' },
  });
  const { start, end } = day;

  useEffect(() => {
    let controller = new AbortController();
    let loaded = false;
    setState({ day: start, readings: { kind: 'loading' } });

    const load = () => {
      controller.abort();
      controller = new AbortController();
      loadReadings(url, { start, end }, controller.signal)
        .then((readings) => {
          loaded = true;
          setState({ day: start, readings: { kind: 'ready', readings } });
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          console.error('Could not load readings', error);
          if (!loaded) setState({ day: start, readings: { kind: 'error' } });
        });
    };

    load();
    // Past days don't change, so only today is refreshed.
    const timer = now() < end ? setInterval(load, REFRESH_MS) : undefined;
    return () => {
      clearInterval(timer);
      controller.abort();
    };
    // `now` is left out on purpose: it's only read to decide whether the day
    // is still running, and callers may pass a new function each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, start, end]);

  return state.day === start ? state.readings : { kind: 'loading' };
};
