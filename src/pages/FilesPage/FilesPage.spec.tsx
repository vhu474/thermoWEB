import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Auth } from 'firebase/auth';
import type { FirebaseStorage } from 'firebase/storage';
import type { Booth } from '../../storage/booths';
import FilesPage from './FilesPage';
import { firstName, sharpPhotoURL } from '../../components/PageTile/PageHeader';

const mocks = vi.hoisted(() => ({
  loadBooths: vi.fn(),
  useAuthState: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('../../storage/booths', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../storage/booths')>()),
  loadBooths: mocks.loadBooths,
}));

vi.mock('react-firebase-hooks/auth', () => ({
  useAuthState: mocks.useAuthState,
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: () => () => undefined,
  signOut: mocks.signOut,
}));

const auth = {} as Auth;
const storage = {} as FirebaseStorage;

const field = (label: string) => ({ label, url: `https://x/${label}` });
const booths: Booth[] = [
  {
    id: 'b1.json',
    name: 'Spray Booth 1',
    key: 'k1',
    fields: [field('Temperature'), field('Gas')],
  },
  { id: 'b2.json', name: 'Spray Booth 2', key: 'k2', fields: [field('Fan')] },
];

const renderPage = () =>
  render(
    <MemoryRouter>
      <FilesPage auth={auth} storage={storage} />
    </MemoryRouter>
  );

const tabs = (label: string) =>
  within(screen.getByRole('navigation', { name: label })).getAllByRole(
    'button'
  );

const pressed = (label: string) =>
  tabs(label)
    .filter((tab) => tab.getAttribute('aria-pressed') === 'true')
    .map((tab) => tab.textContent);

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mocks.useAuthState.mockReturnValue([
    { uid: 'ana', email: 'Ana@Example.com', displayName: 'Ana Smith' },
  ]);
});

it('shows the client and their booths, with the first booth and field open', async () => {
  mocks.loadBooths.mockResolvedValue(booths);
  renderPage();

  expect(await screen.findByRole('button', { name: 'Spray Booth 2' })).toBeTruthy();
  expect(mocks.loadBooths).toHaveBeenCalledWith(storage, 'Ana@Example.com');
  expect(screen.getByText(/Client/).textContent).toBe('ClientAna');
  expect(pressed('Spray booths')).toEqual(['Spray Booth 1']);
  expect(tabs('Fields').map((tab) => tab.textContent)).toEqual([
    'Temperature',
    'Gas',
  ]);
  expect(pressed('Fields')).toEqual(['Temperature']);
});

it('switches field, and switching booth opens its first field', async () => {
  mocks.loadBooths.mockResolvedValue(booths);
  renderPage();

  fireEvent.click(await screen.findByRole('button', { name: 'Gas' }));
  expect(pressed('Fields')).toEqual(['Gas']);

  fireEvent.click(screen.getByRole('button', { name: 'Spray Booth 2' }));
  expect(pressed('Spray booths')).toEqual(['Spray Booth 2']);
  expect(tabs('Fields').map((tab) => tab.textContent)).toEqual(['Fan']);
  expect(pressed('Fields')).toEqual(['Fan']);
});

it('labels staff accounts as admin', async () => {
  mocks.useAuthState.mockReturnValue([
    { uid: 'v', email: 'vishnu@thermoflo.co.nz', displayName: null },
  ]);
  mocks.loadBooths.mockResolvedValue([]);
  renderPage();

  expect((await screen.findByText(/Admin/)).textContent).toBe('Adminvishnu');
});

it('says so when no booths are assigned', async () => {
  mocks.loadBooths.mockResolvedValue([]);
  renderPage();

  expect(await screen.findByText('No spray booths assigned yet.')).toBeTruthy();
});

it('offers a retry when loading fails', async () => {
  mocks.loadBooths
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(booths);
  renderPage();

  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

  expect(await screen.findByRole('button', { name: 'Spray Booth 1' })).toBeTruthy();
  expect(mocks.loadBooths).toHaveBeenCalledTimes(2);
});

it('signs out', async () => {
  mocks.loadBooths.mockResolvedValue([]);
  renderPage();

  fireEvent.click(screen.getByRole('button', { name: 'SIGN OUT' }));

  expect(mocks.signOut).toHaveBeenCalledWith(auth);
});

it('waits for the sign-in to load before loading booths', () => {
  mocks.useAuthState.mockReturnValue([null]);
  renderPage();

  expect(mocks.loadBooths).not.toHaveBeenCalled();
});

describe('firstName', () => {
  it.each([
    [{ displayName: 'Jane Smith', email: 'j@x.com' }, 'Jane'],
    [{ displayName: null, email: 'jane.smith@x.com' }, 'jane.smith'],
    [{ displayName: '  ', email: 'jane@x.com' }, 'jane'],
  ])('%o → %s', (user, name) => {
    expect(firstName(user)).toBe(name);
  });
});

it('asks Google for a 192px photo', () => {
  expect(sharpPhotoURL('https://lh3.googleusercontent.com/a/abc=s96-c')).toBe(
    'https://lh3.googleusercontent.com/a/abc=s192-c'
  );
});
