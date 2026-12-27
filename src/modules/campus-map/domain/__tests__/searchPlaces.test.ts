import { searchPlaces } from '../searchPlaces';
import type { Place } from '../types';

const place = (
  id: string,
  category: string,
  subtitle = '',
  aliases = '',
): Place => ({
  id,
  name: id,
  category,
  subtitle,
  aliases,
  point: [0, 0],
  coordinate: [0, 0],
  sources: [],
});
const places = [
  place('Auditório', 'predios', '2 andares'),
  place('Portão', 'portoes', 'Rua Um · perto do Auditório'),
  place('Ponto da Rua Um', 'transporte', 'Ponto de ônibus', 'parada'),
];
const names = (query: string, categories?: string[]) =>
  searchPlaces(places, query, categories).map(({ name }) => name);

it('matches every word in the name, the detail or the aliases', () => {
  expect(names('auditorio')).toEqual(['Auditório', 'Portão']);
  expect(names('rua um PONTO')).toEqual(['Ponto da Rua Um']);
  expect(names('parada')).toEqual(['Ponto da Rua Um']);
  expect(names('auditorio parada')).toEqual([]);
});

it('keeps only the categories asked for', () => {
  expect(names('', ['portoes', 'transporte'])).toEqual([
    'Portão',
    'Ponto da Rua Um',
  ]);
  expect(names('auditorio', ['portoes'])).toEqual(['Portão']);
  expect(names('')).toHaveLength(3);
});
