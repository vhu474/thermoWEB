import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { Auth } from 'firebase/auth';
import type { FirebaseStorage } from 'firebase/storage';
import type { Booth } from '../../storage/booths';
import BoothsPage from './BoothsPage';
import {
  displayName,
  sharpPhotoURL,
} from '../../components/PageTile/PageHeader';

const mocks = vi.hoisted(() => ({
  loadBooths: vi.fn(),
  useAuthState: vi.fn(),
  signOut: vi.fn(),
  loadReadings: vi.fn(),
}));

vi.mock('../../iotguru/measurements', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../iotguru/measurements')>()),
  loadReadings: mocks.loadReadings,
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
    fields: [field('Temperature'), field('Gas')],
  },
  { id: 'b2.json', name: 'Spray Booth 2', fields: [field('Fan')] },
];

/** Shows the page's current URL query, for checking what's saved in it. */
const Search = () => (
  <output data-testid="search">{useLocation().search}</output>
);
const search = () =>
  new URLSearchParams(screen.getByTestId('search').textContent ?? '');

const renderPage = (query = '') =>
  render(
    <MemoryRouter initialEntries={[`/booths${query}`]}>
      <BoothsPage auth={auth} storage={storage} />
      <Search />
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
  mocks.loadReadings.mockResolvedValue([]);
});

it('shows the client and their booths, with the first booth and field open', async () => {
  mocks.loadBooths.mockResolvedValue(booths);
  renderPage();

  expect(
    await screen.findByRole('button', { name: 'Spray Booth 2' })
  ).toBeTruthy();
  expect(mocks.loadBooths).toHaveBeenCalledWith(storage, 'Ana@Example.com');
  expect(screen.getByText(/Welcome/).textContent).toBe(
    'Welcome, ClientAna Smith'
  );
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

it('opens the booth and field named in the URL, and keeps clicks in it', async () => {
  mocks.loadBooths.mockResolvedValue(booths);
  renderPage('?booth=b1.json&field=Gas');

  expect(
    await screen.findByRole('heading', { name: 'Gas of Spray Booth 1' })
  ).toBeTruthy();
  expect(pressed('Fields')).toEqual(['Gas']);

  fireEvent.click(screen.getByRole('button', { name: 'Spray Booth 2' }));
  expect(search().get('booth')).toBe('b2.json');
  expect(search().has('field')).toBe(false);
  expect(
    screen.getByRole('heading', { name: 'Fan of Spray Booth 2' })
  ).toBeTruthy();
});

it('fetches the open field’s readings', async () => {
  mocks.loadBooths.mockResolvedValue(booths);
  renderPage();

  await screen.findByRole('heading', { name: 'Temperature of Spray Booth 1' });
  expect(mocks.loadReadings).toHaveBeenCalledWith(
    'https://x/Temperature',
    expect.objectContaining({ start: expect.any(Number) }),
    expect.any(AbortSignal)
  );
});

it('reads the plot settings from the URL and saves changes to it', async () => {
  mocks.loadBooths.mockResolvedValue(booths);
  renderPage('?temperature.ymax=120&temperature.width=3');

  const width = (await screen.findByLabelText(
    'Line Width:'
  )) as HTMLInputElement;
  expect(width.value).toBe('3 Pixels');
  expect(
    (screen.getByLabelText('Y Scale Max:') as HTMLInputElement).value
  ).toBe('120');

  const color = screen.getByLabelText('Line Color:');
  fireEvent.change(color, { target: { value: '#112233' } });
  fireEvent.blur(color);
  expect(search().get('temperature.color')).toBe('112233');
  expect(search().get('temperature.ymax')).toBe('120');

  // A wrong value is explained, not saved.
  const ymin = screen.getByLabelText('Y Scale Min:');
  fireEvent.change(ymin, { target: { value: '500' } });
  fireEvent.blur(ymin);
  expect(screen.getByRole('alert').textContent).toMatch(/less than/);
  expect(search().has('temperature.ymin')).toBe(false);
});

it('labels staff accounts as admin', async () => {
  mocks.useAuthState.mockReturnValue([
    { uid: 'v', email: 'vishnu@thermoflo.co.nz', displayName: null },
  ]);
  mocks.loadBooths.mockResolvedValue([]);
  renderPage();

  expect((await screen.findByText(/Welcome/)).textContent).toBe(
    'Welcome, Administratorvishnu'
  );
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

  expect(
    await screen.findByRole('button', { name: 'Spray Booth 1' })
  ).toBeTruthy();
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

describe('displayName', () => {
  it.each([
    [{ displayName: 'Jane Smith', email: 'j@x.com' }, 'Jane Smith'],
    [
      { displayName: ' jane van der Berg ', email: 'j@x.com' },
      'jane van der Berg',
    ],
    [{ displayName: null, email: 'jane.smith@x.com' }, 'jane.smith'],
    [{ displayName: '  ', email: 'jane@x.com' }, 'jane'],
  ])('%o → %s', (user, name) => {
    expect(displayName(user)).toBe(name);
  });
});

it('asks Google for a 192px photo', () => {
  expect(sharpPhotoURL('https://lh3.googleusercontent.com/a/abc=s96-c')).toBe(
    'https://lh3.googleusercontent.com/a/abc=s192-c'
  );
});
