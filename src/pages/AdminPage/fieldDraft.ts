// The field editor's form values, as typed, and turning them back into a
// BoothField. Kept apart from the page so the rules are easy to test.

import type { BoothField } from '../../storage/booths';

export type FieldDraft = {
  url: string;
  label: string;
  unit: string;
  ymin: string;
  ymax: string;
  lineWidth: string;
  lineColor: string;
};

/** The form for an existing field, or a new one's starting values. */
export const toDraft = (field?: BoothField, newIndex = 1): FieldDraft =>
  field
    ? {
        url: field.url,
        label: field.label,
        unit: field.unit ?? '',
        ymin: field.ymin?.toString() ?? '',
        ymax: field.ymax?.toString() ?? '',
        lineWidth: field.lineWidth !== undefined ? `${field.lineWidth}px` : '',
        lineColor: field.lineColor ?? '',
      }
    : {
        url: '',
        label: `Field ${newIndex}`,
        unit: '',
        ymin: '0',
        ymax: '100',
        lineWidth: '2px',
        lineColor: '#EE2D30',
      };

const FIELD_URL = /^https:\/\/iotguru\.cloud\/field\/[^/\s]+\/[^/\s]+\/?$/;
const COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** '', or a number (with an optional "px" for the line width). */
const parseNumber = (text: string, px = false) => {
  const trimmed = text.trim().replace(px ? /px$/i : /$^/, '').trim();
  if (trimmed === '') return undefined;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : NaN;
};

/** Checks the form. Returns the field to save, or a message saying what's wrong. */
export const fromDraft = (
  draft: FieldDraft
): { field: BoothField } | { error: string } => {
  const url = draft.url.trim();
  const label = draft.label.trim();
  const unit = draft.unit.trim();
  const lineColor = draft.lineColor.trim();
  const ymin = parseNumber(draft.ymin);
  const ymax = parseNumber(draft.ymax);
  const lineWidth = parseNumber(draft.lineWidth, true);

  if (!FIELD_URL.test(url)) {
    return {
      error:
        'Field URI must look like https://iotguru.cloud/field/{node}/{field}.',
    };
  }
  if (!label) return { error: 'Field Name is required.' };
  if (Number.isNaN(ymin) || Number.isNaN(ymax)) {
    return { error: 'Field Ymin and Ymax must be numbers.' };
  }
  if (ymin !== undefined && ymax !== undefined && ymin >= ymax) {
    return { error: 'Field Ymin must be less than Ymax.' };
  }
  if (lineWidth !== undefined && !(lineWidth > 0 && lineWidth <= 20)) {
    return { error: 'Field Line Width must be between 0 and 20px.' };
  }
  if (lineColor && !COLOR.test(lineColor)) {
    return { error: 'Field Line Color must be a hex colour like #EE2D30.' };
  }

  return {
    field: {
      label,
      url: url.replace(/\/$/, ''),
      ...(unit ? { unit } : {}),
      ...(ymin !== undefined ? { ymin } : {}),
      ...(ymax !== undefined ? { ymax } : {}),
      ...(lineWidth !== undefined ? { lineWidth } : {}),
      ...(lineColor ? { lineColor: lineColor.toUpperCase() } : {}),
    },
  };
};
