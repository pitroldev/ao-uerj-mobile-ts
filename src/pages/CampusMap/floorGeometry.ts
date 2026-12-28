import {
  isInside,
  mapPoint,
  rectangleRing,
} from '@root/modules/campus-map/domain/geometry';
import type {
  Block,
  Bounds,
  CampusAtlas,
  Floor,
  Place,
  Point,
} from '@root/modules/campus-map/domain/types';
import { floorHeight } from '@features/CampusMap/campusGeometry';
import { perAtlasAnd } from '@features/CampusMap/perAtlas';
import { lift, pathOf } from '@features/CampusMap/relief';

/** As paredes da planta: baixas, para a sala aparecer inteira. */
export const WALL_HEIGHT = 1.3;
/** Um degrau a cada tanto, na escada desenhada. */
const STEP = 0.75;

/** O contorno e a porta de uma sala, em metros do atlas. */
export type RoomShape = {
  block: Block;
  bounds: Bounds;
  polygon?: readonly Point[];
  door?: Bounds;
  /** Onde vai o número, quando não é no meio. */
  labelPoint?: Point;
};

export type FloorRoomMark = RoomShape & {
  key: string;
  /** "6029"; vazio, um cômodo sem número. */
  code: string;
  /** O centro do número, já na altura do andar. */
  label: Point;
  /** O número está numa fonte, ou saiu da ordem da numeração? */
  recorded: boolean;
  /** O lugar do atlas que fica nesta sala (secretaria, biblioteca). */
  place?: Place;
};

/** Um dos dois níveis do andar: o F, ou os braços e o C, meio andar abaixo. */
export type FloorLevel = {
  key: 'F' | 'arms';
  /** Para onde o nível sobe no desenho. */
  offset: Point;
  slab: string;
  rooms: string;
  guessed: string;
  library: string;
  office: string;
  auditorium: string;
  toilet: string;
  service: string;
  steps: string;
  lifts: string;
  /** As divisões deduzidas da numeração e as da planta oficial. */
  walls: string;
  surveyed: string;
  doors: string;
  pillars: string;
};

export type FloorDrawing = {
  levels: FloorLevel[];
  /** As rampas entre os dois níveis e a escada do C. */
  ramps: string;
  arrows: string;
  rampSteps: string;
  marks: FloorRoomMark[];
  /** Onde vão os símbolos de banheiro, escada e elevador. */
  symbols: { kind: 'wc' | 'stairs' | 'lift'; at: Point }[];
  /** Os nomes das áreas grandes; `width`, o espaço para eles, em metros. */
  names: { text: string; at: Point; width: number; library: boolean }[];
  /** A letra de cada bloco, fora do contorno. */
  letters: { block: Block; at: Point }[];
};

const centre = ([x1, y1, x2, y2]: Bounds): Point => [
  (x1 + x2) / 2,
  (y1 + y2) / 2,
];
const ringPath = (ring: readonly Point[]) => pathOf(ring.map(mapPoint), true);
const boxPath = (bounds: Bounds) => ringPath(rectangleRing(bounds));

/** Os traços dos degraus de uma escada que sobe ao longo do bloco. */
function stepLines([x1, y1, x2, y2]: Bounds): string {
  let d = '';
  for (let y = y1 + STEP; y < y2; y += STEP)
    d += pathOf([mapPoint([x1, y]), mapPoint([x2, y])]);
  return d;
}

const emptyLevel = (key: FloorLevel['key'], floor: Floor): FloorLevel => {
  const height = floorHeight(key === 'F' ? 'F' : 'C', floor);
  return {
    key,
    offset: lift([0, 0], height),
    slab: '',
    rooms: '',
    guessed: '',
    library: '',
    office: '',
    auditorium: '',
    toilet: '',
    service: '',
    steps: '',
    lifts: '',
    walls: '',
    surveyed: '',
    doors: '',
    pillars: '',
  };
};

/** As fileiras de elevadores do hall do C, uma de cada lado, com 5 cabines. */
const LIFT_ROWS = [96.43, 120.43];
const HALL_BACK: Bounds = [92.33, 42.22, 136.53, 54.8];

/**
 * O andar inteiro, num desenho só e no lugar dele no campus: os seis blocos,
 * as passarelas e as rampas. Calculado uma vez por andar.
 */
export const floorDrawing = perAtlasAnd(drawFloor);

function drawFloor(atlas: CampusAtlas, floor: Floor): FloorDrawing {
  const upper = floor !== 'T' && floor !== 'SE';
  const arms = emptyLevel('arms', floor);
  const front = emptyLevel('F', floor);
  const levelOf = (block?: Block) => (block === 'F' ? front : arms);
  const marks: FloorRoomMark[] = [];
  const symbols: FloorDrawing['symbols'] = [];
  const names: FloorDrawing['names'] = [];
  const raised = (point: Point, level: FloorLevel): Point => {
    const [x, y] = mapPoint(point);
    return [x + level.offset[0], y + level.offset[1]];
  };

  for (const shape of atlas.shapes)
    if (shape.kind === 'bloco' || (shape.kind === 'pas' && upper))
      levelOf(shape.id === 'bloco-F' ? 'F' : undefined).slab += ringPath(
        shape.rings[0],
      );

  for (const plan of atlas.floorPlans) {
    if (plan.floor !== floor) continue;
    const level = levelOf(plan.block);
    for (const id of plan.rooms) {
      const model = atlas.roomModels[id];
      const code =
        model.index == null
          ? ''
          : `${floor}${String(model.index).padStart(3, '0')}`;
      const place = code
        ? atlas.places.find(
            item =>
              item.building === 'pjlf' &&
              item.block === plan.block &&
              item.floor === floor &&
              item.room === code,
          )
        : undefined;
      const d = ringPath(model.polygon ?? rectangleRing(model.bounds));
      if (place?.category === 'bibliotecas') {
        level.library += d;
        names.push({
          text: place.name,
          at: raised(centre(model.bounds), level),
          width: model.bounds[2] - model.bounds[0],
          library: true,
        });
      } else if (place) level.office += d;
      else if (model.recorded) level.rooms += d;
      else level.guessed += d;
      level[model.certainty === 'official' ? 'surveyed' : 'walls'] += d;
      if (model.door) level.doors += boxPath(model.door);
      marks.push({
        key: `${plan.block}-${id}`,
        block: plan.block,
        code,
        bounds: model.bounds,
        polygon: model.polygon,
        label: raised(model.labelPoint ?? centre(model.bounds), level),
        recorded: model.recorded,
        place,
      });
    }
    for (const item of plan.structures) {
      const d = item.polygon ? ringPath(item.polygon) : boxPath(item.bounds);
      if (/auditorio/.test(item.kind)) {
        level.auditorium += d;
        level.walls += d;
        names.push({
          text: 'Auditório',
          at: raised(centre(item.bounds), level),
          width: item.bounds[2] - item.bounds[0],
          library: false,
        });
      } else if (/sanitario/.test(item.kind)) {
        level.toilet += d;
        level.walls += d;
        symbols.push({ kind: 'wc', at: raised(centre(item.bounds), level) });
      } else if (item.kind.startsWith('escada')) {
        level.service += d;
        level.steps += stepLines(item.bounds);
        symbols.push({
          kind: 'stairs',
          at: raised(centre(item.bounds), level),
        });
      } else if (item.kind === 'nucleo') {
        level.service += d;
        level.walls += d;
      } else if (item.kind === 'palco' || item.kind === 'sala-de-som') {
        level.service += d;
      } else if (item.line) {
        level.steps += pathOf(item.line.map(mapPoint));
      }
    }
  }

  let ramps = '',
    arrows = '',
    rampSteps = '';
  if (upper) {
    const sloped = (points: readonly Point[], from: number, to: number) =>
      points.map(point => {
        const share = (to - point[1]) / (to - from);
        const low = floorHeight('C', floor),
          high = floorHeight('F', floor);
        return lift(mapPoint(point), low + (high - low) * share);
      });
    for (const shape of atlas.internalShapes) {
      if (shape.kind !== 'rampa' && shape.id !== 'ligacao-F-C-escada') continue;
      const ring = shape.rings[0];
      const xs = ring.map(p => p[0]),
        ys = ring.map(p => p[1]);
      const [x1, x2] = [Math.min(...xs), Math.max(...xs)],
        [y1, y2] = [Math.min(...ys), Math.max(...ys)];
      ramps += pathOf(sloped(ring, y1, y2), true);
      if (shape.kind === 'rampa')
        // as setas apontam para o lado que sobe, o do F
        for (const share of [0.28, 0.5, 0.72]) {
          const x = (x1 + x2) / 2,
            y = y1 + (y2 - y1) * share;
          arrows += pathOf(
            sloped(
              [
                [x - 1.25, y + 0.6],
                [x, y - 0.6],
                [x + 1.25, y + 0.6],
              ],
              y1,
              y2,
            ),
          );
        }
      else
        for (let y = y1 + STEP; y < y2; y += STEP)
          rampSteps += pathOf(
            sloped(
              [
                [x1, y],
                [x2, y],
              ],
              y1,
              y2,
            ),
          );
    }
    // o núcleo dos elevadores em volta do hall do C
    const hall = atlas.internalShapes.find(
      shape => shape.id === 'hall-elevadores',
    );
    arms.service += boxPath(HALL_BACK);
    if (hall) arms.guessed += ringPath(hall.rings[0]);
    for (const start of LIFT_ROWS) {
      for (let cabin = 0; cabin < 5; cabin++)
        arms.lifts += boxPath([
          start + cabin * 2.4 + 0.2,
          43.22,
          start + (cabin + 1) * 2.4 - 0.2,
          45.22,
        ]);
      symbols.push({ kind: 'lift', at: raised([start + 6, 48.7], arms) });
    }
  }
  for (const shape of atlas.internalShapes)
    if (shape.kind === 'pillar' && (upper || shape.block === 'F'))
      levelOf(shape.block).pillars += ringPath(shape.rings[0]);

  return {
    levels: [arms, front],
    ramps,
    arrows,
    rampSteps,
    marks,
    symbols,
    names,
    letters: atlas.blocks.map(({ id, point }) => ({
      block: id,
      at: raised(
        id === 'F'
          ? [114.31, -6]
          : id === 'C'
            ? [114.43, 74.5]
            : [point[0], 99],
        levelOf(id),
      ),
    })),
  };
}

/** O contorno e a porta de uma sala, no nível dela. */
export const roomPath = ({ bounds, polygon, door }: RoomShape) => ({
  outline: ringPath(polygon ?? rectangleRing(bounds)),
  door: door ? boxPath(door) : '',
});

/** Os cantos de uma sala na altura do andar. */
export function roomCorners(
  { block, bounds, polygon }: RoomShape,
  floor: Floor,
): Point[] {
  const height = floorHeight(block, floor);
  return (polygon ?? rectangleRing(bounds)).map(corner =>
    lift(mapPoint(corner), height),
  );
}

/** A porta fica na parede de cima do desenho: as salas do F viradas para a rua. */
export const doorOnTop = ({ bounds, door }: RoomShape) =>
  Boolean(door && (door[1] + door[3]) / 2 > bounds[3] - 1);

/**
 * Onde a placa de uma sala encosta nela, na altura do andar: na parede de
 * cima ou, com a porta ali, na de baixo. A sala continua à vista.
 */
export function flagPoint(room: RoomShape, floor: Floor): Point {
  const [x1, y1, x2, y2] = room.bounds;
  const inside = Math.min(1, (y2 - y1) / 4);
  return lift(
    mapPoint([(x1 + x2) / 2, doorOnTop(room) ? y1 + inside : y2 - inside]),
    floorHeight(room.block, floor),
  );
}

/** Onde esse número fica em cada bloco do andar: falta saber qual deles. */
export function roomsNumbered(
  atlas: CampusAtlas,
  code: string,
  floor: Floor,
): RoomShape[] {
  const index = Number(code.slice(-3));
  return atlas.floorPlans.flatMap(({ block, floor: level, positions }) => {
    const model =
      level === floor ? atlas.roomModels[positions[index]] : undefined;
    return model ? [{ block, ...model }] : [];
  });
}

/** Um ponto dentro da sala, visto na altura do andar. */
export const isInRoom = (room: RoomShape, floor: Floor, point: Point) =>
  isInside(point, roomCorners(room, floor));

/** Duas salas ocupam o mesmo lugar? A posição de uma delas é deduzida. */
export const overlapping = (
  [ax1, ay1, ax2, ay2]: Bounds,
  [bx1, by1, bx2, by2]: Bounds,
) =>
  Math.min(ax2, bx2) - Math.max(ax1, bx1) > 0.05 &&
  Math.min(ay2, by2) - Math.max(ay1, by1) > 0.05;

/** A sala debaixo do dedo, entre as que têm número. */
export function roomAt(
  atlas: CampusAtlas,
  floor: Floor,
  point: Point,
): FloorRoomMark | undefined {
  return floorDrawing(atlas, floor).marks.find(
    mark => mark.code && isInRoom(mark, floor, point),
  );
}

/** Um ponto do andar no desenho: na rampa, ele sobe de um nível ao outro. */
export function floorPoint(point: Point, floor: Floor): Point {
  const low = floorHeight('C', floor),
    high = floorHeight('F', floor);
  const share = Math.max(0, Math.min(1, (42.22 - point[1]) / (42.22 - 28.68)));
  return lift(mapPoint(point), low + (high - low) * share);
}

/** Inter glyph widths measured in em, with a bold-width allowance. */
export function floorTextWidth(text: string, fontSize: number) {
  const widths: Record<string, number> = {
    '0': 0.66,
    '1': 0.42,
    '2': 0.62,
    '3': 0.64,
    '4': 0.67,
    '5': 0.61,
    '6': 0.64,
    '7': 0.58,
    '8': 0.64,
    '9': 0.64,
    T: 0.66,
    S: 0.65,
    E: 0.61,
  };
  return (
    text
      .split('')
      .reduce((total, character) => total + (widths[character] ?? 0.66), 0) *
    1.03 *
    fontSize
  );
}

/** O menor número de sala que ainda se lê, em dp. */
const SMALLEST_NUMBER = 8;
const LARGEST_NUMBER = 13;

/**
 * O tamanho do número de uma sala, em dp, com a folga até as paredes: em pé
 * quando cabe, deitado nas salas compridas do F, ou nada neste zoom.
 */
export function roomNumber(
  code: string,
  [x1, y1, x2, y2]: Bounds,
  unit: number,
): { size: number; turned: boolean } | undefined {
  const width = (x2 - x1) / unit - 4,
    height = (y2 - y1) / unit - 4;
  const sizeFor = (along: number, across: number) =>
    Math.min(LARGEST_NUMBER, along / floorTextWidth(code, 1), across);
  const upright = sizeFor(width, height);
  if (upright >= SMALLEST_NUMBER) return { size: upright, turned: false };
  const turned = sizeFor(height, width);
  return turned >= SMALLEST_NUMBER ? { size: turned, turned: true } : undefined;
}
