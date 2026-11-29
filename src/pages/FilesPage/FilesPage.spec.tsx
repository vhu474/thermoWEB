import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Auth } from 'firebase/auth';
import type { FirebaseStorage } from 'firebase/storage';
import type { FolderListing } from '../../storage/files';
import FilesPage from './FilesPage';

const mocks = vi.hoisted(() => ({
  listFolder: vi.fn(),
  useAuthState: vi.fn(),
}));

vi.mock('../../storage/files', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../storage/files')>()),
  listFolder: mocks.listFolder,
}));

vi.mock('react-firebase-hooks/auth', () => ({
  useAuthState: mocks.useAuthState,
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: () => () => undefined,
  signOut: vi.fn(),
}));

const auth = {} as Auth;
const storage = {} as FirebaseStorage;

const listing = (overrides: Partial<FolderListing> = {}): FolderListing => ({
  folders: [],
  files: [],
  ...overrides,
});

const testFile = {
  name: 'test.json',
  size: 1536,
  updated: new Date('2026-11-30T01:00:00Z'),
  url: 'https://files.example/test.json',
};

const renderFilesPage = () =>
  render(
    <MemoryRouter>
      <FilesPage auth={auth} storage={storage} />
    </MemoryRouter>
  );

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mocks.useAuthState.mockReturnValue([
    { uid: 'ana', email: 'ana@thermoflo.co.nz', displayName: 'Ana' },
  ]);
});

it('lists the files in Storage with a download link', async () => {
  mocks.listFolder.mockResolvedValue(listing({ files: [testFile] }));
  renderFilesPage();

  expect(await screen.findByText('test.json')).toBeTruthy();
  expect(screen.getByText('1.5 KB')).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: 'Download test.json' })
      .getAttribute('href')
  ).toBe('https://files.example/test.json');
  expect(mocks.listFolder).toHaveBeenCalledWith(storage, '');
});

it('explains when the account is not allowed to see the files', async () => {
  mocks.listFolder.mockRejectedValue({ code: 'storage/unauthorized' });
  renderFilesPage();

  expect(
    await screen.findByText(/Only @thermoflo\.co\.nz accounts can view them\./)
  ).toBeTruthy();
  expect(screen.queryByText('test.json')).toBeNull();
});

it('says so when there are no files', async () => {
  mocks.listFolder.mockResolvedValue(listing());
  renderFilesPage();

  expect(await screen.findByText('There are no files yet.')).toBeTruthy();
});

it('offers a retry when loading fails', async () => {
  mocks.listFolder
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(listing({ files: [testFile] }));
  renderFilesPage();

  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

  expect(await screen.findByText('test.json')).toBeTruthy();
  expect(mocks.listFolder).toHaveBeenCalledTimes(2);
});

it('opens a folder and goes back up', async () => {
  mocks.listFolder.mockImplementation(async (_storage, path: string) =>
    path === 'reports'
      ? listing({ files: [{ ...testFile, name: 'nov.json' }] })
      : listing({ folders: [{ name: 'reports', path: 'reports' }] })
  );
  renderFilesPage();

  fireEvent.click(await screen.findByRole('button', { name: /reports/ }));
  expect(await screen.findByText('nov.json')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /up to top level/ }));
  expect(await screen.findByRole('button', { name: /reports/ })).toBeTruthy();
});

it('waits for the sign-in to load before listing', () => {
  mocks.useAuthState.mockReturnValue([null]);
  renderFilesPage();

  expect(mocks.listFolder).not.toHaveBeenCalled();
});
