// Sign-in logic for the login page. There are no passwords anywhere.
//
// - Email: we email a one-time sign-in link. Clicking it signs you in, and
//   creates the account first if that email isn't registered yet. A link is
//   sent every time you sign in this way.
// - Google: signs in with the Google pop-up, creating the account if needed.
//
// Firebase keeps one account per email address (the console's "Link accounts
// that use the same email" setting), so email-link and Google sign-in for the
// same address always land in the same account.

import {
  Auth,
  AuthError,
  GoogleAuthProvider,
  OAuthCredential,
  User,
  isSignInWithEmailLink,
  linkWithCredential,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
} from 'firebase/auth';

const EMAIL_STORAGE_KEY = 'thermoflo.emailForSignIn';

const errorCode = (error: unknown) => (error as AuthError)?.code ?? '';

/** Emails a one-time sign-in link to the address. */
export const sendSignInLink = async (auth: Auth, email: string) => {
  await sendSignInLinkToEmail(auth, email, {
    url: `${window.location.origin}/`,
    handleCodeInApp: true,
  });
  try {
    localStorage.setItem(EMAIL_STORAGE_KEY, email);
  } catch {
    // Storage blocked: the user will be asked to retype their email instead.
  }
};

/** True when this page was opened from a sign-in email. */
export const isSignInLink = (auth: Auth) =>
  isSignInWithEmailLink(auth, window.location.href);

/** The email saved when the link was sent, if it was sent from this browser. */
export const getSavedEmail = () => {
  try {
    return localStorage.getItem(EMAIL_STORAGE_KEY);
  } catch {
    return null;
  }
};

// A sign-in link only works once. React runs effects twice in development,
// so remember the attempt rather than using the link twice.
let linkSignIn: Promise<void> | null = null;

/** Signs in from the link in the address bar, creating the account if needed. */
export const completeSignInLink = (auth: Auth, email: string) => {
  linkSignIn ??= signInWithEmailLink(auth, email, window.location.href)
    .then(() => {
      try {
        localStorage.removeItem(EMAIL_STORAGE_KEY);
      } catch {
        // Nothing to clean up.
      }
      // Drop the one-time code from the address bar.
      window.history.replaceState(null, '', window.location.pathname);
    })
    .catch((error) => {
      linkSignIn = null;
      throw error;
    });
  return linkSignIn;
};

export type PendingGoogleLink = { email: string; credential: OAuthCredential };

/**
 * Signs in with Google. Resolves to a pending link when the email already has
 * an account that Firebase won't merge automatically (an address that isn't
 * Gmail): sign in with the email link, then pass the credential to linkGoogle.
 */
export const signInWithGoogle = async (
  auth: Auth
): Promise<PendingGoogleLink | null> => {
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    return null;
  } catch (error) {
    if (errorCode(error) === 'auth/account-exists-with-different-credential') {
      const credential = GoogleAuthProvider.credentialFromError(
        error as AuthError
      );
      const email = (error as AuthError).customData?.email ?? '';
      if (credential) return { email, credential };
    }
    throw error;
  }
};

export const linkGoogle = (user: User, credential: OAuthCredential) =>
  linkWithCredential(user, credential);

/** True for errors that come from the user closing the Google pop-up. */
export const isPopupClosed = (error: unknown) =>
  ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(
    errorCode(error)
  );

/** Logs the exact Firebase code (for the browser console, F12) and returns
 *  the plain-English message to show. */
export const reportAuthError = (error: unknown) => {
  console.warn('Sign-in error:', errorCode(error) || error);
  return describeAuthError(error);
};

/** Plain-English message for a Firebase auth error. */
export const describeAuthError = (error: unknown) => {
  switch (errorCode(error)) {
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'That email address doesn’t look right.';
    // Firebase's short-term anti-spam block, for too many requests from this
    // browser or to this address. It lifts by itself.
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes and try again.';
    // The project's daily email limit (5 a day on the free Spark plan).
    case 'auth/quota-exceeded':
      return 'Email sign-in is unavailable for today. Please sign in with Google.';
    case 'auth/network-request-failed':
      return 'Couldn’t reach the server. Check your connection.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google window. Allow pop-ups and try again.';
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'That sign-in link has expired or was already used. Request a new one.';
    case 'auth/unauthorized-continue-uri':
    case 'auth/unauthorized-domain':
      return 'This website isn’t on Firebase’s list of authorised domains yet.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method isn’t turned on in Firebase yet.';
    default:
      return 'Something went wrong. Please try again.';
  }
};
