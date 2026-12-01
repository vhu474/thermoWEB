import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { Auth } from 'firebase/auth';
import type { FirebaseStorage } from 'firebase/storage';
import type { Device } from '../../storage/devices';
import DevicesPage from './DevicesPage';
import {
  displayName,
  sharpPhotoURL,
} from '../../components/PageTile/PageHeader';

const mocks = vi.hoisted(() => ({
  loadDevices: vi.fn(),
  useAuthState: vi.fn(),
  signOut: vi.fn(),
  loadReadings: vi.fn(),
}));

vi.mock('../../iotguru/measurements', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../iotguru/measurements')>()),
  loadReadings: mocks.loadReadings,
}));

vi.mock('../../storage/devices', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../storage/devices')>()),
  loadDevices: mocks.loadDevices,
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
const devices: Device[] = [
  {
    id: 'b1.json',
    name: 'Device 1',
    fields: [field('Temperature'), field('Gas')],
  },
  { id: 'b2.json', name: 'Device 2', fields: [field('Fan')] },
];

/** Shows the page's current URL query, for checking what's saved in it. */
const Search = () => (
  <output data-testid="search">{useLocation().search}</output>
);
const search = () =>
  new URLSearchParams(screen.getByTestId('search').textContent ?? '');

const renderPage = (query = '') =>
  render(
    <MemoryRouter initialEntries={[`/devices${query}`]}>
      <DevicesPage auth={auth} storage={storage} />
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

it('shows the client and their devices, with the first device and field open', async () => {
  mocks.loadDevices.mockResolvedValue(devices);
  renderPage();

  expect(await screen.findByRole('button', { name: 'Device 2' })).toBeTruthy();
  expect(mocks.loadDevices).toHaveBeenCalledWith(storage, 'Ana@Example.com');
  expect(screen.getByText(/Welcome/).textContent).toBe(
    'Welcome, ClientAna Smith'
  );
  expect(pressed('Devices')).toEqual(['Device 1']);
  expect(tabs('Fields').map((tab) => tab.textContent)).toEqual([
    'Temperature',
    'Gas',
  ]);
  expect(pressed('Fields')).toEqual(['Temperature']);
});

it('switches field, and switching device opens its first field', async () => {
  mocks.loadDevices.mockResolvedValue(devices);
  renderPage();

  fireEvent.click(await screen.findByRole('button', { name: 'Gas' }));
  expect(pressed('Fields')).toEqual(['Gas']);

  fireEvent.click(screen.getByRole('button', { name: 'Device 2' }));
  expect(pressed('Devices')).toEqual(['Device 2']);
  expect(tabs('Fields').map((tab) => tab.textContent)).toEqual(['Fan']);
  expect(pressed('Fields')).toEqual(['Fan']);
});

it('opens the device and field named in the URL, and keeps clicks in it', async () => {
  mocks.loadDevices.mockResolvedValue(devices);
  renderPage('?device=b1.json&field=Gas');

  expect(
    await screen.findByRole('heading', { name: 'Gas of Device 1' })
  ).toBeTruthy();
  expect(pressed('Fields')).toEqual(['Gas']);

  fireEvent.click(screen.getByRole('button', { name: 'Device 2' }));
  expect(search().get('device')).toBe('b2.json');
  expect(search().has('field')).toBe(false);
  expect(screen.getByRole('heading', { name: 'Fan of Device 2' })).toBeTruthy();
});

it('still opens the device in links from before the rename (?booth=)', async () => {
  mocks.loadDevices.mockResolvedValue(devices);
  renderPage('?booth=b2.json');

  expect(
    await screen.findByRole('heading', { name: 'Fan of Device 2' })
  ).toBeTruthy();

  // Choosing a device writes the new name and drops the old one.
  fireEvent.click(screen.getByRole('button', { name: 'Device 1' }));
  expect(search().get('device')).toBe('b1.json');
  expect(search().has('booth')).toBe(false);
});

it('fetches the open field’s readings', async () => {
  mocks.loadDevices.mockResolvedValue(devices);
  renderPage();

  await screen.findByRole('heading', { name: 'Temperature of Device 1' });
  expect(mocks.loadReadings).toHaveBeenCalledWith(
    'https://x/Temperature',
    expect.objectContaining({ start: expect.any(Number) }),
    expect.any(AbortSignal)
  );
});

it('reads the plot settings from the URL and saves changes to it', async () => {
  mocks.loadDevices.mockResolvedValue(devices);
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
  mocks.loadDevices.mockResolvedValue([]);
  renderPage();

  expect((await screen.findByText(/Welcome/)).textContent).toBe(
    'Welcome, Administratorvishnu'
  );
});

it('says so when no devices are assigned', async () => {
  mocks.loadDevices.mockResolvedValue([]);
  renderPage();

  expect(await screen.findByText('No devices assigned yet.')).toBeTruthy();
});

it('offers a retry when loading fails', async () => {
  mocks.loadDevices
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(devices);
  renderPage();

  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

  expect(await screen.findByRole('button', { name: 'Device 1' })).toBeTruthy();
  expect(mocks.loadDevices).toHaveBeenCalledTimes(2);
});

it('signs out', async () => {
  mocks.loadDevices.mockResolvedValue([]);
  renderPage();

  fireEvent.click(screen.getByRole('button', { name: 'SIGN OUT' }));

  expect(mocks.signOut).toHaveBeenCalledWith(auth);
});

it('waits for the sign-in to load before loading devices', () => {
  mocks.useAuthState.mockReturnValue([null]);
  renderPage();

  expect(mocks.loadDevices).not.toHaveBeenCalled();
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
