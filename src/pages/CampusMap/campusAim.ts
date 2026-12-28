import { mapPoint } from '@root/modules/campus-map/domain/geometry';
import type {
  Block,
  Bounds,
  CampusAtlas,
  Floor,
  Place,
  Point,
  RouteStep,
} from '@root/modules/campus-map/domain/types';
import {
  campusGeometry,
  floorHeight,
  roofPoint,
} from '@features/CampusMap/campusGeometry';
import { perAtlas, perAtlasAnd } from '@features/CampusMap/perAtlas';
import { lift, silhouette } from '@features/CampusMap/relief';
import type { Solid } from '@features/CampusMap/scenery';
import { shapeOf } from './campusMarks';
import { floorPoint, roomCorners, type RoomShape } from './floorGeometry';
import type { MapFrame } from './mapMotion';

/** O que a câmera mostra em cada escolha, no Maracanã. */

const seen = (solids: readonly Solid[]): Point[] =>
  solids.flatMap(({ ring, height }) => {
    const { left, top, right, bottom } = silhouette(ring, height);
    return [
      [left, top],
      [right, bottom],
    ];
  });

const OVERVIEW = [
  'metro',
  'trem',
  'portao-metro',
  'portao-leste',
  'portao-sudeste',
  'portao-sfx',
  'portao-oeste',
  'portao-radial',
];

/** O nome do Centro Cultural passa do prédio, na beira do mapa: a folga dele. */
const NAME_ROOM = 14;

/** O campus inteiro, com os portões, o metrô e o trem. */
export const campusOverview = perAtlas((atlas: CampusAtlas): Point[] => {
  const { parts, solids } = campusGeometry(atlas);
  const around = seen(
    solids.filter(({ id }) => id === 'ccot' || id === 'haroldinho'),
  );
  return [
    ...atlas.places
      .filter(({ id }) => OVERVIEW.includes(id))
      .map(({ point }) => mapPoint(point)),
    ...seen(parts),
    ...around,
    ...around.map(([x, y]): Point => [x - NAME_ROOM, y]),
  ];
});

/** Até onde se arrasta: 40 m além do que está no desenho. */
export const campusReach = perAtlas((atlas: CampusAtlas): Bounds => {
  const points = [...atlas.campus.map(mapPoint), ...campusOverview(atlas)];
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  return [
    Math.min(...xs) - 40,
    Math.min(...ys) - 40,
    Math.max(...xs) + 40,
    Math.max(...ys) + 40,
  ];
});

/** Até onde vão as ruas e os trilhos em volta. */
export const campusExtent = perAtlas(({ extent }: CampusAtlas): Bounds => {
  const [x1, y1] = mapPoint([extent[2], extent[3]]),
    [x2, y2] = mapPoint([extent[0], extent[1]]);
  return [x1, y1, x2, y2];
});

/** O Pavilhão inteiro, do chão ao telhado. */
export const pavilionFrame = perAtlas((atlas: CampusAtlas): MapFrame => ({
  points: seen(campusGeometry(atlas).parts),
  closest: 0.5,
}));

/** Um andar aberto: a planta dos seis blocos ou a de um deles. */
export const floorFrame = perAtlasAnd(
  (atlas: CampusAtlas, key: `${Floor}/${Block | ''}`): MapFrame => {
    const [floor, block] = key.split('/') as [Floor, Block | ''];
    return {
      points: atlas.shapes
        .filter(({ id, kind }) =>
          block ? id === `bloco-${block}` : kind === 'bloco',
        )
        .flatMap(({ id, rings }) =>
          rings[0].map(corner =>
            lift(
              mapPoint(corner),
              floorHeight(id === 'bloco-F' ? 'F' : 'C', floor),
            ),
          ),
        ),
      closest: 0.3,
    };
  },
);

/** A sala e o caminho desde o elevador, com a placa dela dentro da tela. */
export const roomFrame = (
  room: RoomShape,
  route: readonly Point[],
  floor: Floor,
): MapFrame => ({
  points: [
    ...roomCorners(room, floor),
    ...route.map(point => floorPoint(point, floor)),
  ],
  closest: 0.16,
  padding: 40,
});

/** Um lugar de fora, com o Pavilhão ao lado para se localizar. */
export function placeFrame(atlas: CampusAtlas, place: Place): MapFrame {
  const shape = shapeOf(place);
  const { solids, flats } = campusGeometry(atlas);
  return {
    points: [
      roofPoint(atlas, place.point),
      ...seen(solids.filter(({ id }) => id === shape)),
      ...flats
        .filter(({ id }) => id === shape)
        .flatMap(({ rings }) => rings[0]),
      ...pavilionFrame(atlas).points,
    ],
    closest: 0.6,
    // o nome ao lado do ícone também cabe
    padding: 52,
  };
}

/** O trecho de um passo do caminho. */
export function stepFrame(
  atlas: CampusAtlas,
  { floor, path }: RouteStep,
): MapFrame {
  if (floor && path.length)
    return {
      points: path.map(point => floorPoint(point, floor)),
      closest: path.length > 1 ? 0.16 : 0.3,
      padding: 48,
    };
  if (floor) return floorFrame(atlas, `${floor}/`);
  // do portão até o prédio
  return path.length > 1
    ? {
        points: [
          ...path.map(mapPoint),
          ...seen(
            campusGeometry(atlas).parts.filter(({ id }) => id === 'bloco-C'),
          ),
        ],
        closest: 0.3,
        padding: 40,
      }
    : pavilionFrame(atlas);
}
