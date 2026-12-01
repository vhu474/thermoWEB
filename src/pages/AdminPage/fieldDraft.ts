// The field editor's form values, as typed, and turning them back into a
// DeviceField. Kept apart from the page so the rules are easy to test.

import { DeviceField, fieldSlug, normaliseUnit } from '../../storage/devices';

export type FieldDraft = {
  url: string;
  label: string;
  unit: string;
};

/** The form for an existing field, or an empty one for a new field. */
export const toDraft = (field?: DeviceField): FieldDraft => ({
  url: field?.url ?? '',
  label: field?.label ?? '',
  unit: field?.unit ?? '',
});

const FIELD_URL = /^https:\/\/iotguru\.cloud\/field\/[^/\s]+\/[^/\s]+\/?$/;

/**
 * Checks the form. Returns the field to save, or a message saying what's
 * wrong. `others` are the device's other fields: the name must differ from
 * theirs, ignoring case, spaces and punctuation, because the client page
 * finds a field (and its plot settings in the URL) by its name.
 */
export const fromDraft = (
  draft: FieldDraft,
  others: DeviceField[] = []
): { field: DeviceField } | { error: string } => {
  const url = draft.url.trim();
  const label = draft.label.trim();
  const unit = normaliseUnit(draft.unit);

  if (!FIELD_URL.test(url)) {
    return {
      error:
        'Field URI must look like https://iotguru.cloud/field/{node}/{field}.',
    };
  }
  if (!label) return { error: 'Field Name is required.' };
  const clash = others.find((f) => fieldSlug(f.label) === fieldSlug(label));
  if (clash) {
    return {
      error: `This device already has a field called ${clash.label}. Choose a different name.`,
    };
  }

  return {
    field: {
      label,
      url: url.replace(/\/$/, ''),
      ...(unit ? { unit } : {}),
    },
  };
};
