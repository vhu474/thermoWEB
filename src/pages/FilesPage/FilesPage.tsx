// The client page: a 1000 x 1000 tile from the Figma page "ThermoFLO IoT".
// - Header: the user's photo, their role and first name, and SIGN OUT.
// - Column 1: the user's spray booths. Column 2: the selected booth's fields.
// - Main panel: the selected field's chart, plot settings and readings
//   (FieldPlot.tsx).
// Booths come from the user's SBI files in /users/{email}/ (src/storage/booths.ts).
// The open booth and field, and the chart settings, are kept in the URL
// (plotSettings.ts), so a bookmark opens the same chart.

import { ReactNode, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Auth, onAuthStateChanged, signOut } from 'firebase/auth';
import { FirebaseStorage } from 'firebase/storage';
import { useAuthState } from 'react-firebase-hooks/auth';
import '../../styles/body.css';
import '../../components/PageTile/pageTile.css';
import './FilesPage.css';
import PageHeader from '../../components/PageTile/PageHeader';
import { isAccessDenied } from '../../storage/files';
import { Booth, isStaffEmail, loadBooths } from '../../storage/booths';
import FieldPlot from './FieldPlot';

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
  const [params, setParams] = useSearchParams();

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

  // The booth and field named in the URL, or else the first of each.
  const booths = status.kind === 'ready' ? status.booths : [];
  const booth =
    booths.find((b) => b.id === params.get('booth')) ?? booths[0];
  const field =
    booth?.fields.find((f) => f.label === params.get('field')) ??
    booth?.fields[0];

  // Settings changes replace the URL rather than adding to the history.
  const changeParams = (next: URLSearchParams) =>
    setParams(next, { replace: true });

  const open = (boothId: string, fieldLabel?: string) => {
    const next = new URLSearchParams(params);
    next.set('booth', boothId);
    if (fieldLabel) next.set('field', fieldLabel);
    else next.delete('field');
    changeParams(next);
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
        roleLabel={isStaffEmail(user?.email) ? 'Administrator' : 'Client'}
        onSignOut={() => signOut(props.auth)}
      />

      <nav className="tabColumn tabColumnFirst" aria-label="Spray booths">
        {booths.map((b) => (
          <button
            key={b.id}
            type="button"
            className="tabButton boothTab"
            aria-pressed={b.id === booth?.id}
            onClick={() => open(b.id)}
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
            aria-pressed={f === field}
            onClick={() => open(booth.id, f.label)}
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
        {booth && field && (
          <FieldPlot
            key={`${booth.id}:${field.label}`}
            booth={booth}
            field={field}
            params={params}
            onParamsChange={changeParams}
          />
        )}
      </main>
    </div>
  );
};

export default FilesPage;
