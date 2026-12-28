import { isInside, mapPoint } from '@root/modules/campus-map/domain/geometry';
import type {
  Block,
  CampusAtlas,
  Floor,
  Point,
} from '@root/modules/campus-map/domain/types';
import { perAtlas, perAtlasAnd } from './perAtlas';
import { lift, pathOf } from './relief';
import {
  reliefOf,
  shadowsOf,
  solidOf,
  type ReliefLayer,
  type Scenery,
  type Solid,
} from './scenery';

/** De um piso ao de cima, no Pavilhão. */
const STOREY = 3.5;
/** As ligações e as passarelas não têm altura medida: vão até o último andar. */
const LINK_HEIGHT = 47;
const WALKWAY_HEIGHT = 45;
/** Fora do Pavilhão: o piso do primeiro andar com janela e o pé-direito. */
const FIRST_FLOOR = 0.4;
const OTHER_STOREY = 3.7;

/**
 * A altura de um piso do Pavilhão. O andar dos braços e do C fica meio andar
 * abaixo do mesmo andar do F: é o desnível que as rampas vencem.
 */
export function floorHeight(block: Block, floor: Floor): number {
  if (floor === 'SE') return 0;
  const storeys = floor === 'T' ? 0 : Number(floor);
  return STOREY * (storeys + (block === 'F' ? 1 : 0.5));
}

/** Os pisos com janela: os do F começam no semienterrado. */
const F_FLOORS = Array.from({ length: 14 }, (_, i) => i * STOREY);
const ARM_FLOORS = Array.from({ length: 13 }, (_, i) => (i + 0.5) * STOREY);

type CampusGeometry = Scenery & {
  /** Os blocos, as ligações e as passarelas. */
  parts: Solid[];
};

/** O cenário do Maracanã. */
export const campusGeometry = perAtlas((atlas: CampusAtlas): CampusGeometry => {
  const map = (points: readonly Point[]) => points.map(mapPoint);
  const outline = (rings: readonly (readonly Point[])[]) =>
    rings.map(ring => pathOf(map(ring), true)).join('');
  const kind = (wanted: string) =>
    atlas.shapes
      .filter(shape => shape.kind === wanted)
      .map(shape => outline(shape.rings))
      .join('');

  const around: Solid[] = [],
    parts: Solid[] = [];
  const flats: Scenery['flats'] = [{ id: 'trem', rings: [map(atlas.station)] }];
  for (const shape of atlas.shapes) {
    if (shape.kind === 'patio' || shape.kind === 'lago') continue;
    const rings = shape.rings.map(map);
    if (shape.kind === 'bloco' || shape.kind === 'lig' || shape.kind === 'pas')
      parts.push(
        solidOf(
          shape.id,
          rings,
          shape.height ?? (shape.kind === 'pas' ? WALKWAY_HEIGHT : LINK_HEIGHT),
          shape.id === 'bloco-F' ? F_FLOORS : ARM_FLOORS,
        ),
      );
    else if (!shape.height) flats.push({ id: shape.id, rings });
    else
      around.push(
        solidOf(
          shape.id,
          rings,
          shape.height,
          // a passarela coberta é só um telhado
          shape.kind === 'cobertura'
            ? []
            : Array.from(
                {
                  length: Math.max(1, Math.floor(shape.height / OTHER_STOREY)),
                },
                (_, i) => FIRST_FLOOR + i * OTHER_STOREY,
              ),
        ),
      );
  }
  const solids = [...around, ...parts];
  const lines = (items: readonly (readonly Point[])[]) =>
    items.map(line => pathOf(map(line))).join('');
  const within = ([start]: readonly Point[]) => isInside(start, atlas.campus);
  return {
    ground: {
      rails: lines(atlas.rails),
      platforms: lines(atlas.platforms),
      streets: atlas.streets.map(street => ({
        width: street.width,
        d: lines(street.lines),
      })),
      campus: outline([atlas.campus]),
      paths: lines(atlas.paths.filter(within)),
      footbridges: lines(atlas.paths.filter(points => !within(points))),
      patios: kind('patio'),
      water: kind('lago'),
      paved: '',
      flat: flats
        .map(({ rings }) => rings.map(ring => pathOf(ring, true)).join(''))
        .join(''),
    },
    shadow: shadowsOf(solids),
    neighbours: reliefOf('around', around),
    pavilion: reliefOf('pavilion', parts),
    solids,
    parts,
    flats,
  };
});

/** Um ponto do atlas no desenho: em cima do telhado, se há um prédio ali. */
export function roofPoint(atlas: CampusAtlas, point: Point): Point {
  const at = mapPoint(point);
  const under = campusGeometry(atlas).solids.find(({ ring }) =>
    isInside(at, ring),
  );
  return lift(at, under?.height ?? 0);
}

export type PavilionCut = { shadow: string; layers: ReliefLayer[] };

/** O Pavilhão cortado no piso de um andar: a planta entra em cima dele. */
export const pavilionCut = perAtlasAnd(
  (atlas: CampusAtlas, floor: Floor): PavilionCut => {
    const { solids, parts } = campusGeometry(atlas);
    const cut = (solid: Solid) =>
      floorHeight(solid.id === 'bloco-F' ? 'F' : 'C', floor);
    const pieces = new Set(parts);
    return {
      // com as paredes da planta por cima
      shadow: shadowsOf(solids, solid =>
        pieces.has(solid) ? cut(solid) + 2 : solid.height,
      ),
      layers: reliefOf('cut', parts, cut, false),
    };
  },
);
