import type { FirebaseStorage, StorageReference } from 'firebase/storage';
import {
  deleteDevice,
  fieldSlug,
  isAccessDenied,
  isStaffEmail,
  listUsers,
  loadDevices,
  normaliseUnit,
  parseDevice,
  saveDevice,
} from './devices';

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

const device = (name: string) => ({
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

describe('loadDevices', () => {
  it('reads every device file in the lowercased email folder, sorted by name', async () => {
    firebase.listAll.mockResolvedValue({
      items: [item('b10.json'), item('b2.json')],
    });
    firebase.getBytes.mockImplementation(async (file: StorageReference) =>
      bytes(device(file.name === 'b2.json' ? 'Device 2' : 'Device 10'))
    );

    const devices = await loadDevices(storage, 'Ana@Example.com');

    expect(firebase.ref).toHaveBeenCalledWith(storage, 'users/ana@example.com');
    expect(devices.map((b) => [b.id, b.name])).toEqual([
      ['b2.json', 'Device 2'],
      ['b10.json', 'Device 10'],
    ]);
    expect(devices[0].fields).toEqual(device('x').fields);
  });

  it('skips files that are not valid device JSON', async () => {
    firebase.listAll.mockResolvedValue({
      items: [item('good.json'), item('bad.json'), item('notes.txt')],
    });
    firebase.getBytes.mockImplementation(async (file: StorageReference) =>
      file.name === 'good.json'
        ? bytes(device('Good'))
        : new TextEncoder().encode('{ not json').buffer
    );

    const devices = await loadDevices(storage, 'ana@example.com');

    expect(devices.map((b) => b.name)).toEqual(['Good']);
    expect(firebase.getBytes).toHaveBeenCalledTimes(2); // not notes.txt
  });

  it('has no devices when the folder does not exist yet', async () => {
    firebase.listAll.mockResolvedValue({ items: [] });

    expect(await loadDevices(storage, 'ana@example.com')).toEqual([]);
  });

  it('passes on access errors', async () => {
    const denied = Object.assign(new Error(), { code: 'storage/unauthorized' });
    firebase.listAll.mockResolvedValue({ items: [item('b.json')] });
    firebase.getBytes.mockRejectedValue(denied);

    await expect(loadDevices(storage, 'ana@example.com')).rejects.toBe(denied);
  });
});

describe('parseDevice', () => {
  it('needs a name and fields list', () => {
    expect(parseDevice('a.json', { fields: [] })).toBeNull();
    expect(parseDevice('a.json', { name: 'A' })).toBeNull();
    expect(parseDevice('a.json', null)).toBeNull();
    expect(parseDevice('a.json', { name: 'A', fields: [] })).toEqual({
      id: 'a.json',
      name: 'A',
      fields: [],
    });
  });

  it('drops fields without a label or URL, and keeps the unit optional', () => {
    const parsed = parseDevice('a.json', {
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
    const parsed = parseDevice('a.json', {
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

describe('saveDevice', () => {
  it('writes the device, without its id, as JSON in the lowercased folder', async () => {
    await saveDevice(storage, 'Ana@Example.com', {
      id: 'b1.json',
      ...device('B1'),
    });

    expect(firebase.uploadString).toHaveBeenCalledWith(
      { fullPath: 'users/ana@example.com/b1.json' },
      JSON.stringify(device('B1'), null, 2),
      'raw',
      { contentType: 'application/json' }
    );
  });
});

describe('deleteDevice', () => {
  it('deletes the device file', async () => {
    await deleteDevice(storage, 'Ana@Example.com', 'b1.json');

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
      parseDevice('a.json', {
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
