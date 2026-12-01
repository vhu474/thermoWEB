import type { Auth } from 'firebase/auth';

const firebase = vi.hoisted(() => ({
  sendSignInLinkToEmail: vi.fn(),
  isSignInWithEmailLink: vi.fn(),
  signInWithEmailLink: vi.fn(),
  signInWithPopup: vi.fn(),
  linkWithCredential: vi.fn(),
  credentialFromError: vi.fn(),
}));

vi.mock('firebase/auth', () => ({
  sendSignInLinkToEmail: firebase.sendSignInLinkToEmail,
  isSignInWithEmailLink: firebase.isSignInWithEmailLink,
  signInWithEmailLink: firebase.signInWithEmailLink,
  signInWithPopup: firebase.signInWithPopup,
  linkWithCredential: firebase.linkWithCredential,
  GoogleAuthProvider: Object.assign(vi.fn(), {
    credentialFromError: firebase.credentialFromError,
  }),
}));

const auth = {} as Auth;
const authError = (code: string, extra: object = {}) =>
  Object.assign(new Error(code), { code, ...extra });

// signIn.ts remembers a sign-in link attempt for the life of the page, so
// each test loads a fresh copy of the module.
let signIn: typeof import('./signIn');

beforeEach(async () => {
  vi.resetAllMocks();
  vi.resetModules();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  signIn = await import('./signIn');
});

describe('sendSignInLink', () => {
  it('emails a link back to this site and remembers the address', async () => {
    firebase.sendSignInLinkToEmail.mockResolvedValue(undefined);

    await signIn.sendSignInLink(auth, 'ana@example.com');

    expect(firebase.sendSignInLinkToEmail).toHaveBeenCalledWith(
      auth,
      'ana@example.com',
      { url: `${window.location.origin}/`, handleCodeInApp: true }
    );
    expect(signIn.getSavedEmail()).toBe('ana@example.com');
  });

  it('does not remember the address if sending fails', async () => {
    firebase.sendSignInLinkToEmail.mockRejectedValue(
      authError('auth/invalid-email')
    );

    await expect(signIn.sendSignInLink(auth, 'nope')).rejects.toThrow();
    expect(signIn.getSavedEmail()).toBeNull();
  });
});

describe('completeSignInLink', () => {
  it('signs in, forgets the saved address and removes the code from the URL', async () => {
    window.history.replaceState(null, '', '/?apiKey=x&oobCode=abc&mode=signIn');
    localStorage.setItem('thermoflo.emailForSignIn', 'ana@example.com');
    firebase.signInWithEmailLink.mockResolvedValue({});

    await signIn.completeSignInLink(auth, 'ana@example.com');

    expect(firebase.signInWithEmailLink).toHaveBeenCalledWith(
      auth,
      'ana@example.com',
      expect.stringContaining('oobCode=abc')
    );
    expect(signIn.getSavedEmail()).toBeNull();
    expect(window.location.search).toBe('');
  });

  it('uses the one-time link only once when called twice', async () => {
    firebase.signInWithEmailLink.mockResolvedValue({});

    await Promise.all([
      signIn.completeSignInLink(auth, 'ana@example.com'),
      signIn.completeSignInLink(auth, 'ana@example.com'),
    ]);

    expect(firebase.signInWithEmailLink).toHaveBeenCalledTimes(1);
  });

  it('allows a retry after a failure, e.g. a mistyped email', async () => {
    firebase.signInWithEmailLink
      .mockRejectedValueOnce(authError('auth/invalid-email'))
      .mockResolvedValueOnce({});

    await expect(
      signIn.completeSignInLink(auth, 'typo@example.com')
    ).rejects.toThrow();
    await signIn.completeSignInLink(auth, 'ana@example.com');

    expect(firebase.signInWithEmailLink).toHaveBeenCalledTimes(2);
  });
});

describe('signInWithGoogle', () => {
  it('resolves to null when Google sign-in succeeds', async () => {
    firebase.signInWithPopup.mockResolvedValue({});

    await expect(signIn.signInWithGoogle(auth)).resolves.toBeNull();
  });

  it('returns the Google credential to link when the email already has an account', async () => {
    const credential = { providerId: 'google.com' };
    firebase.signInWithPopup.mockRejectedValue(
      authError('auth/account-exists-with-different-credential', {
        customData: { email: 'ana@example.com' },
      })
    );
    firebase.credentialFromError.mockReturnValue(credential);

    await expect(signIn.signInWithGoogle(auth)).resolves.toEqual({
      email: 'ana@example.com',
      credential,
    });
  });

  it('passes other errors on', async () => {
    firebase.signInWithPopup.mockRejectedValue(authError('auth/popup-blocked'));

    await expect(signIn.signInWithGoogle(auth)).rejects.toMatchObject({
      code: 'auth/popup-blocked',
    });
  });
});

describe('isPopupClosed', () => {
  it.each([
    ['auth/popup-closed-by-user', true],
    ['auth/cancelled-popup-request', true],
    ['auth/popup-blocked', false],
  ])('%s → %s', (code, expected) => {
    expect(signIn.isPopupClosed(authError(code))).toBe(expected);
  });
});

describe('describeAuthError', () => {
  it.each([
    ['auth/invalid-email', 'That email address doesn’t look right.'],
    [
      'auth/too-many-requests',
      'Too many attempts. Wait a few minutes and try again.',
    ],
    [
      'auth/quota-exceeded',
      'Email sign-in is unavailable for today. Please sign in with Google.',
    ],
    [
      'auth/expired-action-code',
      'That sign-in link has expired or was already used. Request a new one.',
    ],
  ])('explains %s', (code, message) => {
    expect(signIn.describeAuthError(authError(code))).toBe(message);
  });

  it('falls back to a generic message for unknown errors', () => {
    expect(signIn.describeAuthError(new Error('boom'))).toBe(
      'Something went wrong. Please try again.'
    );
  });
});

describe('reportAuthError', () => {
  it('logs the Firebase code and returns the message to show', () => {
    const warn = vi.mocked(console.warn);
    warn.mockClear();
    expect(signIn.reportAuthError(authError('auth/invalid-email'))).toBe(
      'That email address doesn’t look right.'
    );
    expect(warn).toHaveBeenCalledWith('Sign-in error:', 'auth/invalid-email');
  });

  it('describing an error on its own logs nothing', () => {
    const warn = vi.mocked(console.warn);
    warn.mockClear();
    signIn.describeAuthError(authError('auth/invalid-email'));
    expect(warn).not.toHaveBeenCalled();
  });
});
