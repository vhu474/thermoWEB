import type { FirebaseStorage, StorageReference } from 'firebase/storage';
import {
  deleteBooth,
  fieldSlug,
  isAccessDenied,
  isStaffEmail,
  listUsers,
  loadBooths,
  normaliseUnit,
  parseBooth,
  saveBooth,
} from './booths';

const firebase = vi.hoisted(() => ({
  ref: vi.fn(),
  listAll: vi.fn(),
  getBytes: vi.fn(),
  uploadString: vi.fn(),
  deleteObject: vi.fn(),
}));

vi.mock('firebase/storage', () => firebase);

const storage = {} as FirebaseStorage;
const item = (name: string) =>
  ({ name, fullPath: `users/ana@example.com/${name}` } as StorageReference);
const bytes = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).buffer;

const booth = (name: string) => ({
  name,
  fields: [
    {
      label: 'Temperature',
      unit: '°C',
      url: 'https://iotguru.cloud/field/abc/temperature',
    },
  ],
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  firebase.ref.mockImplementation((_storage, path: string) => ({
    fullPath: path,
  }));
});

describe('loadBooths', () => {
  it('reads every SBI file in the lowercased email folder, sorted by name', async () => {
    firebase.listAll.mockResolvedValue({
      items: [item('b10.json'), item('b2.json')],
    });
    firebase.getBytes.mockImplementation(async (file: StorageReference) =>
      bytes(booth(file.name === 'b2.json' ? 'Booth 2' : 'Booth 10'))
    );

    const booths = await loadBooths(storage, 'Ana@Example.com');

    expect(firebase.ref).toHaveBeenCalledWith(storage, 'users/ana@example.com');
    expect(booths.map((b) => [b.id, b.name])).toEqual([
      ['b2.json', 'Booth 2'],
      ['b10.json', 'Booth 10'],
    ]);
    expect(booths[0].fields).toEqual(booth('x').fields);
  });

  it('skips files that are not valid SBI JSON', async () => {
    firebase.listAll.mockResolvedValue({
      items: [item('good.json'), item('bad.json'), item('notes.txt')],
    });
    firebase.getBytes.mockImplementation(async (file: StorageReference) =>
      file.name === 'good.json'
        ? bytes(booth('Good'))
        : new TextEncoder().encode('{ not json').buffer
    );

    const booths = await loadBooths(storage, 'ana@example.com');

    expect(booths.map((b) => b.name)).toEqual(['Good']);
    expect(firebase.getBytes).toHaveBeenCalledTimes(2); // not notes.txt
  });

  it('has no booths when the folder does not exist yet', async () => {
    firebase.listAll.mockResolvedValue({ items: [] });

    expect(await loadBooths(storage, 'ana@example.com')).toEqual([]);
  });

  it('passes on access errors', async () => {
    const denied = Object.assign(new Error(), { code: 'storage/unauthorized' });
    firebase.listAll.mockResolvedValue({ items: [item('b.json')] });
    firebase.getBytes.mockRejectedValue(denied);

    await expect(loadBooths(storage, 'ana@example.com')).rejects.toBe(denied);
  });
});

describe('parseBooth', () => {
  it('needs a name and fields list', () => {
    expect(parseBooth('a.json', { fields: [] })).toBeNull();
    expect(parseBooth('a.json', { name: 'A' })).toBeNull();
    expect(parseBooth('a.json', null)).toBeNull();
    expect(parseBooth('a.json', { name: 'A', fields: [] })).toEqual({
      id: 'a.json',
      name: 'A',
      fields: [],
    });
  });

  it('drops fields without a label or URL, and keeps the unit optional', () => {
    const parsed = parseBooth('a.json', {
      name: 'A',
      fields: [{ label: 'Gas', url: 'https://x' }, { label: 'No URL' }, 5],
    });

    expect(parsed?.fields).toEqual([{ label: 'Gas', url: 'https://x' }]);
  });
});

describe('isStaffEmail', () => {
  it.each([
    ['ana@thermoflo.co.nz', true],
    ['Ana@ThermoFLO.co.nz', true],
    ['ana@thermoflo.co.nz.evil.com', false],
    ['ana@gmail.com', false],
    [null, false],
  ])('%s → %s', (email, staff) => {
    expect(isStaffEmail(email)).toBe(staff);
  });
});

describe('old chart settings', () => {
  it('ignores chart settings left in older files', () => {
    const parsed = parseBooth('a.json', {
      name: 'A',
      fields: [
        {
          label: 'T',
          url: 'https://x',
          ymin: 0,
          ymax: '80',
          lineWidth: 2,
          lineColor: '#EE2D30',
        },
      ],
    });

    expect(parsed?.fields).toEqual([{ label: 'T', url: 'https://x' }]);
  });
});

describe('listUsers', () => {
  it('lists the folders under users/, sorted', async () => {
    firebase.listAll.mockResolvedValue({
      prefixes: [{ name: 'zoe@x.com' }, { name: 'ana@x.com' }],
      items: [],
    });

    expect(await listUsers(storage)).toEqual(['ana@x.com', 'zoe@x.com']);
    expect(firebase.ref).toHaveBeenCalledWith(storage, 'users');
  });
});

describe('saveBooth', () => {
  it('writes the booth, without its id, as JSON in the lowercased folder', async () => {
    await saveBooth(storage, 'Ana@Example.com', {
      id: 'b1.json',
      ...booth('B1'),
    });

    expect(firebase.uploadString).toHaveBeenCalledWith(
      { fullPath: 'users/ana@example.com/b1.json' },
      JSON.stringify(booth('B1'), null, 2),
      'raw',
      { contentType: 'application/json' }
    );
  });
});

describe('deleteBooth', () => {
  it('deletes the booth file', async () => {
    await deleteBooth(storage, 'Ana@Example.com', 'b1.json');

    expect(firebase.deleteObject).toHaveBeenCalledWith({
      fullPath: 'users/ana@example.com/b1.json',
    });
  });
});

describe('normaliseUnit', () => {
  it.each([
    ['C', '°C'],
    ['c', '°C'],
    [' F ', '°F'],
    ['deg C', '°C'],
    ['˚C', '°C'],
    ['°C', '°C'],
    ['%', '%'],
    ['ppm', 'ppm'],
    ['kW', 'kW'],
  ])('%s → %s', (unit, shown) => {
    expect(normaliseUnit(unit)).toBe(shown);
  });

  it('is applied to units read from a file', () => {
    expect(
      parseBooth('a.json', {
        name: 'A',
        fields: [{ label: 'T', url: 'https://x', unit: 'C' }],
      })?.fields[0].unit
    ).toBe('°C');
  });
});

describe('isAccessDenied', () => {
  it('is true only for the rules refusing access', () => {
    expect(isAccessDenied({ code: 'storage/unauthorized' })).toBe(true);
    expect(isAccessDenied({ code: 'storage/retry-limit-exceeded' })).toBe(
      false
    );
    expect(isAccessDenied(undefined)).toBe(false);
  });
});

it('names fields in chart links by letters and digits only', () => {
  expect(fieldSlug('Gas Flow (m³)')).toBe('gasflowm');
  expect(fieldSlug('Temp 1')).toBe(fieldSlug('Temp-1'));
  expect(fieldSlug('°')).toBe('field');
});
