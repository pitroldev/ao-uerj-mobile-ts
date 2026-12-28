import { isInside } from '@root/modules/campus-map/domain/geometry';
import type { Point } from '@root/modules/campus-map/domain/types';
import {
  lift,
  paintLayers,
  roofOf,
  shadowOf,
  visibleWalls,
  wallFace,
  wallWindows,
  type Wall,
} from './relief';

/**
 * O cenário de um campus, em metros do desenho: o chão, as sombras e os
 * prédios em relevo. Cada campo é um traçado pronto, e a câmera entra depois,
 * como a transformação do grupo.
 */
export type Scenery = {
  ground: GroundShapes;
  shadow: string;
  /** Os prédios em volta e, no Maracanã, o Pavilhão na frente deles. */
  neighbours: ReliefLayer[];
  pavilion: ReliefLayer[];
  solids: Solid[];
  /** Prédios sem altura medida: só o contorno. */
  flats: { id: string; rings: Point[][] }[];
};

export type GroundShapes = {
  /** Os trilhos e as plataformas, por baixo dos viadutos. */
  rails: string;
  platforms: string;
  /** As ruas de cada largura, em metros, da mais fina à mais larga. */
  streets: { width: number; d: string }[];
  campus: string;
  paths: string;
  /** As passarelas, por cima das ruas. */
  footbridges: string;
  patios: string;
  water: string;
  /** O estacionamento e a quadra. */
  paved: string;
  flat: string;
};

/** Um prédio com altura: o contorno, erguido. */
export type Solid = {
  id: string;
  ring: Point[];
  /** O contorno e os vãos dele. */
  rings: Point[][];
  walls: Wall[];
  height: number;
  /** A altura de cada piso com janela. */
  floors: readonly number[];
};

/** As faces de uma camada de prédios, juntas por cor. */
export type ReliefLayer = {
  key: string;
  ids: string[];
  /** As paredes de lado e as de frente, e as janelas de cada uma. */
  side: string;
  front: string;
  sideWindows: string;
  frontWindows: string;
  roof: string;
};

export const solidOf = (
  id: string,
  rings: Point[][],
  height: number,
  floors: readonly number[],
): Solid => ({
  id,
  rings,
  ring: rings[0],
  walls: visibleWalls(rings[0]),
  height,
  floors,
});

/** As sombras no chão; `topOf`: a altura de cada prédio. */
export const shadowsOf = (
  solids: readonly Solid[],
  topOf: (solid: Solid) => number = solid => solid.height,
): string => solids.map(solid => shadowOf(solid.ring, topOf(solid))).join('');

/** Os prédios em camadas, de trás para a frente. */
export function reliefOf(
  name: string,
  solids: readonly Solid[],
  topOf: (solid: Solid) => number = solid => solid.height,
  roofed = true,
): ReliefLayer[] {
  return paintLayers(solids).map((group, index) => {
    const layer: ReliefLayer = {
      key: `${name}-${index}`,
      ids: group.map(solid => solid.id),
      side: '',
      front: '',
      sideWindows: '',
      frontWindows: '',
      roof: '',
    };
    for (const solid of group) {
      const top = topOf(solid);
      for (const wall of solid.walls) {
        layer[wall.front ? 'front' : 'side'] += wallFace(wall, 0, top);
        layer[wall.front ? 'frontWindows' : 'sideWindows'] += wallWindows(
          wall,
          solid.floors,
          top,
        );
      }
      if (roofed) layer.roof += roofOf(solid.rings, top);
    }
    return layer;
  });
}

/** O telhado de um prédio, ou o contorno no chão de um sem altura medida. */
export function buildingRoof(
  { solids, flats }: Scenery,
  id: string,
): string | undefined {
  const solid = solids.find(item => item.id === id);
  if (solid) return roofOf(solid.rings, solid.height);
  const flat = flats.find(item => item.id === id);
  return flat && roofOf(flat.rings, 0);
}

/** O prédio debaixo do dedo: no telhado ou numa parede à vista. */
export function buildingAt(
  { solids, flats }: Pick<Scenery, 'solids' | 'flats'>,
  point: Point,
): string | undefined {
  const foot = ({ ring }: Solid) => Math.max(...ring.map(([, y]) => y));
  return (
    [...solids]
      // o da frente cobre o de trás
      .sort((a, b) => foot(b) - foot(a))
      .find(
        ({ ring, height, walls }) =>
          isInside(
            point,
            ring.map(corner => lift(corner, height)),
          ) ||
          walls.some(({ p, q }) =>
            isInside(point, [p, q, lift(q, height), lift(p, height)]),
          ),
      )?.id ?? flats.find(({ rings }) => isInside(point, rings[0]))?.id
  );
}
