import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Auth, onAuthStateChanged } from 'firebase/auth';
import '../../styles/body.css';
import './LoginPage.css';
import {
  PendingGoogleLink,
  completeSignInLink,
  describeAuthError,
  getSavedEmail,
  isPopupClosed,
  isSignInLink,
  linkGoogle,
  sendSignInLink,
  signInWithGoogle,
} from '../../auth/signIn';
import logo from '../../assets/login/logo.svg';
import mailIcon from '../../assets/login/mail.svg';
import googleIcon from '../../assets/login/google.svg';
import chartGridV from '../../assets/login/chart-grid-v.svg';
import chartGridH from '../../assets/login/chart-grid-h.svg';
import chartLines from '../../assets/login/chart-lines.svg';
import conditionLine from '../../assets/login/condition-line.svg';

const stats = [
  { label: 'Spray Trigger Time', value: '55:32', unit: 'HH:MM:SS' },
  { label: 'Fan Runtime', value: '523:30:00', unit: 'HH:MM:SS' },
  {
    label: 'Estimated Gas Use',
    value: (
      <>
        6594<span className="statValueUnit">EVU</span>
      </>
    ),
    unit: 'EVU',
  },
  { label: 'Burner Runtime', value: '854:50:30', unit: 'HH:MM:SS' },
];

// The pop-up shown over the page, if any.
type Dialog =
  // A sign-in link has been emailed.
  | { kind: 'checkEmail'; email: string }
  // A sign-in link was opened in a browser that didn't request it, so the
  // email address is needed again to finish.
  | { kind: 'confirmEmail' }
  // The link was opened in another tab, which has carried on into the app.
  | { kind: 'signedInElsewhere' }
  // Google's sign-in window is open; it closes this when it finishes.
  | { kind: 'googleWindow' }
  | null;

const sameEmail = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

const LoginPage = ({ auth }: { auth: Auth }) => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [resent, setResent] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');

  // A Google sign-in waiting to be linked once the user signs in by email.
  // Kept in memory: when the email link is clicked (usually in a new tab),
  // Firebase signs this tab in too, and this tab then links Google.
  const pendingGoogle = useRef<PendingGoogleLink | null>(null);
  // True while this tab is waiting for a sign-in link to be clicked. The link
  // opens a new tab, which carries on into the app, so this tab stays put.
  const awaitingLink = useRef(false);

  // Once signed in (here or in another tab), finish any pending step and go
  // to the app, unless the sign-in came from a link opened in another tab.
  useEffect(
    () =>
      onAuthStateChanged(auth, async (user) => {
        if (!user) return;

        const googleStep = pendingGoogle.current;
        if (googleStep && sameEmail(user.email, googleStep.email)) {
          pendingGoogle.current = null;
          try {
            await linkGoogle(user, googleStep.credential);
          } catch (error) {
            console.error('Could not link the Google account', error);
          }
        }

        if (awaitingLink.current) {
          awaitingLink.current = false;
          setDialog({ kind: 'signedInElsewhere' });
          return;
        }

        navigate('/FilesPage');
      }),
    [auth, navigate]
  );

  const finishLinkSignIn = useCallback(
    async (address: string) => {
      setBusy(true);
      setMessage('');
      try {
        await completeSignInLink(auth, address);
        setDialog(null);
      } catch (error) {
        setDialog(null);
        setMessage(describeAuthError(error));
      } finally {
        setBusy(false);
      }
    },
    [auth]
  );

  // Opened from a sign-in email: finish signing in (or creating the account).
  useEffect(() => {
    if (!isSignInLink(auth)) return;
    const savedEmail = getSavedEmail();
    if (savedEmail) finishLinkSignIn(savedEmail);
    else setDialog({ kind: 'confirmEmail' });
  }, [auth, finishLinkSignIn]);

  const handleEmailSignIn = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!address) {
      setMessage('Enter your email address.');
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      await sendSignInLink(auth, address);
      awaitingLink.current = true;
      setResent(false);
      setDialog({ kind: 'checkEmail', email: address });
    } catch (error) {
      setMessage(describeAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    // Signing in with Google here should carry on in this tab.
    awaitingLink.current = false;
    setBusy(true);
    setMessage('');
    setDialog({ kind: 'googleWindow' });
    try {
      const pending = await signInWithGoogle(auth);
      if (pending) {
        pendingGoogle.current = pending;
        if (pending.email) setEmail(pending.email);
        setMessage(
          'This email already has an account. Sign in by email once and Google will be linked to it.'
        );
      }
    } catch (error) {
      if (!isPopupClosed(error)) setMessage(describeAuthError(error));
    } finally {
      setBusy(false);
      // The Google window has finished or been closed.
      setDialog((current) =>
        current?.kind === 'googleWindow' ? null : current
      );
    }
  };

  const handleResend = async () => {
    if (dialog?.kind !== 'checkEmail') return;
    setBusy(true);
    try {
      await sendSignInLink(auth, dialog.email);
      setResent(true);
    } catch (error) {
      setDialog(null);
      setMessage(describeAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmEmail = (event: FormEvent) => {
    event.preventDefault();
    const address = confirmEmail.trim();
    if (address) finishLinkSignIn(address);
  };

  return (
    <>
      {/* Card 1: the whole tile. Cards 2 and 3: its top and bottom halves. */}
      <div className="loginTile">
        <section className="loginCard loginTop">
          <div className="loginHalf">
            <img
              className="loginLogo"
              src={logo}
              alt="Welcome to thermoFLO Smart Monitoring. Get started with us"
            />
          </div>

          <div className="loginHalf">
            <form className="loginForm" onSubmit={handleEmailSignIn} noValidate>
              <div className="loginFormGroup">
                <p className="loginFormTitle">PLEASE ENTER YOUR DETAILS</p>
                <label className="loginField">
                  <span className="loginFieldIcon">
                    <img src={mailIcon} alt="" />
                  </span>
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder="Email Address"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
              </div>

              <div className="loginActions">
                <div className="loginVerifyGroup">
                  <p className="loginFormLabel">VERIFY VIA EMAIL</p>
                  <button
                    type="submit"
                    className="button loginButton"
                    disabled={busy}
                  >
                    SIGN IN
                  </button>
                </div>
                <p className="loginFormLabel loginOr">OR</p>
                <button
                  type="button"
                  className="button loginButton"
                  disabled={busy}
                  onClick={handleGoogle}
                >
                  <span className="googleIconMask">
                    <img src={googleIcon} alt="" />
                  </span>
                  SIGN IN WITH GOOGLE
                </button>
              </div>

              {message && (
                <p className="loginMessage" role="alert">
                  {message}
                </p>
              )}
            </form>
          </div>
        </section>

        <section className="loginCard loginBottom">
          <div className="preview">
            <h2 className="previewHeading">
              Monitor Real Time Performance
              <br />
              Metrics &amp; Resource Consumption
            </h2>

            <div className="previewContent">
              <div className="statsGrid">
                {stats.map((stat) => (
                  <div className="stat" key={stat.label}>
                    <p className="statLabel">{stat.label}</p>
                    <div className="statCard">
                      <p className="statValue">{stat.value}</p>
                      <p className="statUnit">{stat.unit}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="previewRight">
                <div className="condition">
                  <p className="statLabel">Extraction Condition</p>
                  <div className="conditionBar">
                    <div className="conditionGood" />
                    <div className="conditionFair" />
                    <div className="conditionBad" />
                    <img className="conditionLine" src={conditionLine} alt="" />
                  </div>
                </div>

                <div className="previewChart">
                  <img className="chartGridV" src={chartGridV} alt="" />
                  <img className="chartGridH" src={chartGridH} alt="" />
                  <img className="chartLines" src={chartLines} alt="" />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {dialog && (
        <div className="loginDialogBackdrop">
          <div
            className="loginDialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="loginDialogTitle"
          >
            {dialog.kind === 'checkEmail' ? (
              <>
                <p id="loginDialogTitle" className="loginDialogTitle">
                  CHECK YOUR EMAIL
                </p>
                <p className="loginDialogText">
                  We have sent a sign-in link to <strong>{dialog.email}</strong>
                  . Click it to sign in.
                </p>
                <p className="loginDialogText">You may close this tab.</p>
                <p className="loginDialogText loginDialogNote">
                  New here? Clicking the link creates your account.
                </p>
                <button
                  type="button"
                  className="button loginDialogButton loginDialogButtonCentered"
                  disabled={busy || resent}
                  onClick={handleResend}
                >
                  {resent ? 'EMAIL SENT' : 'RESEND EMAIL'}
                </button>
              </>
            ) : dialog.kind === 'signedInElsewhere' ? (
              <>
                <p id="loginDialogTitle" className="loginDialogTitle">
                  YOU’RE SIGNED IN
                </p>
                <p className="loginDialogText">
                  Please close this tab. You are now signed in on the other tab
                  that opened from your email link.
                </p>
              </>
            ) : dialog.kind === 'googleWindow' ? (
              <>
                <p id="loginDialogTitle" className="loginDialogTitle">
                  CONTINUE WITH GOOGLE
                </p>
                <p className="loginDialogText">
                  A Google sign-in window has opened. Choose your account in
                  that window to finish signing in. This page will continue
                  automatically once you are done.
                </p>
                <p className="loginDialogText loginDialogNote">
                  Can’t see it? It may be behind this window, or your browser
                  may have blocked it. Allow pop-ups for this site and try
                  again.
                </p>
              </>
            ) : (
              <form
                className="loginDialogForm"
                onSubmit={handleConfirmEmail}
                noValidate
              >
                <p id="loginDialogTitle" className="loginDialogTitle">
                  CONFIRM YOUR EMAIL
                </p>
                <p className="loginDialogText">
                  This link was opened in a different browser. Enter the email
                  address the link was sent to.
                </p>
                <label className="loginField">
                  <span className="loginFieldIcon">
                    <img src={mailIcon} alt="" />
                  </span>
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="Email Address"
                    value={confirmEmail}
                    onChange={(event) => setConfirmEmail(event.target.value)}
                  />
                </label>
                <button
                  type="submit"
                  className="button loginDialogButton"
                  disabled={busy}
                >
                  SIGN IN
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default LoginPage;
