import type { CampusSpot, Source } from './types';

/*
 * As salas de São Gonçalo (a FFP). Não há planta nem regra publicada para os
 * números, e o portal quase sempre escreve só a sala. O app só diz o prédio
 * quando o próprio texto diz ou quando uma página da UERJ cita a sala com o
 * bloco. As outras ficam sem mapa, sem palpite.
 */

/** Os prédios pelo `id` do atlas (scripts/campus-map/data/sao-goncalo.json). */
const BUILDINGS = {
  'ffp-bloco-a': 'Bloco A',
  'ffp-bloco-b': 'Bloco B',
  'ffp-bloco-c': 'Bloco C',
  'ffp-auditorio': 'Auditório',
  'ffp-biblioteca': 'Biblioteca',
  'ffp-nupec': 'NUPEC',
} as const;
type BuildingId = keyof typeof BUILDINGS;

export type KnownRoom = CampusSpot & {
  /** Como o app escreve: "178", "502 B". */
  code: string;
  /** A página que diz o bloco. */
  source: Source;
};

const known = (
  place: BuildingId,
  codes: readonly string[],
  source: Source,
  floor?: string,
): KnownRoom[] =>
  codes.map(code => ({
    code,
    place,
    label: [floor, BUILDINGS[place]].filter(Boolean).join(' · '),
    source,
  }));

const GROUPS: Source = {
  title: 'PPGEDU · salas 305 B e 502 B',
  url: 'https://ppgedu.org/grupos-de-pesquisa/',
};

/** As páginas foram lidas em 27/12/2026. */
export const SAO_GONCALO_ROOMS: readonly KnownRoom[] = [
  ...known(
    'ffp-bloco-a',
    ['178', '180', '181'],
    {
      title: 'FFP · salas 178, 180 e 181',
      url: 'https://www.ffp.uerj.br/ena-2026-acesso-ao-profmat-ffp-uerj',
    },
    'Térreo',
  ),
  ...known('ffp-bloco-a', ['207 A'], {
    title: 'FFP · sala 207 A',
    url: 'https://www.ffp.uerj.br/informatica',
  }),
  ...known('ffp-bloco-b', ['305 B'], GROUPS),
  ...known('ffp-bloco-c', ['502 B'], GROUPS),
  ...known('ffp-bloco-c', ['509'], {
    title: 'PPGEDU · sala 509',
    url: 'https://ppgedu.org/iv-encontro-de-historia-da-educacao-do-estado-do-rio-de-janeiro/',
  }),
  ...known('ffp-bloco-c', ['511'], {
    title: 'UERJ · sala 511',
    url: 'https://www.uerj.br/agenda/aula-na-ffp-aborda-desafios-no-cotidiano-escolar/',
  }),
];

/** "Sala 502-b" → "502b": só o que identifica a sala. */
const roomKey = (text: string) =>
  text
    .toLowerCase()
    .replace(/^\s*salas?\b/, '')
    .replace(/[\s.-]+/g, '');

/** As salas que começam com o que foi digitado, na ordem da lista. */
export function searchRooms(query: string): KnownRoom[] {
  const typed = roomKey(query);
  return typed
    ? SAO_GONCALO_ROOMS.filter(({ code }) => roomKey(code).startsWith(typed))
    : [];
}

/**
 * A sala da lista citada no texto. A letra depois do número é parte dele
 * ("502 B" fica no Bloco C) ou o bloco, como no Maracanã ("509 C").
 */
function knownRoom(text: string): KnownRoom | undefined {
  const match = /(?:^|[^a-z\d])(\d{2,3})\s*-?\s*([a-z])?(?![a-z\d])/.exec(text);
  if (!match) return undefined;
  const [, number, letter = ''] = match;
  return SAO_GONCALO_ROOMS.find(({ code, place }) =>
    [roomKey(code), `${roomKey(code)}${place.at(-1)}`].includes(
      `${number}${letter}`,
    ),
  );
}

/** Um prédio com nome próprio, no começo do texto ("Auditório"). */
const NAMED: readonly [RegExp, BuildingId][] = [
  // com número ("Auditório 2") pode ser outro
  [/^auditorio\b(?!.*\d)/, 'ffp-auditorio'],
  [/^biblioteca\b/, 'ffp-biblioteca'],
  [/^nupec\b/, 'ffp-nupec'],
];

/**
 * O prédio de uma aula de São Gonçalo; `text` vem sem acento nem maiúscula. O
 * bloco escrito manda na lista de salas, e o nome do prédio vem por último.
 */
export function saoGoncaloSpot(text: string): CampusSpot | undefined {
  // o parêntese diz o campus ("(FFP - São Gonçalo)"), não a sala
  const plain = text.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  const block = /\bbl(?:oco|\.)?\s*([abc])\b/.exec(text);
  const written = block ? (`ffp-bloco-${block[1]}` as BuildingId) : undefined;
  const room = knownRoom(plain);
  if (room && (!written || written === room.place))
    return { place: room.place, label: room.label };
  const place = written ?? NAMED.find(([pattern]) => pattern.test(plain))?.[1];
  return place && { place, label: BUILDINGS[place] };
}
