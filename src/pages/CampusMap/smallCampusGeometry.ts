import type {
  Bounds,
  Point,
  SmallCampusAtlas,
} from '@root/modules/campus-map/domain/types';
import { perAtlas } from '@features/CampusMap/perAtlas';
import type { MapMark } from '@features/CampusMap/placeMarks';
import { lift, pathOf, silhouette } from '@features/CampusMap/relief';
import {
  reliefOf,
  shadowsOf,
  solidOf,
  type Scenery,
} from '@features/CampusMap/scenery';
import type { MapFrame } from './mapMotion';

/** Larguras das ruas, em metros. */
const MAIN_STREET = 12.5;
const SMALL_STREET = 6.5;
/** As fontes dizem quantos andares, e não a altura. */
const STOREY = 3.5;

/** O cenário de um campus pequeno: o atlas dele já vem no mapa do desenho. */
export const smallCampusGeometry = perAtlas(
  (atlas: SmallCampusAtlas): Scenery => {
    const solids = atlas.buildings.flatMap(({ id, ring, floors }) =>
      floors
        ? [
            solidOf(
              id,
              [ring],
              floors * STOREY,
              Array.from({ length: floors }, (_, i) => i * STOREY),
            ),
          ]
        : [],
    );
    const flats = atlas.buildings
      .filter(({ floors }) => !floors)
      .map(({ id, ring }) => ({ id, rings: [ring] }));
    const street = (wanted: boolean) =>
      atlas.streets
        .filter(({ main }) => main === wanted)
        .map(({ line }) => pathOf(line))
        .join('');
    return {
      ground: {
        rails: '',
        platforms: '',
        streets: [
          { width: SMALL_STREET, d: street(false) },
          { width: MAIN_STREET, d: street(true) },
        ],
        campus: pathOf(atlas.outline, true),
        paths: atlas.paths.map(points => pathOf(points)).join(''),
        footbridges: '',
        patios: '',
        water: '',
        paved: pathOf(atlas.parking, true) + pathOf(atlas.court, true),
        flat: flats.map(({ rings }) => pathOf(rings[0], true)).join(''),
      },
      shadow: shadowsOf(solids),
      neighbours: reliefOf('campus', solids),
      pavilion: [],
      solids,
      flats,
    };
  },
);

const heightOf = (atlas: SmallCampusAtlas, id: string) =>
  smallCampusGeometry(atlas).solids.find(solid => solid.id === id)?.height ?? 0;

const places = perAtlas((atlas: SmallCampusAtlas): MapMark[] =>
  atlas.places.map(({ id, name, letter, category, subtitle, point }) => ({
    id,
    point: lift(point, heightOf(atlas, id)),
    ...(letter
      ? { kind: 'letter', label: letter, name }
      : category === 'transporte'
        ? { kind: 'stop', label: name, name, icon: 'directions_bus' }
        : category === 'portoes'
          ? {
              kind: 'pin',
              label: name,
              // dois portões têm o mesmo nome: a rua e o vizinho dizem qual
              name: `${name}, ${subtitle}`,
              icon: 'door_front',
            }
          : {
              kind: 'building',
              label: name,
              name,
              icon: category === 'bibliotecas' ? 'menu_book' : undefined,
            }),
  })),
);

/** Os lugares do campus, com o escolhido em destaque. */
export const smallCampusMarks = (
  atlas: SmallCampusAtlas,
  selected?: string,
): MapMark[] =>
  places(atlas).map(mark =>
    mark.id === selected ? { ...mark, selected: true } : mark,
  );

/** O campus inteiro, com os portões. */
export const smallCampusOverview = perAtlas(
  (atlas: SmallCampusAtlas): Point[] => [
    ...atlas.outline,
    ...atlas.places
      .filter(({ category }) => category === 'portoes')
      .map(({ point }) => point),
  ],
);

/** Até onde se arrasta: 40 m além do campus e dos pontos de ônibus. */
export const smallCampusReach = perAtlas((atlas: SmallCampusAtlas): Bounds => {
  const points = [...atlas.outline, ...atlas.places.map(({ point }) => point)];
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  return [
    Math.min(...xs) - 40,
    Math.min(...ys) - 40,
    Math.max(...xs) + 40,
    Math.max(...ys) + 40,
  ];
});

/** O lugar escolhido, com os blocos à vista para se localizar. */
export function smallPlaceFrame(atlas: SmallCampusAtlas, id: string): MapFrame {
  const wanted = atlas.places.find(place => place.id === id);
  return {
    points: [
      ...(wanted ? [wanted.point] : []),
      ...smallCampusGeometry(atlas)
        .solids.filter(
          solid =>
            solid.id === id ||
            atlas.places.some(place => place.id === solid.id && place.letter),
        )
        .flatMap(({ ring, height }): Point[] => {
          const box = silhouette(ring, height);
          return [
            [box.left, box.top],
            [box.right, box.bottom],
          ];
        }),
    ],
    closest: 0.4,
  };
}
