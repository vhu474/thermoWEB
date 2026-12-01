// The client page (/devices): a 1000 x 1000 tile.
// - Header: the user's photo, their role and first name, and SIGN OUT.
// - Column 1: the user's devices. Column 2: the selected device's fields.
// - Main panel: the selected field's chart, plot settings and readings
//   (FieldPlot.tsx).
// Devices come from the user's device files in /users/{email}/ (src/storage/devices.ts).
// The open device and field, and the chart settings, are kept in the URL
// (plotSettings.ts), so a bookmark opens the same chart.

import { ReactNode, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Auth, onAuthStateChanged, signOut } from 'firebase/auth';
import { FirebaseStorage } from 'firebase/storage';
import { useAuthState } from 'react-firebase-hooks/auth';
import '../../styles/body.css';
import '../../components/PageTile/pageTile.css';
import './DevicesPage.css';
import PageHeader from '../../components/PageTile/PageHeader';
import {
  Device,
  isAccessDenied,
  isStaffEmail,
  loadDevices,
} from '../../storage/devices';
import FieldPlot from './FieldPlot';

type Status =
  | { kind: 'loading' }
  | { kind: 'ready'; devices: Device[] }
  | { kind: 'denied' }
  | { kind: 'error' };

const DevicesPage = (props: { auth: Auth; storage: FirebaseStorage }) => {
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

  // Load the devices once signed in, and again on retry.
  const email = user?.email;
  useEffect(() => {
    if (!email) return;
    let current = true;
    setStatus({ kind: 'loading' });
    loadDevices(props.storage, email)
      .then((devices) => {
        if (!current) return;
        setStatus({ kind: 'ready', devices });
      })
      .catch((error) => {
        if (!current) return;
        if (isAccessDenied(error)) {
          setStatus({ kind: 'denied' });
        } else {
          console.error('Could not load devices', error);
          setStatus({ kind: 'error' });
        }
      });
    return () => {
      current = false;
    };
  }, [email, props.storage, attempt]);

  // The device and field named in the URL, or else the first of each.
  const devices = status.kind === 'ready' ? status.devices : [];
  // Links from before the rename say ?booth= rather than ?device=.
  const wanted = params.get('device') ?? params.get('booth');
  const device = devices.find((b) => b.id === wanted) ?? devices[0];
  const field =
    device?.fields.find((f) => f.label === params.get('field')) ??
    device?.fields[0];

  // Settings changes replace the URL rather than adding to the history.
  const changeParams = (next: URLSearchParams) =>
    setParams(next, { replace: true });

  const open = (deviceId: string, fieldLabel?: string) => {
    const next = new URLSearchParams(params);
    next.set('device', deviceId);
    next.delete('booth');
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

      <nav className="tabColumn tabColumnFirst" aria-label="Devices">
        {devices.map((b) => (
          <button
            key={b.id}
            type="button"
            className="tabButton deviceTab"
            aria-pressed={b.id === device?.id}
            onClick={() => open(b.id)}
          >
            {b.name}
          </button>
        ))}
      </nav>

      <nav className="tabColumn tabColumnSecond" aria-label="Fields">
        {device?.fields.map((f, index) => (
          <button
            key={`${index}:${f.label}`}
            type="button"
            className="tabButton"
            aria-pressed={f === field}
            onClick={() => open(device.id, f.label)}
          >
            {f.label}
          </button>
        ))}
      </nav>

      <main className="devicesMain">
        {status.kind === 'loading' && message('Loading devices…')}
        {status.kind === 'denied' &&
          message('Your account doesn’t have access to its devices.')}
        {status.kind === 'error' &&
          message(
            <>
              Couldn’t load your devices.{' '}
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
          !devices.length &&
          message('No devices assigned yet.')}
        {device &&
          !device.fields.length &&
          message('This device has no fields yet.')}
        {device && field && (
          <FieldPlot
            key={`${device.id}:${field.label}`}
            device={device}
            field={field}
            params={params}
            onParamsChange={changeParams}
          />
        )}
      </main>
    </div>
  );
};

export default DevicesPage;
