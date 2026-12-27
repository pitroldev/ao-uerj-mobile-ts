import { normalizeLocation } from './parseLocation';
import type { Place } from './types';

/**
 * Os lugares com todas as palavras digitadas no nome, no detalhe ou nos
 * apelidos; `categories` vazia vale por todas.
 */
export function searchPlaces<T extends Place>(
  places: readonly T[],
  query: string,
  categories: readonly string[] = [],
): T[] {
  const words = normalizeLocation(query).split(/\s+/).filter(Boolean);
  return places.filter(place => {
    if (categories.length && !categories.includes(place.category)) return false;
    const haystack = normalizeLocation(
      [place.name, place.subtitle, place.aliases].join(' '),
    );
    return words.every(word => haystack.includes(word));
  });
}
