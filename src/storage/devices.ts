// A user's devices: one JSON file per device ("device file") in
// /users/{email in lowercase}/.
// Customers can only read their own folder; staff can read and write all of
// them (storage.rules). See docs/requirements.md.
//
// Example device file:
// {
//   "name": "Device 1",
//   "fields": [
//     { "label": "Temperature", "unit": "°C",
//       "url": "https://iotguru.cloud/field/pChrcEl7tBGUUJ2w6joR8Q/temperature" }
//   ]
// }
//
// Reading a field's values needs only its URL, and the field must be public
// (src/iotguru/measurements.ts). Chart settings (Y scale, line width and
// colour) aren't stored: customers set them in the page's URL
// (src/pages/DevicesPage/plotSettings.ts). Older files may still have them;
// they're ignored, and dropped the next time staff save the device.

import {
  FirebaseStorage,
  StorageError,
  deleteObject,
  getBytes,
  listAll,
  ref,
  uploadString,
} from 'firebase/storage';

export type DeviceField = {
  /** The field's name, shown on its tab. */
  label: string;
  /** The IoT GURU field page, e.g. https://iotguru.cloud/field/{node}/{field}. */
  url: string;
  unit?: string;
};

export type Device = {
  /** The file name, e.g. 'device-1.json'. Unique within the user's folder. */
  id: string;
  name: string;
  fields: DeviceField[];
};

/** True for an @thermoflo.co.nz address (staff). For display and routing
 *  only: what each account may read or write is decided by storage.rules. */
export const isStaffEmail = (email?: string | null) =>
  !!email && /@thermoflo\.co\.nz$/i.test(email);

/** A field's key in chart links (its plot settings in the URL), from its
 *  name: letters and digits only, e.g. 'Gas Flow' → 'gasflow'. Two fields of
 *  one device must not share a key (fieldDraft.ts checks this). */
export const fieldSlug = (label: string) =>
  label.toLowerCase().replace(/[^a-z0-9]/g, '') || 'field';

/** The folder holding a user's device files. */
export const userFolder = (email: string) => `users/${email.toLowerCase()}`;

/** True when the security rules refused this account. */
export const isAccessDenied = (error: unknown) =>
  (error as StorageError)?.code === 'storage/unauthorized';

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/**
 * A unit as it should read: a bare "C" or "F" (or "deg C", or a lookalike
 * ring such as "˚C") gets a proper degree sign, as "°C" or "°F", since the
 * ° is awkward to type. Anything else is kept as typed, trimmed.
 */
export const normaliseUnit = (unit: string) => {
  const match = unit.trim().match(/^(?:deg(?:rees?)?\s*|[°˚º]\s*)?([cf])$/i);
  return match ? `°${match[1].toUpperCase()}` : unit.trim();
};

const parseField = (field: unknown): DeviceField | null => {
  if (typeof field !== 'object' || field === null) return null;
  const { label, url, unit } = field as Record<string, unknown>;
  if (!isText(label) || !isText(url)) return null;
  return { label, url, ...(isText(unit) ? { unit: normaliseUnit(unit) } : {}) };
};

/** Checks one device file's contents. Returns null if it isn't usable. */
export const parseDevice = (id: string, data: unknown): Device | null => {
  if (typeof data !== 'object' || data === null) return null;
  const { name, fields } = data as Record<string, unknown>;
  if (!isText(name) || !Array.isArray(fields)) return null;

  const parsedFields = fields.flatMap((field) => {
    const parsed = parseField(field);
    return parsed ? [parsed] : [];
  });

  return { id, name, fields: parsedFields };
};

const byName = (a: Device, b: Device) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });

/**
 * Lists and reads every device file in the user's folder, sorted by device name.
 * A user with no folder yet simply has no devices. Files that aren't valid
 * device JSON are skipped (and logged) so one bad file can't hide the rest.
 */
export const loadDevices = async (
  storage: FirebaseStorage,
  email: string
): Promise<Device[]> => {
  const { items } = await listAll(ref(storage, userFolder(email)));

  const devices = await Promise.all(
    items
      .filter((item) => item.name.toLowerCase().endsWith('.json'))
      .map(async (item) => {
        try {
          const text = new TextDecoder().decode(await getBytes(item));
          const device = parseDevice(item.name, JSON.parse(text));
          if (!device)
            console.warn(`Skipping ${item.fullPath}: not a device file`);
          return device;
        } catch (error) {
          // Access problems apply to the whole folder, so report those.
          if (isAccessDenied(error)) throw error;
          console.warn(`Skipping ${item.fullPath}:`, error);
          return null;
        }
      })
  );

  return devices
    .filter((device): device is Device => device !== null)
    .sort(byName);
};

/** Staff only: the emails that have a folder (i.e. at least one device). */
export const listUsers = async (storage: FirebaseStorage) => {
  const { prefixes } = await listAll(ref(storage, 'users'));
  return prefixes.map((prefix) => prefix.name).sort();
};

/** A file name for a new device that won't clash with existing ones. */
export const newDeviceId = () => `device-${Date.now()}.json`;

/** Staff only: writes (creates or replaces) a device's file. */
export const saveDevice = async (
  storage: FirebaseStorage,
  email: string,
  device: Device
) => {
  const { id, ...contents } = device;
  await uploadString(
    ref(storage, `${userFolder(email)}/${id}`),
    JSON.stringify(contents, null, 2),
    'raw',
    { contentType: 'application/json' }
  );
};

/** Staff only: deletes a device's file. */
export const deleteDevice = (
  storage: FirebaseStorage,
  email: string,
  deviceId: string
) => deleteObject(ref(storage, `${userFolder(email)}/${deviceId}`));
