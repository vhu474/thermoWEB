import { FieldDraft, fromDraft, toDraft } from './fieldDraft';

const url = 'https://iotguru.cloud/field/pChrcEl7tBGUUJ2w6joR8Q/temperature';

const draft = (overrides: Partial<FieldDraft> = {}): FieldDraft => ({
  url,
  label: 'Temperature',
  unit: '°C',
  ...overrides,
});

describe('toDraft', () => {
  it('shows a saved field', () => {
    expect(toDraft({ label: 'Gas', url })).toEqual({
      url,
      label: 'Gas',
      unit: '',
    });
  });

  it('starts a new field empty', () => {
    expect(toDraft()).toEqual({ url: '', label: '', unit: '' });
  });
});

describe('fromDraft', () => {
  it('turns the form into a field', () => {
    expect(fromDraft(draft())).toEqual({
      field: { label: 'Temperature', url, unit: '°C' },
    });
  });

  it('leaves out a blank unit', () => {
    expect(fromDraft(draft({ unit: ' ' }))).toEqual({
      field: { label: 'Temperature', url },
    });
  });

  it('trims a trailing slash from the URI', () => {
    const result = fromDraft(draft({ url: `${url}/` }));
    expect(result).toMatchObject({ field: { url } });
  });

  it.each([
    [{ url: 'https://example.com/temperature' }, /Field URI/],
    [{ url: 'https://iotguru.cloud/field/abc' }, /Field URI/],
    [{ label: '  ' }, /Field Name/],
  ])('rejects %o', (overrides, message) => {
    const result = fromDraft(draft(overrides));
    expect('error' in result && result.error).toMatch(message);
  });
});

describe('fromDraft with the device’s other fields', () => {
  const others = [{ label: 'Gas Flow', url }];

  it('refuses a name that would share a chart link with another field', () => {
    for (const label of ['Gas Flow', 'gas-flow', 'GASFLOW']) {
      expect(fromDraft(draft({ label }), others)).toEqual({
        error:
          'This device already has a field called Gas Flow. Choose a different name.',
      });
    }
  });

  it('accepts a different name', () => {
    expect('field' in fromDraft(draft({ label: 'Humidity' }), others)).toBe(
      true
    );
  });
});
