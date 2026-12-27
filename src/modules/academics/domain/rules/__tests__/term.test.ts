import { classCity, hasClassesOn, termOf, type AcademicTerm } from '../term';

const term = (overrides: Partial<AcademicTerm> = {}): AcademicTerm => ({
  period: '2026.2',
  from: '2026-11-18',
  until: '2027-04-17',
  breaks: [],
  ...overrides,
});

it.each([
  ['Sala 5.098/F (Pav. João Lira Filho)', 'Rio de Janeiro'],
  ['Sala 12 (Prédio da FEBF - Caxias)', 'Duque de Caxias'],
  ['Sala 3 (FFP - São Gonçalo)', 'São Gonçalo'],
  ['Sala 101 (Campus Regional de Resende)', 'Resende'],
  ['Sala 2 (IPRJ - Nova Friburgo)', 'Nova Friburgo'],
  ['Ateliê (Petrópolis)', 'Petrópolis'],
  ['Não informado', 'Rio de Janeiro'],
  [null, 'Rio de Janeiro'],
])('reads the city of %s', (location, city) => {
  expect(classCity(location)).toBe(city);
});

describe('termOf', () => {
  const next = term({
    period: '2027.1',
    from: '2027-05-10',
    until: '2027-09-11',
  });

  it('finds the dates of the student period, and nothing for another one', () => {
    expect(termOf([next, term()], '2026.2', '2027-01-05')).toEqual(term());
    expect(termOf([next], '2026.2', '2027-01-05')).toBeNull();
    expect(termOf([], '2026.2', '2027-01-05')).toBeNull();
  });

  it('takes the first unfinished term when the portal does not say the period', () => {
    const terms = [next, term()];
    expect(termOf(terms, 'current', '2027-04-17')?.period).toBe('2026.2');
    expect(termOf(terms, 'current', '2027-04-18')?.period).toBe('2027.1');
    expect(termOf(terms, 'current', '2027-09-12')).toBeNull();
    // a lista do aviso remoto fica como veio
    expect(terms[0]).toBe(next);
  });
});

it('knows the days without classes, and the holidays of a single city', () => {
  const span = term({
    breaks: [
      { from: '2026-12-23', until: '2027-01-18' },
      { from: '2027-01-20', until: '2027-01-20', city: 'Rio de Janeiro' },
    ],
  });
  const on = (date: string, city = 'Rio de Janeiro') =>
    hasClassesOn(span, date, city);
  expect(on('2026-11-17')).toBe(false);
  expect(on('2026-11-18')).toBe(true);
  expect(on('2026-12-22')).toBe(true);
  expect(on('2026-12-23')).toBe(false);
  expect(on('2027-01-18')).toBe(false);
  expect(on('2027-01-19')).toBe(true);
  expect(on('2027-01-20')).toBe(false);
  expect(on('2027-01-20', 'São Gonçalo')).toBe(true);
  expect(on('2027-04-17')).toBe(true);
  expect(on('2027-04-18')).toBe(false);
});
