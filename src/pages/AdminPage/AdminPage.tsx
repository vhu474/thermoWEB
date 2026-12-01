// The admin (staff) page (/admin): a 1000 x 1000 tile. Staff pick a user,
// then one of that user's devices, then edit its fields.
// Everything is saved as the user's device files in /users/{email}/
// (src/storage/devices.ts). The pop-ups are in AdminDialogs.tsx.
// - Column 1: users, plus ADD USER (a user's folder only exists in Storage
//   once they have a device, so new users are kept here until then).
// - Column 2: the user's devices, plus ADD DEVICE (asks for a name).
// - Main panel: the device's name (editable) and Delete Device; its fields,
//   plus ADD FIELD (a pop-up asks for the URI, name and units); and the
//   selected field's URI, name and units, each saved as you leave its box,
//   with Delete Field. (Chart settings aren't stored: customers set them in
//   the client page's URL.)

import {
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
import {
  Device,
  DeviceField,
  deleteDevice,
  isAccessDenied,
  isStaffEmail,
  listUsers,
  loadDevices,
  newDeviceId,
  saveDevice,
} from '../../storage/devices';
import { FieldDraft, fromDraft, toDraft } from './fieldDraft';
import {
  AddDeviceDialog,
  AddFieldDialog,
  AddUserDialog,
  ConfirmDialog,
} from './AdminDialogs';
import { DeviceDetails } from './DeviceDetails';
import { createSaveQueue } from './saveQueue';
import deleteIcon from '../../assets/admin/delete.svg';

type Dialog =
  | { kind: 'addUser' }
  | { kind: 'addDevice' }
  | { kind: 'deleteDevice' }
  | { kind: 'addField' }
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
  const [devices, setDevices] = useState<Load<Device[]>>({ kind: 'loading' });
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [fieldIndex, setFieldIndex] = useState(0);
  const [draft, setDraft] = useState<FieldDraft>(toDraft());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const [attempt, setAttempt] = useState(0);

  // Signed out → login page. Not staff → the client page.
  useEffect(
    () =>
      onAuthStateChanged(props.auth, (currentUser) => {
        if (!currentUser) navigate('/');
        else if (!isStaffEmail(currentUser.email)) navigate('/devices');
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
    setDevices({ kind: 'loading' });
    loadDevices(storage, selectedUser)
      .then((value) => {
        if (!current) return;
        setDevices({ kind: 'ready', value });
        setDeviceId(value[0]?.id ?? null);
        setFieldIndex(0);
      })
      .catch((error) => {
        if (!current) return;
        console.error('Could not load devices', error);
        setDevices({ kind: isAccessDenied(error) ? 'denied' : 'error' });
      });
    return () => {
      current = false;
    };
  }, [selectedUser, storage, attempt]);

  const deviceList = devices.kind === 'ready' ? devices.value : [];
  const device = deviceList.find((b) => b.id === deviceId);
  const savedField = device?.fields[fieldIndex];

  // The latest devices, for saves that run after other saves (see updateDevice).
  const devicesRef = useRef<Device[]>([]);
  devicesRef.current = deviceList;
  const saveQueue = useRef(createSaveQueue());

  // Fill the editor only when a different field is opened, so a save
  // finishing never wipes what's being typed in the next box. `reopen`
  // forces a refill, e.g. after a field is added or deleted.
  // Done while rendering, not in an effect, so the boxes are never shown
  // empty for a moment before they fill.
  const [reopen, setReopen] = useState(0);
  const openKey = JSON.stringify([
    selectedUser,
    deviceId,
    fieldIndex,
    reopen,
    devices.kind,
  ]);
  const [draftFor, setDraftFor] = useState<string | null>(null);
  if (draftFor !== openKey) {
    setDraftFor(openKey);
    setDraft(toDraft(savedField));
  }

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

  /** Puts a saved device in the list (adding it if it's new). */
  const putDevice = (updated: Device) => {
    const list = devicesRef.current;
    devicesRef.current = list.some((b) => b.id === updated.id)
      ? list.map((b) => (b.id === updated.id ? updated : b))
      : [...list, updated];
    setDevices({ kind: 'ready', value: devicesRef.current });
  };

  /**
   * Saves a change to a device. Saves run one at a time, each applied to the
   * device as the previous save left it, so quick edits in a row (e.g. the
   * device name, then a field) can't overwrite each other.
   */
  const updateDevice = (id: string, change: (current: Device) => Device) => {
    const email = selectedUser;
    return saveQueue.current.run(async () => {
      const current = devicesRef.current.find((b) => b.id === id);
      if (!current || !email) return undefined;
      const updated = change(current);
      await saveDevice(storage, email, updated);
      putDevice(updated);
      return updated;
    });
  };

  const selectUser = (email: string) => {
    if (email === selectedUser) return;
    setSelectedUser(email);
    setDeviceId(null);
    setNotice(undefined);
  };

  const selectDevice = (id: string) => {
    setDeviceId(id);
    setFieldIndex(0);
    setNotice(undefined);
  };

  const selectField = (index: number) => {
    setFieldIndex(index);
    setNotice(undefined);
  };

  /** Adds the field from the ADD FIELD pop-up and opens it. Throws if the
   *  save fails, so the pop-up can say so and stay open. */
  const handleAddField = async (field: DeviceField) => {
    if (!device) return;
    let addedAt = 0;
    await updateDevice(device.id, (b) => {
      addedAt = b.fields.length;
      return { ...b, fields: [...b.fields, field] };
    });
    setDialog(null);
    setFieldIndex(addedAt);
    setReopen((n) => n + 1);
    setNotice({ text: 'Field added.' });
  };

  /**
   * Saves the open field when you leave one of its boxes (or press Enter).
   * Nothing is saved if nothing changed; if a value is wrong, it says what
   * and keeps what was typed so it can be fixed.
   */
  const commitField = (current: FieldDraft = draft) => {
    if (!device) return;
    const result = fromDraft(
      current,
      device.fields.filter((_, i) => i !== fieldIndex)
    );
    if ('error' in result) {
      setNotice({ text: result.error, error: true });
      return;
    }
    const field = result.field;
    if (JSON.stringify(field) === JSON.stringify(savedField)) {
      // Unchanged; clear any earlier complaint about this field.
      if (notice?.error) setNotice(undefined);
      return;
    }
    const index = fieldIndex;
    run(async () => {
      await updateDevice(device.id, (b) => ({
        ...b,
        fields: b.fields.map((f, i) => (i === index ? field : f)),
      }));
      setNotice({ text: 'Field saved.' });
    }, 'Couldn’t save the field. Please try again.');
  };

  /** Escape puts a box back to its saved value. */
  const revertField = (key: keyof FieldDraft) =>
    setDraft((d) => ({ ...d, [key]: toDraft(savedField)[key] }));

  /** Saves a corrected device name (DeviceDetails checks it). */
  const handleSaveDevice = (name: string) => {
    if (!device) return;
    run(async () => {
      await updateDevice(device.id, (b) => ({ ...b, name }));
      setNotice({ text: 'Device saved.' });
    }, 'Couldn’t save the device. Please try again.');
  };

  const handleDeleteField = () => {
    if (!device) return;
    setDialog(null);
    setNotice(undefined);
    const index = fieldIndex;
    run(async () => {
      await updateDevice(device.id, (b) => ({
        ...b,
        fields: b.fields.filter((_, i) => i !== index),
      }));
      setFieldIndex(0);
      setReopen((n) => n + 1);
    }, 'Couldn’t delete the field. Please try again.');
  };

  const handleDeleteDevice = () => {
    if (!device || !selectedUser) return;
    setDialog(null);
    const email = selectedUser;
    const id = device.id;
    run(async () => {
      // After any saves still running, so none of them re-creates the file.
      await saveQueue.current.run(() => deleteDevice(storage, email, id));
      const rest = devicesRef.current.filter((b) => b.id !== id);
      devicesRef.current = rest;
      setDevices({ kind: 'ready', value: rest });
      setDeviceId(rest[0]?.id ?? null);
      setFieldIndex(0);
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
    if (devices.kind === 'loading') return message('Loading devices…');
    if (devices.kind === 'denied')
      return message('Your account doesn’t have access to these devices.');
    if (devices.kind === 'error') return retry('the devices');
    if (!device) return message('No devices yet. Add one to get started.');

    const hasField = !!savedField;

    return (
      <div className="adminPanel">
        <nav className="tabColumn fieldTabs" aria-label="Fields">
          {device.fields.map((f, index) => (
            <button
              key={`${index}:${f.label}`}
              type="button"
              className="tabButton"
              aria-pressed={index === fieldIndex}
              onClick={() => selectField(index)}
            >
              {f.label}
            </button>
          ))}
          <button
            type="button"
            className="tabButton"
            aria-pressed={false}
            onClick={() => {
              setNotice(undefined);
              setDialog({ kind: 'addField' });
            }}
          >
            ADD FIELD
          </button>
        </nav>

        <section className="fieldEditor" aria-label="Device and field settings">
          <div className="deviceInfo">
            <DeviceDetails
              key={device.id}
              device={device}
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
                  className={`editorNotice${
                    notice.error ? ' editorError' : ''
                  }`}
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
                  onClick={() => setDialog({ kind: 'deleteField' })}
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
                  className={`editorNotice${
                    notice.error ? ' editorError' : ''
                  }`}
                  role={notice.error ? 'alert' : 'status'}
                >
                  {notice.text}
                </p>
              )}
              {message(
                'This device has no fields yet. Add one to get started.'
              )}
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
        {deviceList.map((b) => (
          <button
            key={b.id}
            type="button"
            className="tabButton"
            aria-pressed={b.id === deviceId}
            onClick={() => selectDevice(b.id)}
          >
            {b.name}
          </button>
        ))}
        {selectedUser && devices.kind === 'ready' && (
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
          onAdd={async (name) => {
            const created: Device = { id: newDeviceId(), name, fields: [] };
            await saveDevice(storage, selectedUser, created);
            putDevice(created);
            setDialog(null);
            selectDevice(created.id);
          }}
        />
      )}

      {dialog?.kind === 'addField' && device && (
        <AddFieldDialog
          device={device.name}
          fields={device.fields}
          onCancel={() => setDialog(null)}
          onAdd={handleAddField}
        />
      )}

      {dialog?.kind === 'deleteDevice' && device && (
        <ConfirmDialog
          title={`Delete ${device.name}?`}
          text={`This removes the device and all its fields from ${selectedUser}. This can’t be undone.`}
          onCancel={() => setDialog(null)}
          onConfirm={handleDeleteDevice}
        />
      )}

      {dialog?.kind === 'deleteField' && savedField && (
        <ConfirmDialog
          title={`Delete ${savedField.label}?`}
          text={`This removes the field from ${device?.name}. This can’t be undone.`}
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

export default AdminPage;
