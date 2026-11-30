// The field editor's form values, as typed, and turning them back into a
// BoothField. Kept apart from the page so the rules are easy to test.

import { BoothField, normaliseUnit } from '../../storage/booths';

export type FieldDraft = {
  url: string;
  label: string;
  unit: string;
};

/** The form for an existing field, or a new one's starting values. */
export const toDraft = (field?: BoothField, newIndex = 1): FieldDraft =>
  field
    ? {
        url: field.url,
        label: field.label,
        unit: field.unit ?? '',
      }
    : { url: '', label: `Field ${newIndex}`, unit: '' };

const FIELD_URL = /^https:\/\/iotguru\.cloud\/field\/[^/\s]+\/[^/\s]+\/?$/;

/** Checks the form. Returns the field to save, or a message saying what's wrong. */
export const fromDraft = (
  draft: FieldDraft
): { field: BoothField } | { error: string } => {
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

  return {
    field: {
      label,
      url: url.replace(/\/$/, ''),
      ...(unit ? { unit } : {}),
    },
  };
};
