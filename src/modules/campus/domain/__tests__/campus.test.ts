import {
  CAMPI,
  campusOf,
  campusOfSubject,
  classCampus,
  guessCampus,
  isCampusId,
  movedCampus,
} from '../campus';

/** O 1º período de um curso de cada campus, do ementário público (31/10/2026). */
const FIRST_TERM = {
  maracana: ['IBRAG07-14098', 'IBRAG15-14116', 'IBRAG05-14113', 'FCM08-14013'],
  'sao-goncalo': ['FFP04-09757', 'FFP04-09758', 'FFP01-09755', 'FFP06-09756'],
  'zona-oeste': ['FCBS02-15099', 'FCBS02-15094', 'FCEE01-14779'],
  resende: ['FAT01-12825', 'FAT01-12831', 'FAT03-12869', 'FAT04-12898'],
  caxias: ['FEBF07-15370', 'FEBF06-15368', 'FEBF06-15367'],
  'nova-friburgo': ['IPRJ01-07575', 'IPRJ03-10809', 'IPRJ03-07656'],
  'cabo-frio': ['IBRAG17-15532', 'IBRAG17-15533', 'FCM14-15535'],
  petropolis: ['ESDI04-14179', 'ESDI04-14181', 'ESDI04-14190'],
  lapa: ['ESDI02-13891', 'ESDI03-13933', 'ESDI01-13879'],
} as const;

it('lists the nine campuses, Maracanã first', () => {
  expect(CAMPI.map(campus => campus.name)).toEqual([
    'Maracanã',
    'São Gonçalo',
    'Zona Oeste',
    'Resende',
    'Duque de Caxias',
    'Nova Friburgo',
    'Cabo Frio',
    'Petrópolis',
    'Lapa',
  ]);
  expect(campusOf('sao-goncalo').at).toBe('em São Gonçalo');
  expect(isCampusId('lapa')).toBe(true);
  expect(isCampusId('teresopolis')).toBe(false);
  expect(isCampusId(undefined)).toBe(false);
});

it.each(CAMPI.map(({ id }) => id))('finds %s by the subject codes', id => {
  for (const code of FIRST_TERM[id]) expect(campusOfSubject(code)).toBe(id);
  expect(guessCampus(FIRST_TERM[id])).toBe(id);
});

it('tells Cabo Frio from Maracanã by the department, not by the unit', () => {
  // Geografia: a mesma sigla nos dois
  expect(campusOfSubject('IGEOG04-17275')).toBe('cabo-frio');
  expect(campusOfSubject('IGEOG05-17069')).toBe('cabo-frio');
  expect(campusOfSubject('IGEOG01-01234')).toBe('maracana');
  // e o portal escreve o código com espaços
  expect(campusOfSubject(' fcm14 - 15535')).toBe('cabo-frio');
  expect(campusOfSubject('FCM01-14013')).toBe('maracana');
  // FAT é Resende; FAF, a Administração do Maracanã
  expect(campusOfSubject('FAF03-10324')).toBe('maracana');
  expect(campusOfSubject(null)).toBe('maracana');
});

it('guesses the campus with more subjects, counting each one once', () => {
  // a aula de três dias na semana conta uma vez só
  expect(
    guessCampus(['IME01-1', 'IME01-1', 'IME01-1', 'FFP04-1', 'FFP04-2']),
  ).toBe('sao-goncalo');
  expect(guessCampus(['IME01-1', 'FFP04-1'])).toBeNull();
  expect(guessCampus([])).toBeNull();
  expect(guessCampus([''])).toBeNull();
});

it('only says the student moved with the whole term in another place', () => {
  const caxias = ['FEBF07-1', 'FEBF06-2'];
  expect(movedCampus(caxias, 'sao-goncalo')).toBe('caxias');
  expect(movedCampus(caxias, 'caxias')).toBeNull();
  // uma disciplina ainda no campus de antes
  expect(movedCampus([...caxias, 'FFP04-1'], 'sao-goncalo')).toBeNull();
  // uma eletiva sozinha não é uma mudança
  expect(movedCampus(['FEBF07-1'], 'sao-goncalo')).toBeNull();
  expect(movedCampus([], 'sao-goncalo')).toBeNull();
});

it.each([
  ['Sala 107 (Prédio da FEBF - Caxias)', 'FFP04-1', 'caxias'],
  ['Sala 12 - São Gonçalo', 'IME01-1', 'sao-goncalo'],
  ['Pav. João Lira Filho, sala 6019 B', 'FFP04-1', 'maracana'],
  ['Pav. João Lyra Filho, sala 6019 B', 'FFP04-1', 'maracana'],
  ['Lab. 2 (IPRJ)', '', 'nova-friburgo'],
  ['Campus Zona Oeste', '', 'zona-oeste'],
  // sem o nome de um lugar, vale o código
  ['Sala 12', 'FFP04-1', 'sao-goncalo'],
  ['Sala 12', 'IME01-1', 'maracana'],
  ['', 'FAT01-1', 'resende'],
])('places "%s" of %s in %s', (location, subject, campus) => {
  expect(classCampus(location, subject)).toBe(campus);
});
