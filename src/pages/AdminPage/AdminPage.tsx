// The admin (staff) page: a 1000 x 1000 tile from the Figma page
// "ThermoFLO IoT". Staff pick a user, then one of that user's devices
// (spray booths), then edit its fields. Everything is saved as the user's
// SBI files in /users/{email}/ (src/storage/booths.ts).
// - Column 1: users, plus ADD USER (a user's folder only exists in Storage
//   once they have a device, so new users are kept here until then).
// - Column 2: the user's devices, plus ADD DEVICE (asks for the key).
// - Main panel: the device's name and key (editable) and Delete Device; its
//   fields, plus ADD FIELD; and the selected field's URI, name and units,
//   each saved as you leave its box, with Delete Field. (Chart settings
//   aren't stored: customers set them in the client page's URL.)

import {
  FormEvent,
  KeyboardEvent,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { Auth, onAuthStateChanged, signOut } from 'firebase/auth';
import { FirebaseStorage } from 'firebase/storage';
import { useAuthState } from 'react-firebase-hooks/auth';
import '../../styles/body.css';
import '../../components/PageTile/pageTile.css';
import './AdminPage.css';
import PageHeader from '../../components/PageTile/PageHeader';
import TileDialog from '../../components/PageTile/TileDialog';
import { isAccessDenied } from '../../storage/files';
import {
  Booth,
  deleteBooth,
  isStaffEmail,
  listUsers,
  loadBooths,
  newBoothId,
  saveBooth,
} from '../../storage/booths';
import { FieldDraft, fromDraft, toDraft } from './fieldDraft';
import deleteIcon from '../../assets/admin/delete.svg';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Dialog =
  | { kind: 'addUser' }
  | { kind: 'addDevice' }
  | { kind: 'deleteDevice' }
  | { kind: 'deleteField' }
  | null;

type Load<T> =
  | { kind: 'loading' }
  | { kind: 'ready'; value: T }
  | { kind: 'denied' }
  | { kind: 'error' };

const draftRows: { key: keyof FieldDraft; label: string }[] = [
  { key: 'url', label: 'Field URI:' },
  { key: 'label', label: 'Field Name:' },
  { key: 'unit', label: 'Field Units:' },
];

const AdminPage = (props: { auth: Auth; storage: FirebaseStorage }) => {
  const { storage } = props;
  const navigate = useNavigate();
  const [user, authLoading] = useAuthState(props.auth);

  const [users, setUsers] = useState<Load<string[]>>({ kind: 'loading' });
  const [addedUsers, setAddedUsers] = useState<string[]>([]);
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [booths, setBooths] = useState<Load<Booth[]>>({ kind: 'loading' });
  const [boothId, setBoothId] = useState<string | null>(null);
  const [fieldIndex, setFieldIndex] = useState(0);
  const [addingField, setAddingField] = useState(false);
  const [draft, setDraft] = useState<FieldDraft>(toDraft());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const [attempt, setAttempt] = useState(0);

  // Signed out → login page. Not staff → the client page.
  useEffect(
    () =>
      onAuthStateChanged(props.auth, (currentUser) => {
        if (!currentUser) navigate('/');
        else if (!isStaffEmail(currentUser.email)) navigate('/FilesPage');
      }),
    [props.auth, navigate]
  );

  const isStaff = !authLoading && isStaffEmail(user?.email);

  // The users with a folder in Storage.
  useEffect(() => {
    if (!isStaff) return;
    let current = true;
    setUsers({ kind: 'loading' });
    listUsers(storage)
      .then((value) => current && setUsers({ kind: 'ready', value }))
      .catch((error) => {
        if (!current) return;
        console.error('Could not list users', error);
        setUsers({ kind: isAccessDenied(error) ? 'denied' : 'error' });
      });
    return () => {
      current = false;
    };
  }, [isStaff, storage, attempt]);

  const allUsers = useMemo(() => {
    const stored = users.kind === 'ready' ? users.value : [];
    return [...new Set([...stored, ...addedUsers])].sort();
  }, [users, addedUsers]);

  // Open the first user once the list arrives.
  useEffect(() => {
    if (selectedUser === null && allUsers.length) setSelectedUser(allUsers[0]);
  }, [allUsers, selectedUser]);

  // The selected user's devices.
  useEffect(() => {
    if (!selectedUser) return;
    let current = true;
    setBooths({ kind: 'loading' });
    loadBooths(storage, selectedUser)
      .then((value) => {
        if (!current) return;
        setBooths({ kind: 'ready', value });
        setBoothId(value[0]?.id ?? null);
        setFieldIndex(0);
        setAddingField(false);
      })
      .catch((error) => {
        if (!current) return;
        console.error('Could not load devices', error);
        setBooths({ kind: isAccessDenied(error) ? 'denied' : 'error' });
      });
    return () => {
      current = false;
    };
  }, [selectedUser, storage, attempt]);

  const boothList = booths.kind === 'ready' ? booths.value : [];
  const booth = boothList.find((b) => b.id === boothId);
  const savedField = addingField ? undefined : booth?.fields[fieldIndex];

  // The latest booths, for saves that run after other saves (see updateBooth).
  const boothsRef = useRef<Booth[]>([]);
  boothsRef.current = boothList;
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());

  // Fill the editor only when a different field (or a new one) is opened,
  // so a save finishing never wipes what's being typed in the next box.
  // `reopen` forces a refill, e.g. after the open field is deleted.
  const [reopen, setReopen] = useState(0);
  const savedFieldRef = useRef(savedField);
  savedFieldRef.current = savedField;
  const nextFieldNumber = (booth?.fields.length ?? 0) + 1;
  const nextFieldRef = useRef(nextFieldNumber);
  nextFieldRef.current = nextFieldNumber;
  const openKey = JSON.stringify([
    selectedUser,
    boothId,
    addingField,
    fieldIndex,
    reopen,
    booths.kind,
  ]);
  useEffect(() => {
    setDraft(toDraft(savedFieldRef.current, nextFieldRef.current));
  }, [openKey]);

  /** Runs a save or delete, showing a message if it fails. */
  const run = async (action: () => Promise<void>, failure: string) => {
    setNotice(undefined);
    try {
      await action();
    } catch (error) {
      console.error(failure, error);
      setNotice({ text: failure, error: true });
    }
  };

  /** Puts a saved booth in the list (adding it if it's new). */
  const putBooth = (updated: Booth) => {
    const list = boothsRef.current;
    boothsRef.current = list.some((b) => b.id === updated.id)
      ? list.map((b) => (b.id === updated.id ? updated : b))
      : [...list, updated];
    setBooths({ kind: 'ready', value: boothsRef.current });
  };

  /**
   * Saves a change to a booth. Saves run one at a time, each applied to the
   * booth as the previous save left it, so quick edits in a row (e.g. the
   * device name, then a field) can't overwrite each other.
   */
  const updateBooth = (id: string, change: (current: Booth) => Booth) => {
    const email = selectedUser;
    const task = saveQueue.current.then(async () => {
      const current = boothsRef.current.find((b) => b.id === id);
      if (!current || !email) return undefined;
      const updated = change(current);
      await saveBooth(storage, email, updated);
      putBooth(updated);
      return updated;
    });
    saveQueue.current = task.catch(() => undefined);
    return task;
  };

  const selectUser = (email: string) => {
    if (email === selectedUser) return;
    setSelectedUser(email);
    setBoothId(null);
    setNotice(undefined);
  };

  const selectBooth = (id: string) => {
    setBoothId(id);
    setFieldIndex(0);
    setAddingField(false);
    setNotice(undefined);
  };

  const selectField = (index: number) => {
    setFieldIndex(index);
    setAddingField(false);
    setNotice(undefined);
  };

  const addField = () => {
    setAddingField(true);
    setNotice(undefined);
  };

  /**
   * Saves the open field when you leave one of its boxes (or press Enter).
   * Nothing is saved if nothing changed; if a value is wrong, it says what
   * and keeps what was typed so it can be fixed.
   */
  const commitField = (current: FieldDraft = draft) => {
    if (!booth) return;
    const result = fromDraft(current);
    if ('error' in result) {
      setNotice({ text: result.error, error: true });
      return;
    }
    const field = result.field;
    if (!addingField && JSON.stringify(field) === JSON.stringify(savedField)) {
      // Unchanged; clear any earlier complaint about this field.
      if (notice?.error) setNotice(undefined);
      return;
    }
    const adding = addingField;
    const index = fieldIndex;
    let addedAt = 0;
    run(async () => {
      await updateBooth(booth.id, (b) => {
        addedAt = b.fields.length;
        return {
          ...b,
          fields: adding
            ? [...b.fields, field]
            : b.fields.map((f, i) => (i === index ? field : f)),
        };
      });
      if (adding) {
        // The new field now has its own tab; keep it open.
        setAddingField(false);
        setFieldIndex(addedAt);
      }
      setNotice({ text: 'Field saved.' });
    }, 'Couldn’t save the field. Please try again.');
  };

  /** Escape puts a box back to its saved value. */
  const revertField = (key: keyof FieldDraft) =>
    setDraft((d) => ({
      ...d,
      [key]: toDraft(savedField, nextFieldNumber)[key],
    }));

  /** Saves a corrected device name or key (DeviceDetails checks them). */
  const handleSaveDevice = (name: string, key: string) => {
    if (!booth) return;
    run(async () => {
      await updateBooth(booth.id, (b) => ({ ...b, name, key }));
      setNotice({ text: 'Device saved.' });
    }, 'Couldn’t save the device. Please try again.');
  };

  const handleDeleteField = () => {
    if (!booth) return;
    setDialog(null);
    setNotice(undefined);
    if (addingField) {
      // Never saved, so there's nothing to remove from Storage.
      setAddingField(false);
      setFieldIndex(0);
      setReopen((n) => n + 1);
      return;
    }
    const index = fieldIndex;
    run(async () => {
      await updateBooth(booth.id, (b) => ({
        ...b,
        fields: b.fields.filter((_, i) => i !== index),
      }));
      setFieldIndex(0);
      setReopen((n) => n + 1);
    }, 'Couldn’t delete the field. Please try again.');
  };

  const handleDeleteDevice = () => {
    if (!booth || !selectedUser) return;
    setDialog(null);
    const email = selectedUser;
    const id = booth.id;
    run(async () => {
      // After any saves still running, so none of them re-creates the file.
      const task = saveQueue.current.then(() => deleteBooth(storage, email, id));
      saveQueue.current = task.catch(() => undefined);
      await task;
      const rest = boothsRef.current.filter((b) => b.id !== id);
      boothsRef.current = rest;
      setBooths({ kind: 'ready', value: rest });
      setBoothId(rest[0]?.id ?? null);
      setFieldIndex(0);
      setAddingField(false);
      // With no devices left the folder is gone, so keep the user listed.
      setAddedUsers((list) => [...list, selectedUser]);
    }, 'Couldn’t delete the device. Please try again.');
  };

  const message = (text: ReactNode) => (
    <p className="tileMessage" role="status">
      {text}
    </p>
  );

  const retry = (what: string) =>
    message(
      <>
        Couldn’t load {what}.{' '}
        <button
          type="button"
          className="linkButton"
          onClick={() => setAttempt((n) => n + 1)}
        >
          Try again
        </button>
      </>
    );

  const renderMain = () => {
    if (users.kind === 'loading') return message('Loading users…');
    if (users.kind === 'denied')
      return message('Your account doesn’t have access to the users.');
    if (users.kind === 'error') return retry('the users');
    if (!selectedUser) return message('No users yet. Add one to get started.');
    if (booths.kind === 'loading') return message('Loading devices…');
    if (booths.kind === 'denied')
      return message('Your account doesn’t have access to these devices.');
    if (booths.kind === 'error') return retry('the devices');
    if (!booth) return message('No devices yet. Add one to get started.');

    const hasField = addingField || !!savedField;

    return (
      <div className="adminPanel">
        <nav className="tabColumn fieldTabs" aria-label="Fields">
          {booth.fields.map((f, index) => (
            <button
              key={`${index}:${f.label}`}
              type="button"
              className="tabButton"
              aria-pressed={!addingField && index === fieldIndex}
              onClick={() => selectField(index)}
            >
              {f.label}
            </button>
          ))}
          {addingField && (
            <button type="button" className="tabButton" aria-pressed="true">
              {draft.label.trim() || 'NEW FIELD'}
            </button>
          )}
          <button
            type="button"
            className="tabButton"
            aria-pressed={false}
            onClick={addField}
          >
            ADD FIELD
          </button>
        </nav>

        <section className="fieldEditor" aria-label="Device and field settings">
          <div className="deviceInfo">
            <DeviceDetails
              key={booth.id}
              booth={booth}
              onSave={handleSaveDevice}
              onInvalid={(text) => setNotice({ text, error: true })}
            />
            {/* Not disabled while saving: leaving a box saves it, and the
                button mustn't switch off under the click that caused that. */}
            <button
              type="button"
              className="button dangerButton actionButton deleteDeviceButton"
              aria-label="Delete device"
              onClick={() => setDialog({ kind: 'deleteDevice' })}
            >
              <img src={deleteIcon} alt="" className="deleteIcon" />
              <span>
                Delete
                <br />
                Device
              </span>
            </button>
          </div>

          {hasField ? (
            <>
              <div className="fieldForm">
                {draftRows.map((row) => {
                  const onChange = (value: string) =>
                    setDraft((d) => ({ ...d, [row.key]: value }));
                  // Enter saves (by leaving the box); Escape undoes the edit.
                  const onKeyDown = (
                    event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
                  ) => {
                    const box = event.currentTarget;
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      box.blur();
                    } else if (event.key === 'Escape') {
                      revertField(row.key);
                      // Leave once the old value is back, so nothing saves.
                      setTimeout(() => box.blur());
                    }
                  };
                  const shared = {
                    className: 'fieldInput',
                    spellCheck: false,
                    onBlur: () => commitField(),
                    onKeyDown,
                  };
                  return (
                    <label key={row.key} className="fieldRow">
                      <span className="fieldLabel">{row.label}</span>
                      {/* The URI is long, so it wraps over up to 3 lines. */}
                      {row.key === 'url' ? (
                        <textarea
                          {...shared}
                          className="fieldInput fieldInputTall"
                          rows={3}
                          value={draft.url}
                          onChange={(event) =>
                            onChange(event.target.value.replace(/\s+/g, ''))
                          }
                        />
                      ) : (
                        <input
                          {...shared}
                          value={draft[row.key]}
                          onChange={(event) => onChange(event.target.value)}
                        />
                      )}
                    </label>
                  );
                })}
              </div>
              {notice && (
                <p
                  className={`editorNotice${notice.error ? ' editorError' : ''}`}
                  role={notice.error ? 'alert' : 'status'}
                >
                  {notice.text}
                </p>
              )}
              <div className="editorButtons">
                <button
                  type="button"
                  className="button dangerButton actionButton"
                  aria-label="Delete field"
                  onClick={() =>
                    addingField
                      ? handleDeleteField()
                      : setDialog({ kind: 'deleteField' })
                  }
                >
                  <img src={deleteIcon} alt="" className="deleteIcon" />
                  <span>
                    Delete
                    <br />
                    Field
                  </span>
                </button>
              </div>
            </>
          ) : (
            <>
              {notice && (
                <p
                  className={`editorNotice${notice.error ? ' editorError' : ''}`}
                  role={notice.error ? 'alert' : 'status'}
                >
                  {notice.text}
                </p>
              )}
              {message('This device has no fields yet. Add one to get started.')}
            </>
          )}
        </section>
      </div>
    );
  };

  return (
    <div className="pageTile adminTile">
      <PageHeader
        user={user}
        roleLabel="Administrator"
        onSignOut={() => signOut(props.auth)}
      />

      <nav className="tabColumn tabColumnFirst" aria-label="Users">
        {allUsers.map((email) => (
          <button
            key={email}
            type="button"
            className="tabButton"
            aria-pressed={email === selectedUser}
            onClick={() => selectUser(email)}
          >
            <EmailLines email={email} />
          </button>
        ))}
        {users.kind === 'ready' && (
          <button
            type="button"
            className="tabButton"
            aria-pressed={false}
            onClick={() => setDialog({ kind: 'addUser' })}
          >
            ADD USER
          </button>
        )}
      </nav>

      <nav className="tabColumn tabColumnSecond" aria-label="Devices">
        {boothList.map((b) => (
          <button
            key={b.id}
            type="button"
            className="tabButton"
            aria-pressed={b.id === boothId}
            onClick={() => selectBooth(b.id)}
          >
            {b.name}
          </button>
        ))}
        {selectedUser && booths.kind === 'ready' && (
          <button
            type="button"
            className="tabButton"
            aria-pressed={false}
            onClick={() => setDialog({ kind: 'addDevice' })}
          >
            ADD DEVICE
          </button>
        )}
      </nav>

      <main className="adminMain">{renderMain()}</main>

      {dialog?.kind === 'addUser' && (
        <AddUserDialog
          existing={allUsers}
          onCancel={() => setDialog(null)}
          onAdd={(email) => {
            setDialog(null);
            setAddedUsers((list) => [...list, email]);
            selectUser(email);
          }}
        />
      )}

      {dialog?.kind === 'addDevice' && selectedUser && (
        <AddDeviceDialog
          email={selectedUser}
          onCancel={() => setDialog(null)}
          onAdd={async (name, key) => {
            const created: Booth = { id: newBoothId(), name, key, fields: [] };
            await saveBooth(storage, selectedUser, created);
            putBooth(created);
            setDialog(null);
            selectBooth(created.id);
          }}
        />
      )}

      {dialog?.kind === 'deleteDevice' && booth && (
        <ConfirmDialog
          title={`Delete ${booth.name}?`}
          text={`This removes the device and all its fields from ${selectedUser}. This can’t be undone.`}
          onCancel={() => setDialog(null)}
          onConfirm={handleDeleteDevice}
        />
      )}

      {dialog?.kind === 'deleteField' && savedField && (
        <ConfirmDialog
          title={`Delete ${savedField.label}?`}
          text={`This removes the field from ${booth?.name}. This can’t be undone.`}
          onCancel={() => setDialog(null)}
          onConfirm={handleDeleteField}
        />
      )}
    </div>
  );
};

/** An email over two lines: the name, then the @ and domain below it,
 *  e.g. "vishnu" / "@thermoflo.co.nz". */
const EmailLines = ({ email }: { email: string }) => {
  const at = email.lastIndexOf('@');
  if (at <= 0) return email;
  return (
    <>
      {email.slice(0, at)}
      <br />
      {email.slice(at)}
    </>
  );
};

/**
 * The device's name and key, editable in place to fix a typo. A change is
 * saved when you press Enter or leave the box; Escape puts it back. Empty
 * values aren't saved.
 */
const DeviceDetails = (props: {
  booth: Booth;
  onSave: (name: string, key: string) => void;
  onInvalid: (message: string) => void;
}) => {
  const { booth } = props;
  const [name, setName] = useState(booth.name);
  const [key, setKey] = useState(booth.key);

  // Show the saved values again whenever they change.
  useEffect(() => {
    setName(booth.name);
    setKey(booth.key);
  }, [booth.name, booth.key]);

  const commit = () => {
    const newName = name.trim();
    const newKey = key.trim();
    if (!newName || !newKey) {
      setName(booth.name);
      setKey(booth.key);
      props.onInvalid(
        newName ? 'The device key can’t be empty.' : 'The device name can’t be empty.'
      );
      return;
    }
    setName(newName);
    setKey(newKey);
    if (newName !== booth.name || newKey !== booth.key) {
      props.onSave(newName, newKey);
    }
  };

  const keyHandler = (reset: () => void) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      reset();
      // Put the old value back before leaving the box, so nothing is saved.
      setTimeout(() => (event.target as HTMLInputElement).blur());
    }
  };

  return (
    <div className="deviceDetails">
      <label htmlFor="deviceName">Device Name:</label>
      <input
        id="deviceName"
        className="fieldInput deviceInput"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={commit}
        onKeyDown={keyHandler(() => setName(booth.name))}
      />
      <label htmlFor="deviceKey">Device Key:</label>
      <input
        id="deviceKey"
        className="fieldInput deviceInput"
        value={key}
        spellCheck={false}
        onChange={(event) => setKey(event.target.value)}
        onBlur={commit}
        onKeyDown={keyHandler(() => setKey(booth.key))}
      />
    </div>
  );
};

const AddUserDialog = (props: {
  existing: string[];
  onCancel: () => void;
  onAdd: (email: string) => void;
}) => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    if (!EMAIL.test(address)) {
      setError('Enter a valid email address.');
    } else if (props.existing.includes(address)) {
      setError('That user is already in the list.');
    } else {
      props.onAdd(address);
    }
  };

  return (
    <TileDialog title="Add user" onCancel={props.onCancel}>
      <form className="adminDialogForm" onSubmit={submit} noValidate>
        <p className="tileDialogText">
          The user’s folder is created when you add their first device.
        </p>
        <label className="tileDialogLabel">
          Email address
          <input
            className="tileDialogInput"
            type="email"
            autoFocus
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        {error && (
          <p className="tileDialogError" role="alert">
            {error}
          </p>
        )}
        <div className="tileDialogButtons">
          <button
            type="button"
            className="button tileDialogButton"
            onClick={props.onCancel}
          >
            Cancel
          </button>
          <button type="submit" className="button tileDialogButton">
            Add user
          </button>
        </div>
      </form>
    </TileDialog>
  );
};

const AddDeviceDialog = (props: {
  email: string;
  onCancel: () => void;
  onAdd: (name: string, key: string) => Promise<void>;
}) => {
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setError('Enter a name for the device.');
    if (!key.trim()) return setError('Enter the device key.');
    setBusy(true);
    setError('');
    try {
      await props.onAdd(name.trim(), key.trim());
    } catch (err) {
      console.error('Could not add the device', err);
      setError('Couldn’t add the device. Please try again.');
      setBusy(false);
    }
  };

  return (
    <TileDialog title="Add device" onCancel={props.onCancel}>
      <form className="adminDialogForm" onSubmit={submit} noValidate>
        <p className="tileDialogText">For {props.email}.</p>
        <label className="tileDialogLabel">
          Device name
          <input
            className="tileDialogInput"
            autoFocus
            placeholder="e.g. Spray Booth 1"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="tileDialogLabel">
          Device key
          <input
            className="tileDialogInput"
            spellCheck={false}
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
        </label>
        {/* Where staff find the device's key. */}
        <p className="tileDialogNote">
          Navigate to{' '}
          <a
            href="https://iotguru.cloud/devices/"
            target="_blank"
            rel="noreferrer"
          >
            https://iotguru.cloud/devices/
          </a>
        </p>
        {error && (
          <p className="tileDialogError" role="alert">
            {error}
          </p>
        )}
        <div className="tileDialogButtons">
          <button
            type="button"
            className="button tileDialogButton"
            onClick={props.onCancel}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="button tileDialogButton"
            disabled={busy}
          >
            {busy ? 'Adding…' : 'Add device'}
          </button>
        </div>
      </form>
    </TileDialog>
  );
};

const ConfirmDialog = (props: {
  title: string;
  text: string;
  onCancel: () => void;
  onConfirm: () => void;
}) => (
  <TileDialog title={props.title} onCancel={props.onCancel}>
    <p className="tileDialogText">{props.text}</p>
    <div className="tileDialogButtons">
      <button
        type="button"
        className="button tileDialogButton"
        onClick={props.onCancel}
      >
        Cancel
      </button>
      <button
        type="button"
        className="button dangerButton tileDialogButton"
        onClick={props.onConfirm}
      >
        Delete
      </button>
    </div>
  </TileDialog>
);

export default AdminPage;
