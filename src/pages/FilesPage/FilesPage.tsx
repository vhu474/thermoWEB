// The client page: a 1000 x 1000 tile from the Figma page "ThermoFLO IoT".
// - Header: the user's photo, their role and first name, and SIGN OUT.
// - Column 1: the user's spray booths. Column 2: the selected booth's fields.
// - Main panel: where the selected field's chart will go.
// Booths come from the user's SBI files in /users/{email}/ (src/storage/booths.ts).

import { ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Auth, onAuthStateChanged, signOut } from 'firebase/auth';
import { FirebaseStorage } from 'firebase/storage';
import { useAuthState } from 'react-firebase-hooks/auth';
import '../../styles/body.css';
import '../../components/PageTile/pageTile.css';
import './FilesPage.css';
import PageHeader from '../../components/PageTile/PageHeader';
import { isAccessDenied } from '../../storage/files';
import { Booth, isStaffEmail, loadBooths } from '../../storage/booths';

type Status =
  | { kind: 'loading' }
  | { kind: 'ready'; booths: Booth[] }
  | { kind: 'denied' }
  | { kind: 'error' };

const FilesPage = (props: { auth: Auth; storage: FirebaseStorage }) => {
  const navigate = useNavigate();
  const [user] = useAuthState(props.auth);
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [boothId, setBoothId] = useState<string | null>(null);
  const [fieldIndex, setFieldIndex] = useState(0);

  useEffect(
    () =>
      onAuthStateChanged(props.auth, (currentUser) => {
        if (!currentUser) navigate('/');
      }),
    [props.auth, navigate]
  );

  // Load the booths once signed in, and again on retry.
  const email = user?.email;
  useEffect(() => {
    if (!email) return;
    let current = true;
    setStatus({ kind: 'loading' });
    loadBooths(props.storage, email)
      .then((booths) => {
        if (!current) return;
        setStatus({ kind: 'ready', booths });
        // Keep the open booth if it's still there, else open the first.
        setBoothId((open) =>
          booths.some((booth) => booth.id === open)
            ? open
            : booths[0]?.id ?? null
        );
      })
      .catch((error) => {
        if (!current) return;
        if (isAccessDenied(error)) {
          setStatus({ kind: 'denied' });
        } else {
          console.error('Could not load spray booths', error);
          setStatus({ kind: 'error' });
        }
      });
    return () => {
      current = false;
    };
  }, [email, props.storage, attempt]);

  const booths = status.kind === 'ready' ? status.booths : [];
  const booth = booths.find((b) => b.id === boothId);
  const field = booth?.fields[fieldIndex];

  const openBooth = (id: string) => {
    setBoothId(id);
    setFieldIndex(0);
  };

  const message = (text: ReactNode) => (
    <p className="tileMessage" role="status">
      {text}
    </p>
  );

  return (
    <div className="pageTile">
      <PageHeader
        user={user}
        roleLabel={isStaffEmail(user?.email) ? 'Admin' : 'Client'}
        onSignOut={() => signOut(props.auth)}
      />

      <nav className="tabColumn tabColumnFirst" aria-label="Spray booths">
        {booths.map((b) => (
          <button
            key={b.id}
            type="button"
            className="tabButton boothTab"
            aria-pressed={b.id === boothId}
            onClick={() => openBooth(b.id)}
          >
            {b.name}
          </button>
        ))}
      </nav>

      <nav className="tabColumn tabColumnSecond" aria-label="Fields">
        {booth?.fields.map((f, index) => (
          <button
            key={`${index}:${f.label}`}
            type="button"
            className="tabButton"
            aria-pressed={index === fieldIndex}
            onClick={() => setFieldIndex(index)}
          >
            {f.label}
          </button>
        ))}
      </nav>

      <main className="filesMain">
        {status.kind === 'loading' && message('Loading spray booths…')}
        {status.kind === 'denied' &&
          message('Your account doesn’t have access to its spray booths.')}
        {status.kind === 'error' &&
          message(
            <>
              Couldn’t load your spray booths.{' '}
              <button
                type="button"
                className="linkButton"
                onClick={() => setAttempt((n) => n + 1)}
              >
                Try again
              </button>
            </>
          )}
        {status.kind === 'ready' &&
          !booths.length &&
          message('No spray booths assigned yet.')}
        {booth && !booth.fields.length && message('This booth has no fields yet.')}
        {/* The chart for `field` goes here. */}
        {field && <h1 className="visuallyHidden">{field.label}</h1>}
      </main>
    </div>
  );
};

export default FilesPage;
