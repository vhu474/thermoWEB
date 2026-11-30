// Raw readings from IoT GURU, fetched straight from the browser (the API
// allows any origin). See https://iotguru.cloud/apidocs/measurement.
//
// GET https://api.iotguru.cloud/measurement/loadByEpoch/{epoch}/{node}/{field}
// returns every raw value of one UTC day as [timestamp (ms), value] pairs,
// newest first. {epoch} is the number of days since 1 January 1970 (UTC);
// {node} and {field} come from the field URL
// https://iotguru.cloud/field/{node}/{field}. No key is needed, as long as the
// field is public in IoT GURU (its "publicity" isn't private).
//
// (loadLastFloatValues needs the node key and returns at most 25 values from
// the last hour; loadByNodeId only returns averages. Neither suits a chart of
// a whole day of raw values.)

export type Reading = {
  /** Milliseconds since 1970 (UTC). Shown in the browser's own time zone. */
  time: number;
  value: number;
};

const API = 'https://api.iotguru.cloud';
const DAY = 24 * 3600 * 1000;

/** The node id and field name in https://iotguru.cloud/field/{node}/{field}. */
export const parseFieldUrl = (url: string) => {
  const match = url
    .trim()
    .match(/^https:\/\/iotguru\.cloud\/field\/([^/\s]+)\/([^/\s]+)\/?$/);
  return match ? { node: match[1], field: match[2] } : null;
};

/** The UTC days (IoT GURU "epochs") that overlap a time range. A local day
 *  usually spans two of them. */
export const epochsBetween = (start: number, end: number) => {
  const epochs: number[] = [];
  for (let e = Math.floor(start / DAY); e * DAY < end; e++) epochs.push(e);
  return epochs;
};

/** Turns the API's [time, value] pairs into readings, oldest first.
 *  Anything that isn't a pair of numbers is skipped. */
export const parseReadings = (data: unknown): Reading[] => {
  if (!Array.isArray(data)) return [];
  return data
    .flatMap((pair): Reading[] => {
      if (!Array.isArray(pair)) return [];
      const time = Number(pair[0]);
      const value = Number(pair[1]);
      if (!Number.isFinite(time) || !Number.isFinite(value)) return [];
      // Seconds rather than milliseconds (anything before 2001 in ms).
      return [{ time: time < 1e12 ? time * 1000 : time, value }];
    })
    .sort((a, b) => a.time - b.time);
};

/** Fetches a field's raw readings from `start` (inclusive) to `end`
 *  (exclusive); everything outside that range is dropped. */
export const loadReadings = async (
  fieldUrl: string,
  range: { start: number; end: number },
  signal?: AbortSignal
): Promise<Reading[]> => {
  const parsed = parseFieldUrl(fieldUrl);
  if (!parsed) throw new Error(`Not an IoT GURU field URL: ${fieldUrl}`);
  const node = encodeURIComponent(parsed.node);
  const field = encodeURIComponent(parsed.field);

  const days = await Promise.all(
    epochsBetween(range.start, range.end).map(async (epoch) => {
      const response = await fetch(
        `${API}/measurement/loadByEpoch/${epoch}/${node}/${field}`,
        { signal }
      );
      if (!response.ok) {
        throw new Error(
          `IoT GURU answered ${response.status} for ${parsed.field}`
        );
      }
      // An empty body means no readings that day.
      const text = await response.text();
      return text.trim() ? parseReadings(JSON.parse(text)) : [];
    })
  );

  // One reading per time, in case IoT GURU repeats one across two days.
  const byTime = new Map(
    days
      .flat()
      .filter((r) => r.time >= range.start && r.time < range.end)
      .map((r) => [r.time, r])
  );
  return [...byTime.values()].sort((a, b) => a.time - b.time);
};
