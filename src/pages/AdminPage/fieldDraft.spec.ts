import { FieldDraft, fromDraft, toDraft } from './fieldDraft';

const url = 'https://iotguru.cloud/field/pChrcEl7tBGUUJ2w6joR8Q/temperature';

const draft = (overrides: Partial<FieldDraft> = {}): FieldDraft => ({
  url,
  label: 'Temperature',
  unit: '°C',
  ymin: '0',
  ymax: '80',
  lineWidth: '2px',
  lineColor: '#ee2d30',
  ...overrides,
});

describe('toDraft', () => {
  it('shows a saved field, with px on the line width', () => {
    expect(
      toDraft({ label: 'Gas', url, ymin: -5, lineWidth: 1.5, lineColor: '#FFF' })
    ).toEqual({
      url,
      label: 'Gas',
      unit: '',
      ymin: '-5',
      ymax: '',
      lineWidth: '1.5px',
      lineColor: '#FFF',
    });
  });

  it('starts a new field with defaults', () => {
    expect(toDraft(undefined, 3)).toEqual({
      url: '',
      label: 'Field 3',
      unit: '',
      ymin: '0',
      ymax: '100',
      lineWidth: '2px',
      lineColor: '#EE2D30',
    });
  });
});

describe('fromDraft', () => {
  it('turns the form into a field', () => {
    expect(fromDraft(draft())).toEqual({
      field: {
        label: 'Temperature',
        url,
        unit: '°C',
        ymin: 0,
        ymax: 80,
        lineWidth: 2,
        lineColor: '#EE2D30',
      },
    });
  });

  it('leaves out optional settings that are blank', () => {
    expect(
      fromDraft(
        draft({ unit: ' ', ymin: '', ymax: '', lineWidth: '', lineColor: '' })
      )
    ).toEqual({ field: { label: 'Temperature', url } });
  });

  it('accepts a line width without px, and trims a trailing slash', () => {
    const result = fromDraft(draft({ lineWidth: '3', url: `${url}/` }));
    expect(result).toMatchObject({ field: { lineWidth: 3, url } });
  });

  it.each([
    [{ url: 'https://example.com/temperature' }, /Field URI/],
    [{ url: 'https://iotguru.cloud/field/abc' }, /Field URI/],
    [{ label: '  ' }, /Field Name/],
    [{ ymin: 'low' }, /numbers/],
    [{ ymin: '80', ymax: '0' }, /less than/],
    [{ lineWidth: '0' }, /Line Width/],
    [{ lineWidth: 'thick' }, /Line Width/],
    [{ lineColor: 'red' }, /Line Color/],
  ])('rejects %o', (overrides, message) => {
    const result = fromDraft(draft(overrides));
    expect('error' in result && result.error).toMatch(message);
  });
});
