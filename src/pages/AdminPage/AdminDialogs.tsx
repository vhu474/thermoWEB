// The admin page's pop-ups: ADD USER, ADD DEVICE, ADD FIELD, and the
// confirmation before a delete.

import { FormEvent, useState } from 'react';
import TileDialog from '../../components/PageTile/TileDialog';
import type { BoothField } from '../../storage/booths';
import { FieldDraft, fromDraft, toDraft } from './fieldDraft';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AddUserDialog = (props: {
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

export const AddDeviceDialog = (props: {
  email: string;
  onCancel: () => void;
  onAdd: (name: string) => Promise<void>;
}) => {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setError('Enter a name for the device.');
    setBusy(true);
    setError('');
    try {
      await props.onAdd(name.trim());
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

/** ADD FIELD: asks for the new field's URI, name and units. Nothing is
 *  saved until Add field is pressed and the values check out. */
export const AddFieldDialog = (props: {
  device: string;
  /** The device's fields, so the new one's name doesn't clash. */
  fields: BoothField[];
  onCancel: () => void;
  onAdd: (field: BoothField) => Promise<void>;
}) => {
  const [draft, setDraft] = useState<FieldDraft>(toDraft());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const change = (key: keyof FieldDraft, value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = fromDraft(draft, props.fields);
    if ('error' in result) return setError(result.error);
    setBusy(true);
    setError('');
    try {
      await props.onAdd(result.field);
    } catch (err) {
      console.error('Could not add the field', err);
      setError('Couldn’t add the field. Please try again.');
      setBusy(false);
    }
  };

  return (
    <TileDialog title="Add field" onCancel={props.onCancel}>
      <form className="adminDialogForm" onSubmit={submit} noValidate>
        <p className="tileDialogText">For {props.device}.</p>
        <label className="tileDialogLabel">
          Field URI
          <input
            className="tileDialogInput"
            autoFocus
            spellCheck={false}
            placeholder="https://iotguru.cloud/field/…"
            value={draft.url}
            onChange={(event) =>
              change('url', event.target.value.replace(/\s+/g, ''))
            }
          />
        </label>
        <label className="tileDialogLabel">
          Field name
          <input
            className="tileDialogInput"
            placeholder="e.g. Temperature"
            value={draft.label}
            onChange={(event) => change('label', event.target.value)}
          />
        </label>
        <label className="tileDialogLabel">
          Field units
          <input
            className="tileDialogInput"
            placeholder="e.g. °C (optional)"
            value={draft.unit}
            onChange={(event) => change('unit', event.target.value)}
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
          <button
            type="submit"
            className="button tileDialogButton"
            disabled={busy}
          >
            {busy ? 'Adding…' : 'Add field'}
          </button>
        </div>
      </form>
    </TileDialog>
  );
};

export const ConfirmDialog = (props: {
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
