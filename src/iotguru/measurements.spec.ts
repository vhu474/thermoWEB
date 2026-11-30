import {
  epochsBetween,
  loadReadings,
  parseFieldUrl,
  parseReadings,
} from './measurements';

const url = 'https://iotguru.cloud/field/pChrcEl7tBGUUJ2w6joR8Q/temperature';
const DAY = 24 * 3600 * 1000;

afterEach(() => {
  vi.unstubAllGlobals();
});

it('reads the node and field from a field URL', () => {
  expect(parseFieldUrl(url)).toEqual({
    node: 'pChrcEl7tBGUUJ2w6joR8Q',
    field: 'temperature',
  });
  expect(parseFieldUrl(`${url}/`)?.field).toBe('temperature');
  expect(parseFieldUrl('https://example.com/field/a/b')).toBeNull();
});

it('finds the UTC days a local day overlaps', () => {
  // 30 Nov in New Zealand (UTC+13) is 29 Nov 11:00 to 30 Nov 11:00 UTC.
  const start = Date.UTC(2026, 10, 29, 11);
  expect(epochsBetween(start, start + DAY)).toEqual([20786, 20787]);
  // A day that is exactly one UTC day.
  expect(epochsBetween(20787 * DAY, 20788 * DAY)).toEqual([20787]);
});

it('turns [time, value] pairs into readings, oldest first', () => {
  expect(
    parseReadings([
      [1796018400000, 55],
      [1796018100000, '30.5'],
      ['bad', 1],
      [1796018200, 45], // seconds
      'junk',
    ])
  ).toEqual([
    { time: 1796018100000, value: 30.5 },
    { time: 1796018200000, value: 45 },
    { time: 1796018400000, value: 55 },
  ]);
  expect(parseReadings(null)).toEqual([]);
});

it('fetches each UTC day of the range and keeps only the range', async () => {
  const start = Date.UTC(2026, 10, 29, 11);
  const fetch = vi.fn(async (request: string) => ({
    ok: true,
    text: async () =>
      request.includes('/20786/')
        ? `[[${start - 1000},1],[${start + 1000},2]]`
        : `[[${start + DAY - 1},3],[${start + DAY},4]]`,
  }));
  vi.stubGlobal('fetch', fetch);

  expect(await loadReadings(url, { start, end: start + DAY })).toEqual([
    { time: start + 1000, value: 2 },
    { time: start + DAY - 1, value: 3 },
  ]);
  expect(fetch.mock.calls.map((call) => call[0])).toEqual([
    'https://api.iotguru.cloud/measurement/loadByEpoch/20786/pChrcEl7tBGUUJ2w6joR8Q/temperature',
    'https://api.iotguru.cloud/measurement/loadByEpoch/20787/pChrcEl7tBGUUJ2w6joR8Q/temperature',
  ]);
});

it('treats an empty answer as no readings, and an error as a failure', async () => {
  const range = { start: 0, end: DAY };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce({ ok: true, text: async () => '' })
    .mockResolvedValueOnce({ ok: false, status: 404 });
  vi.stubGlobal('fetch', fetch);

  expect(await loadReadings(url, range)).toEqual([]);
  await expect(loadReadings(url, range)).rejects.toThrow(/404/);
  await expect(loadReadings('https://x', range)).rejects.toThrow(/field URL/);
});
