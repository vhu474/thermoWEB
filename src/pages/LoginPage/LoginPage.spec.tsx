import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Auth, User } from 'firebase/auth';
import LoginPage from './LoginPage';

const firebase = vi.hoisted(() => ({
  onAuthStateChanged: vi.fn(),
  isSignInWithEmailLink: vi.fn(),
  sendSignInLinkToEmail: vi.fn(),
  signInWithPopup: vi.fn(),
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: firebase.onAuthStateChanged,
  isSignInWithEmailLink: firebase.isSignInWithEmailLink,
  sendSignInLinkToEmail: firebase.sendSignInLinkToEmail,
  signInWithPopup: firebase.signInWithPopup,
  signInWithEmailLink: vi.fn(),
  linkWithCredential: vi.fn(),
  GoogleAuthProvider: Object.assign(vi.fn(), { credentialFromError: vi.fn() }),
}));

const auth = {} as Auth;

// The listener LoginPage registers with Firebase, so tests can sign a user in.
let authListener: (user: User | null) => void;

const renderLoginPage = () =>
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<LoginPage auth={auth} />} />
        <Route path="/devices" element={<p>Devices page</p>} />
      </Routes>
    </MemoryRouter>
  );

const typeEmail = (email: string) =>
  fireEvent.change(screen.getByPlaceholderText('Email Address'), {
    target: { value: email },
  });

const clickSignIn = () =>
  fireEvent.click(screen.getByRole('button', { name: 'SIGN IN' }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  firebase.onAuthStateChanged.mockImplementation((_auth, listener) => {
    authListener = listener;
    return () => undefined;
  });
  firebase.isSignInWithEmailLink.mockReturnValue(false);
});

it('asks for an email address before sending a link', () => {
  renderLoginPage();

  clickSignIn();

  expect(screen.getByRole('alert').textContent).toContain(
    'Enter your email address.'
  );
  expect(firebase.sendSignInLinkToEmail).not.toHaveBeenCalled();
});

it('sends a sign-in link and tells the user to check their email', async () => {
  firebase.sendSignInLinkToEmail.mockResolvedValue(undefined);
  renderLoginPage();

  typeEmail('  ana@example.com ');
  clickSignIn();

  expect(await screen.findByText('CHECK YOUR EMAIL')).toBeTruthy();
  expect(screen.getByRole('dialog').textContent).toContain('ana@example.com');
  expect(firebase.sendSignInLinkToEmail).toHaveBeenCalledWith(
    auth,
    'ana@example.com',
    expect.anything()
  );
});

it('shows a readable message when the link cannot be sent', async () => {
  firebase.sendSignInLinkToEmail.mockRejectedValue(
    Object.assign(new Error(), { code: 'auth/too-many-requests' })
  );
  renderLoginPage();

  typeEmail('ana@example.com');
  clickSignIn();

  expect((await screen.findByRole('alert')).textContent).toContain(
    'Too many attempts. Wait a few minutes and try again.'
  );
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('goes to the files page once signed in', async () => {
  renderLoginPage();

  await act(async () => authListener({ email: 'ana@example.com' } as User));

  expect(screen.getByText('Devices page')).toBeTruthy();
});

it('stays put when the emailed link signs in from another tab', async () => {
  firebase.sendSignInLinkToEmail.mockResolvedValue(undefined);
  renderLoginPage();
  typeEmail('ana@example.com');
  clickSignIn();
  await screen.findByText('CHECK YOUR EMAIL');

  await act(async () => authListener({ email: 'ana@example.com' } as User));

  expect(screen.getByText('YOU’RE SIGNED IN')).toBeTruthy();
  expect(screen.queryByText('Devices page')).toBeNull();
});
