import { mapCampusOf, parseLocation } from '../parseLocation';
import { SAO_GONCALO_ROOMS, searchRooms } from '../saoGoncalo';

const FFP = 'FFP04-09760';
const spotOf = (text: string) => {
  const result = parseLocation(text, FFP);
  return result.kind === 'elsewhere' ? result.spot : undefined;
};

describe('the building of a class at São Gonçalo', () => {
  it.each([
    ['Sala 178', 'ffp-bloco-a', 'Térreo · Bloco A'],
    ['Sala 178 (FFP - São Gonçalo)', 'ffp-bloco-a', 'Térreo · Bloco A'],
    ['Sala 207 A', 'ffp-bloco-a', 'Bloco A'],
    // aqui a letra é da sala, e não do bloco
    ['Sala 502-B', 'ffp-bloco-c', 'Bloco C'],
    ['305b', 'ffp-bloco-b', 'Bloco B'],
    // com o bloco no lugar da letra, como no Maracanã
    ['Sala 509 C', 'ffp-bloco-c', 'Bloco C'],
  ])('knows %s by a page of UERJ', (text, place, label) => {
    expect(spotOf(text)).toEqual({ place, label });
  });

  it.each([
    ['Sala 12 - Bloco B', 'ffp-bloco-b', 'Bloco B'],
    ['Bl. A, sala 12', 'ffp-bloco-a', 'Bloco A'],
    // a página diz Bloco A, mas quem escreveu pode saber de uma mudança
    ['Sala 178 Bloco C', 'ffp-bloco-c', 'Bloco C'],
    ['Auditório', 'ffp-auditorio', 'Auditório'],
    ['Biblioteca', 'ffp-biblioteca', 'Biblioteca'],
    ['NUPEC, sala 3', 'ffp-nupec', 'NUPEC'],
  ])('takes the building written in %s', (text, place, label) => {
    expect(spotOf(text)).toEqual({ place, label });
  });

  it.each([
    'Sala 12',
    // sem a letra, ou com outra, nenhuma página diz o bloco
    'Sala 502',
    'Sala 509 B',
    'Sala 1780',
    'LAB 178B2',
    'Auditório 2',
    'Laboratório de Biologia',
    'Sala 12 do bloco novo',
  ])('does not guess the building of %s', text => {
    expect(spotOf(text)).toBeUndefined();
  });

  it('only reads the rooms of São Gonçalo there', () => {
    expect(parseLocation('Sala 178', 'FEBF07-1')).not.toHaveProperty('spot');
    expect(parseLocation('Sala 178 (FFP)')).toHaveProperty('spot');
  });
});

describe('the map that shows a class', () => {
  it.each([
    ['Sala 178', FFP, 'sao-goncalo'],
    ['Sala 12', FFP, null],
    // o segundo local é o que o mapa conhece
    ['Sala 12 (FFP) / Sala 178 (FFP)', FFP, 'sao-goncalo'],
    // a eletiva de quem é da FFP, dada no Maracanã
    ['Sala 6019 B (Pav. João Lira Filho)', FFP, 'maracana'],
    ['LEE 09', 'IME04-1', 'maracana'],
    ['Sala 107 (Prédio da FEBF - Caxias)', 'FEBF07-1', null],
    ['Sala 911FT (Ed. Fonseca Teles)', 'IME04-1', null],
    ['AVA', FFP, null],
    [undefined, FFP, null],
  ])('of %s in %s is %s', (location, subject, campus) => {
    expect(mapCampusOf(location, subject)).toBe(campus);
  });
});

describe('searching a room of São Gonçalo', () => {
  const codes = (query: string) => searchRooms(query).map(({ code }) => code);

  it('completes the number, with or without the word and the space', () => {
    expect(codes('5')).toEqual(['502 B', '509', '511']);
    expect(codes('Sala 17')).toEqual(['178']);
    expect(codes('207a')).toEqual(['207 A']);
    expect(codes('207-A')).toEqual(['207 A']);
  });

  it('finds nothing before a number', () => {
    for (const query of ['', '  ', 'sala', 'bloco', '9'])
      expect(codes(query)).toEqual([]);
  });

  it('says the page behind each room', () => {
    for (const { source } of SAO_GONCALO_ROOMS)
      expect(source.url).toMatch(
        /^https:\/\/(www\.)?((ffp\.)?uerj\.br|ppgedu\.org)\//,
      );
  });
});
