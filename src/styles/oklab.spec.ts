import { hexToOklab } from './oklab';

const close = (actual: number[], expected: number[]) =>
  actual.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 3));

it('converts black, white and grey to neutral lightness', () => {
  close(hexToOklab('#000000'), [0, 0, 0]);
  close(hexToOklab('#ffffff'), [1, 0, 0]);
  const [, a, b] = hexToOklab('#777777');
  close([a, b], [0, 0]);
});

it('matches Björn Ottosson’s published values for pure red', () => {
  close(hexToOklab('#ff0000'), [0.628, 0.2249, 0.1258]);
});

it('accepts a hex colour without # and in capitals', () => {
  expect(hexToOklab('6E090A')).toEqual(hexToOklab('#6e090a'));
});

it('rejects anything that is not a 6-digit hex colour', () => {
  expect(() => hexToOklab('red')).toThrow('Not a hex colour');
  expect(() => hexToOklab('#fff')).toThrow('Not a hex colour');
});
