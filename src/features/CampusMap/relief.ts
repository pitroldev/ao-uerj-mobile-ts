import type { Point } from '@root/modules/campus-map/domain/types';

/**
 * O relevo do mapa: cada prédio é o contorno medido, erguido na altura dele.
 * A planta não se deforma (o telhado é o contorno, deslocado) e a altura sobe
 * na tela na mesma escala em toda parte, então a câmera continua sendo uma
 * transformação do desenho em metros.
 */

/** Para onde vai 1 m de altura no desenho: meio metro acima, um pouco à direita. */
export const UP: Point = [0.12, -0.5];
/** Para onde vai a sombra de 1 m de altura no chão. */
const SUN: Point = [0.34, 0.12];
/** Uma janela por módulo de 6 m da fachada, entre dois pilares. */
const BAY = 6;
const PIER = 0.9;
const SILL = 0.95;
const HEAD = 2.95;

/** Um trecho de parede à vista, do ponto `p` ao `q` do contorno. */
export type Wall = { p: Point; q: Point; length: number; front: boolean };

/** Centímetros: menos de um décimo de dp no zoom mais perto. */
const cm = (value: number) => Math.round(value * 100) / 100;

/** Um traçado em metros do desenho, em texto de `Path`. */
export function pathOf(points: readonly Point[], closed = false): string {
  let d = '';
  for (let i = 0; i < points.length; i++)
    d += `${i ? 'L' : 'M'}${cm(points[i][0])} ${cm(points[i][1])}`;
  return closed ? `${d}Z` : d;
}

/** O ponto do chão visto a `z` metros de altura. */
export const lift = ([x, y]: Point, z: number): Point => [
  x + UP[0] * z,
  y + UP[1] * z,
];

function area(ring: readonly Point[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return sum / 2;
}

/** Sempre no mesmo sentido: as paredes sabem que lado é o de fora. */
const clockwise = (ring: readonly Point[]): readonly Point[] =>
  area(ring) < 0 ? [...ring].reverse() : ring;

/** As paredes à vista: as que não ficam de costas para quem olha. */
export function visibleWalls(ring: readonly Point[]): Wall[] {
  const points = clockwise(ring);
  const walls: Wall[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      q = points[(i + 1) % points.length];
    const dx = q[0] - p[0],
      dy = q[1] - p[1];
    const length = Math.hypot(dx, dy);
    if (length < 0.3) continue;
    const normal: Point = [dy / length, -dx / length];
    if (normal[0] * UP[0] + normal[1] * UP[1] >= -0.02) continue;
    walls.push({ p, q, length, front: normal[1] > 0.7 });
  }
  return walls;
}

/** A face de uma parede, de `from` a `to` metros de altura. */
export const wallFace = ({ p, q }: Wall, from: number, to: number): string =>
  pathOf([lift(p, from), lift(q, from), lift(q, to), lift(p, to)], true);

/** As janelas de uma parede: uma fila por piso, até o topo dela. */
export function wallWindows(
  wall: Wall,
  floors: readonly number[],
  top: number,
): string {
  const count = Math.max(1, Math.round(wall.length / BAY));
  const step = wall.length / count;
  if (step - PIER < 0.6) return '';
  const along = (metres: number): Point => [
    wall.p[0] + ((wall.q[0] - wall.p[0]) * metres) / wall.length,
    wall.p[1] + ((wall.q[1] - wall.p[1]) * metres) / wall.length,
  ];
  let d = '';
  for (const floor of floors) {
    if (floor + HEAD > top) break;
    for (let i = 0; i < count; i++) {
      const a = along(i * step + PIER / 2),
        b = along((i + 1) * step - PIER / 2);
      d += pathOf(
        [
          lift(a, floor + SILL),
          lift(b, floor + SILL),
          lift(b, floor + HEAD),
          lift(a, floor + HEAD),
        ],
        true,
      );
    }
  }
  return d;
}

/**
 * A sombra no chão: o contorno arrastado na direção do sol. Os pedaços ficam
 * todos no mesmo sentido, e a regra `nonzero` pinta a união uma vez só.
 */
export function shadowOf(ring: readonly Point[], height: number): string {
  const points = clockwise(ring);
  const move = ([x, y]: Point): Point => [
    x + SUN[0] * height,
    y + SUN[1] * height,
  ];
  let d = pathOf(points, true) + pathOf(points.map(move), true);
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      q = points[(i + 1) % points.length];
    const quad = [p, q, move(q), move(p)];
    if (Math.abs(area(quad)) > 0.01) d += pathOf(clockwise(quad), true);
  }
  return d;
}

/** O contorno (com os vãos) na altura do telhado. */
export const roofOf = (
  rings: readonly (readonly Point[])[],
  height: number,
): string =>
  rings
    .map(ring =>
      pathOf(
        ring.map(point => lift(point, height)),
        true,
      ),
    )
    .join('');

export type Box = { left: number; top: number; right: number; bottom: number };

/** Onde o prédio aparece na tela: do pé das paredes ao telhado. */
export function silhouette(ring: readonly Point[], height: number): Box {
  const box = {
    left: Infinity,
    top: Infinity,
    right: -Infinity,
    bottom: -Infinity,
  };
  for (const point of ring)
    for (const [x, y] of [point, lift(point, height)]) {
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
    }
  return box;
}

/**
 * De trás para a frente, em camadas: dentro de uma, nenhum prédio cobre o
 * outro, e as faces da mesma cor podem ir num caminho só.
 */
export function paintLayers<
  Solid extends { ring: readonly Point[]; height: number },
>(solids: readonly Solid[]): Solid[][] {
  const ordered = solids
    .map(solid => ({
      solid,
      box: silhouette(solid.ring, solid.height),
      foot: Math.max(...solid.ring.map(point => point[1])),
      layer: 0,
    }))
    .sort((a, b) => a.foot - b.foot);
  const layers: Solid[][] = [];
  ordered.forEach((item, index) => {
    for (const behind of ordered.slice(0, index))
      if (
        behind.box.left < item.box.right &&
        behind.box.right > item.box.left &&
        behind.box.top < item.box.bottom &&
        behind.box.bottom > item.box.top
      )
        item.layer = Math.max(item.layer, behind.layer + 1);
    (layers[item.layer] ??= []).push(item.solid);
  });
  return layers;
}
