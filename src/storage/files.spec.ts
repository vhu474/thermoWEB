import type { FirebaseStorage, StorageReference } from 'firebase/storage';
import { formatSize, isAccessDenied, listFolder, parentFolder } from './files';

const firebase = vi.hoisted(() => ({
  ref: vi.fn(),
  listAll: vi.fn(),
  getMetadata: vi.fn(),
  getDownloadURL: vi.fn(),
}));

vi.mock('firebase/storage', () => firebase);

const storage = {} as FirebaseStorage;
const item = (name: string, fullPath = name) =>
  ({ name, fullPath } as StorageReference);

beforeEach(() => {
  vi.resetAllMocks();
  firebase.ref.mockImplementation((_storage, path?: string) => ({
    fullPath: path ?? '',
  }));
});

describe('listFolder', () => {
  it('lists folders and files, sorted by name, with size, date and link', async () => {
    firebase.listAll.mockResolvedValue({
      prefixes: [item('reports', 'reports'), item('archive', 'archive')],
      items: [item('test10.json'), item('test2.json')],
    });
    firebase.getMetadata.mockImplementation(async (file: StorageReference) => ({
      size: file.name === 'test2.json' ? 120 : 4096,
      updated: '2026-11-30T01:00:00.000Z',
    }));
    firebase.getDownloadURL.mockImplementation(
      async (file: StorageReference) => `https://files.example/${file.name}`
    );

    const listing = await listFolder(storage, '');

    expect(firebase.ref).toHaveBeenCalledWith(storage);
    expect(listing.folders).toEqual([
      { name: 'archive', path: 'archive' },
      { name: 'reports', path: 'reports' },
    ]);
    expect(listing.files).toEqual([
      {
        name: 'test2.json',
        size: 120,
        updated: new Date('2026-11-30T01:00:00.000Z'),
        url: 'https://files.example/test2.json',
      },
      {
        name: 'test10.json',
        size: 4096,
        updated: new Date('2026-11-30T01:00:00.000Z'),
        url: 'https://files.example/test10.json',
      },
    ]);
  });

  it('opens a subfolder by its path', async () => {
    firebase.listAll.mockResolvedValue({ prefixes: [], items: [] });

    await listFolder(storage, 'reports/2026');

    expect(firebase.ref).toHaveBeenCalledWith(storage, 'reports/2026');
  });

  it('passes on the error when the rules refuse access', async () => {
    const denied = Object.assign(new Error(), { code: 'storage/unauthorized' });
    firebase.listAll.mockRejectedValue(denied);

    await expect(listFolder(storage, '')).rejects.toBe(denied);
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

describe('formatSize', () => {
  it.each([
    [0, '0 B'],
    [1023, '1023 B'],
    [1536, '1.5 KB'],
    [5 * 1024 * 1024, '5 MB'],
    [3 * 1024 ** 4, '3072 GB'],
  ])('%i bytes → %s', (bytes, text) => {
    expect(formatSize(bytes)).toBe(text);
  });
});

describe('parentFolder', () => {
  it.each([
    ['reports/2026/nov', 'reports/2026'],
    ['reports', ''],
  ])('%s → "%s"', (path, parent) => {
    expect(parentFolder(path)).toBe(parent);
  });
});
