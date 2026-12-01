import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Auth } from 'firebase/auth';
import type { FirebaseStorage } from 'firebase/storage';
import type { Booth } from '../../storage/booths';
import AdminPage from './AdminPage';

const mocks = vi.hoisted(() => ({
  listUsers: vi.fn(),
  loadBooths: vi.fn(),
  saveBooth: vi.fn(),
  deleteBooth: vi.fn(),
  useAuthState: vi.fn(),
}));

vi.mock('../../storage/booths', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../storage/booths')>()),
  listUsers: mocks.listUsers,
  loadBooths: mocks.loadBooths,
  saveBooth: mocks.saveBooth,
  deleteBooth: mocks.deleteBooth,
  newBoothId: () => 'device-new.json',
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
const url = 'https://iotguru.cloud/field/pChrcEl7tBGUUJ2w6joR8Q/temperature';

const booth = (): Booth => ({
  id: 'b1.json',
  name: 'Spray Booth 1',
  fields: [{ label: 'Temperature', url, unit: '°C' }],
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <AdminPage auth={auth} storage={storage} />
    </MemoryRouter>
  );

const tabs = (label: string) =>
  within(screen.getByRole('navigation', { name: label }))
    .getAllByRole('button')
    .map((tab) => tab.textContent);

const input = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement;

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mocks.useAuthState.mockReturnValue([
    { uid: 'v', email: 'vishnu@thermoflo.co.nz', displayName: 'Vishnu Hu' },
    false,
  ]);
  mocks.listUsers.mockResolvedValue(['ana@example.com', 'bob@example.com']);
  mocks.loadBooths.mockImplementation(async (_s, email: string) =>
    email === 'ana@example.com' ? [booth()] : []
  );
  mocks.saveBooth.mockResolvedValue(undefined);
  mocks.deleteBooth.mockResolvedValue(undefined);
});

it('shows users, the first user’s devices and the field settings', async () => {
  renderPage();

  expect(await screen.findByDisplayValue('Spray Booth 1')).toBeTruthy();
  expect(screen.getByText(/Welcome/).textContent).toBe(
    'Welcome, AdministratorVishnu Hu'
  );
  expect(tabs('Users')).toEqual([
    'ana@example.com',
    'bob@example.com',
    'ADD USER',
  ]);
  expect(tabs('Devices')).toEqual(['Spray Booth 1', 'ADD DEVICE']);
  expect(tabs('Fields')).toEqual(['Temperature', 'ADD FIELD']);
  const editor = within(
    screen.getByRole('region', { name: 'Device and field settings' })
  );
  expect(input('Device Name:').value).toBe('Spray Booth 1');
  expect(editor.getByRole('button', { name: 'Delete device' })).toBeTruthy();
  expect(input('Field URI:').value).toBe(url);
  expect(input('Field Units:').value).toBe('°C');
  // Chart settings are set by customers in the client page's URL.
  expect(screen.queryByLabelText(/Ymax|Line Width|Line Color/)).toBeNull();
});

it('saves an edited field on leaving the box, with no Save button', async () => {
  renderPage();

  const unit = await screen.findByLabelText('Field Units:');
  expect(screen.queryByRole('button', { name: 'Save field' })).toBeNull();
  fireEvent.change(unit, { target: { value: '°F' } });
  fireEvent.blur(unit);

  expect(await screen.findByText('Field saved.')).toBeTruthy();
  expect(mocks.saveBooth).toHaveBeenCalledWith(storage, 'ana@example.com', {
    ...booth(),
    fields: [{ ...booth().fields[0], unit: '°F' }],
  });
});

it('shows what is wrong instead of saving a bad field', async () => {
  renderPage();

  const uri = await screen.findByLabelText('Field URI:');
  fireEvent.change(uri, { target: { value: 'not a link' } });
  fireEvent.blur(uri);

  expect(screen.getByRole('alert').textContent).toMatch(/Field URI/);
  expect(mocks.saveBooth).not.toHaveBeenCalled();
  // What was typed stays, so it can be fixed.
  expect(input('Field URI:').value).toBe('notalink');
});

it('does not save when a box is left unchanged', async () => {
  renderPage();

  fireEvent.blur(await screen.findByLabelText('Field Name:'));

  expect(mocks.saveBooth).not.toHaveBeenCalled();
});

it('saves with Enter and undoes with Escape', async () => {
  renderPage();

  const name = await screen.findByLabelText('Field Name:');
  fireEvent.change(name, { target: { value: 'Oops' } });
  fireEvent.keyDown(name, { key: 'Escape' });
  await waitFor(() => expect(input('Field Name:').value).toBe('Temperature'));
  fireEvent.blur(name);
  expect(mocks.saveBooth).not.toHaveBeenCalled();

  fireEvent.change(name, { target: { value: 'Cabin Temp' } });
  fireEvent.keyDown(name, { key: 'Enter' });
  fireEvent.blur(name);
  await waitFor(() =>
    expect(tabs('Fields')).toEqual(['Cabin Temp', 'ADD FIELD'])
  );
});

it('keeps an edit to one box when another box finishes saving', async () => {
  let finish: () => void = () => undefined;
  mocks.saveBooth.mockImplementationOnce(
    () => new Promise<void>((resolve) => (finish = resolve))
  );
  renderPage();

  const unit = await screen.findByLabelText('Field Units:');
  fireEvent.change(unit, { target: { value: '°F' } });
  fireEvent.blur(unit);
  fireEvent.change(input('Field Name:'), { target: { value: 'Cabin' } });
  await waitFor(() => expect(mocks.saveBooth).toHaveBeenCalled());
  finish();

  expect(await screen.findByText('Field saved.')).toBeTruthy();
  expect(input('Field Name:').value).toBe('Cabin');
});

it('adds a field from the pop-up and opens it', async () => {
  renderPage();

  fireEvent.click(await screen.findByRole('button', { name: 'ADD FIELD' }));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.change(dialog.getByLabelText('Field URI'), {
    target: { value: 'https://iotguru.cloud/field/pChrcEl7tBGUUJ2w6joR8Q/gas' },
  });
  fireEvent.change(dialog.getByLabelText('Field name'), {
    target: { value: ' Gas ' },
  });
  fireEvent.change(dialog.getByLabelText('Field units'), {
    target: { value: 'ppm' },
  });
  fireEvent.click(dialog.getByRole('button', { name: 'Add field' }));

  await waitFor(() =>
    expect(tabs('Fields')).toEqual(['Temperature', 'Gas', 'ADD FIELD'])
  );
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(input('Field Name:').value).toBe('Gas');
  expect(input('Field Units:').value).toBe('ppm');
  expect(mocks.saveBooth).toHaveBeenCalledWith(storage, 'ana@example.com', {
    ...booth(),
    fields: [
      ...booth().fields,
      {
        label: 'Gas',
        url: 'https://iotguru.cloud/field/pChrcEl7tBGUUJ2w6joR8Q/gas',
        unit: 'ppm',
      },
    ],
  });
});

it('explains a bad field in the pop-up instead of adding it', async () => {
  renderPage();

  fireEvent.click(await screen.findByRole('button', { name: 'ADD FIELD' }));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.change(dialog.getByLabelText('Field name'), {
    target: { value: 'Gas' },
  });
  fireEvent.click(dialog.getByRole('button', { name: 'Add field' }));

  expect(dialog.getByRole('alert').textContent).toMatch(/Field URI/);
  expect(mocks.saveBooth).not.toHaveBeenCalled();

  fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(tabs('Fields')).toEqual(['Temperature', 'ADD FIELD']);
});

it('does not add a field when leaving a box for ADD FIELD', async () => {
  renderPage();

  fireEvent.blur(await screen.findByLabelText('Field Name:'));
  fireEvent.click(screen.getByRole('button', { name: 'ADD FIELD' }));
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' })
  );

  expect(tabs('Fields')).toEqual(['Temperature', 'ADD FIELD']);
  expect(mocks.saveBooth).not.toHaveBeenCalled();
});

it('deletes a field after confirming', async () => {
  renderPage();

  fireEvent.click(await screen.findByRole('button', { name: 'Delete field' }));
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' })
  );

  await waitFor(() => expect(tabs('Fields')).toEqual(['ADD FIELD']));
  expect(mocks.saveBooth).toHaveBeenCalledWith(storage, 'ana@example.com', {
    ...booth(),
    fields: [],
  });
});

it('adds a device named in the pop-up', async () => {
  renderPage();

  fireEvent.click(await screen.findByRole('button', { name: 'ADD DEVICE' }));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.change(dialog.getByLabelText('Device name'), {
    target: { value: ' Spray Booth 2 ' },
  });
  fireEvent.click(dialog.getByRole('button', { name: 'Add device' }));

  expect(await screen.findByDisplayValue('Spray Booth 2')).toBeTruthy();
  expect(mocks.saveBooth).toHaveBeenCalledWith(storage, 'ana@example.com', {
    id: 'device-new.json',
    name: 'Spray Booth 2',
    fields: [],
  });
  expect(tabs('Devices')).toEqual([
    'Spray Booth 1',
    'Spray Booth 2',
    'ADD DEVICE',
  ]);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('asks for a name before adding a device', async () => {
  renderPage();

  fireEvent.click(await screen.findByRole('button', { name: 'ADD DEVICE' }));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.click(dialog.getByRole('button', { name: 'Add device' }));
  expect(dialog.getByRole('alert').textContent).toBe(
    'Enter a name for the device.'
  );
  expect(mocks.saveBooth).not.toHaveBeenCalled();
});

it('deletes a device after confirming, keeping the user listed', async () => {
  renderPage();

  fireEvent.click(await screen.findByRole('button', { name: 'Delete device' }));
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' })
  );

  expect(await screen.findByText(/No devices yet/)).toBeTruthy();
  expect(mocks.deleteBooth).toHaveBeenCalledWith(
    storage,
    'ana@example.com',
    'b1.json'
  );
  expect(tabs('Users')).toEqual([
    'ana@example.com',
    'bob@example.com',
    'ADD USER',
  ]);
});

it('adds a user, lowercased, and opens them', async () => {
  renderPage();

  fireEvent.click(await screen.findByRole('button', { name: 'ADD USER' }));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.change(dialog.getByLabelText('Email address'), {
    target: { value: 'Cara@Example.com' },
  });
  fireEvent.click(dialog.getByRole('button', { name: 'Add user' }));

  expect(await screen.findByText(/No devices yet/)).toBeTruthy();
  expect(tabs('Users')).toEqual([
    'ana@example.com',
    'bob@example.com',
    'cara@example.com',
    'ADD USER',
  ]);
  expect(mocks.loadBooths).toHaveBeenLastCalledWith(
    storage,
    'cara@example.com'
  );
});

it('does not load anything for accounts that are not staff', () => {
  mocks.useAuthState.mockReturnValue([
    { uid: 'a', email: 'ana@example.com', displayName: 'Ana' },
    false,
  ]);
  renderPage();

  expect(mocks.listUsers).not.toHaveBeenCalled();
});

it('saves a corrected device name when leaving the box', async () => {
  renderPage();

  const name = await screen.findByLabelText('Device Name:');
  fireEvent.change(name, { target: { value: ' Spray Booth One ' } });
  fireEvent.blur(name);
  expect(await screen.findByText('Device saved.')).toBeTruthy();
  expect(mocks.saveBooth).toHaveBeenLastCalledWith(storage, 'ana@example.com', {
    ...booth(),
    name: 'Spray Booth One',
  });
  expect(tabs('Devices')).toEqual(['Spray Booth One', 'ADD DEVICE']);
});

it('does not save an empty device name, and puts the old one back', async () => {
  renderPage();

  const name = await screen.findByLabelText('Device Name:');
  fireEvent.change(name, { target: { value: '  ' } });
  fireEvent.blur(name);

  expect(screen.getByRole('alert').textContent).toBe(
    'The device name can’t be empty.'
  );
  expect(input('Device Name:').value).toBe('Spray Booth 1');
  expect(mocks.saveBooth).not.toHaveBeenCalled();
});

it('does not save when nothing changed', async () => {
  renderPage();

  fireEvent.blur(await screen.findByLabelText('Device Name:'));

  expect(mocks.saveBooth).not.toHaveBeenCalled();
});
