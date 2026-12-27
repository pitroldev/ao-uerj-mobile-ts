import type {
  Point,
  SmallCampusAtlas,
  SmallCampusPlace,
} from '@root/modules/campus-map/domain/types';

/** Um retângulo pelo centro, em dp. */
type Box = { x: number; y: number; width: number; height: number };

export type PlaceMark = Box & {
  place: SmallCampusPlace;
  /** Onde o lugar fica; `x` e `y` são o centro do que é desenhado. */
  anchor: Point;
  kind: 'letter' | 'stop' | 'name';
  /** `false`: o nome não coube neste zoom, fica só o ponto do portão. */
  fits: boolean;
};
type StreetName = { text: string; x: number; y: number; angle: number };
type Target = { left: number; top: number; width: number; height: number };
export type MapMarks = {
  streets: StreetName[];
  places: PlaceMark[];
  /** O alvo de toque de cada lugar, na ordem de `places`. */
  targets: Target[];
};

/** Metros por dp do zoom mais perto e do mais longe. */
export const CLOSEST = 0.3;
/** Mais longe, a letra de um bloco ficaria em cima da do vizinho. */
export const FARTHEST = 1.35;

const LETTER_SIZE = 21;
export const STOP_SIZE = 16;
const NAME_HEIGHT = 21;
const PIN_SIZE = 11;
const TARGET_SIZE = 48;
/** Largura média de uma letra do Inter semibold a 11 e a 10 dp. */
const LETTER_WIDTH = 5.9;
const STREET_LETTER_WIDTH = 5.3;

const overlaps = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + 1 &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2 + 1;

/** Deslocamentos em volta do lugar preferido, do mais perto ao mais longe. */
const AROUND: Point[] = Array.from({ length: 11 }, (_row, row) =>
  Array.from({ length: 11 }, (_column, column): Point => [
    (column - 5) * 9,
    (row - 5) * 9,
  ]),
)
  .flat()
  .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
/** Ao longo da rua: 0, -8, 8… até 64 dp. */
const ALONG = [0, ...Array.from({ length: 8 }, (_, i) => (i + 1) * 8)].flatMap(
  step => (step ? [-step, step] : [0]),
);

/** O nome da rua, em quadrados ao longo do texto inclinado. */
function streetBoxes({ text, x, y, angle }: StreetName): Box[] {
  const radians = (angle * Math.PI) / 180;
  const length = text.length * STREET_LETTER_WIDTH;
  const count = Math.ceil(length / 12);
  return Array.from({ length: count }, (_, i) => {
    const offset = ((i + 0.5) * length) / count - length / 2;
    return {
      x: x + Math.cos(radians) * offset,
      y: y + Math.sin(radians) * offset,
      width: 13,
      height: 13,
    };
  });
}

/**
 * O alvo de 48 dp de cada lugar, cortado no meio do caminho até o vizinho: os
 * blocos ficam a menos de 48 dp um do outro, e o toque vai para o mais perto.
 */
function targetsOf(marks: readonly PlaceMark[]): MapMarks['targets'] {
  return marks.map((mark, index) => {
    const halfWidth = Math.max(TARGET_SIZE, mark.width) / 2;
    let left = mark.x - halfWidth,
      right = mark.x + halfWidth;
    let top = mark.y - TARGET_SIZE / 2,
      bottom = mark.y + TARGET_SIZE / 2;
    marks.forEach((other, position) => {
      if (position === index) return;
      const dx = other.x - mark.x,
        dy = other.y - mark.y;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0) right = Math.min(right, mark.x + dx / 2);
        else left = Math.max(left, mark.x + dx / 2);
      } else if (dy > 0) bottom = Math.min(bottom, mark.y + dy / 2);
      else top = Math.max(top, mark.y + dy / 2);
    });
    return { left, top, width: right - left, height: bottom - top };
  });
}

/**
 * Os rótulos do campus num zoom, em dp a partir da origem do atlas. Só
 * dependem de `unit` (metros por dp) e do escolhido: arrastar o mapa não muda
 * a posição de nenhum.
 */
export function smallCampusMarks(
  atlas: SmallCampusAtlas,
  unit: number,
  selected?: string,
): MapMarks {
  const occupied: Box[] = [];
  const at = ([x, y]: Point): Point => [x / unit, y / unit];
  const fixed = (place: SmallCampusPlace): PlaceMark => {
    const anchor = at(place.point);
    const size = place.letter ? LETTER_SIZE : STOP_SIZE;
    return {
      place,
      anchor,
      kind: place.letter ? 'letter' : 'stop',
      fits: true,
      x: anchor[0],
      y: anchor[1],
      width: size,
      height: size,
    };
  };
  const isFixed = (place: SmallCampusPlace) =>
    Boolean(place.letter) || place.category === 'transporte';
  const placed = new Map<string, PlaceMark>();
  // as letras, os ônibus e os pontos dos portões têm lugar certo
  for (const place of atlas.places) {
    const [x, y] = at(place.point);
    if (isFixed(place)) {
      const mark = fixed(place);
      placed.set(place.id, mark);
      occupied.push(mark);
    } else if (place.category === 'portoes')
      occupied.push({ x, y, width: PIN_SIZE, height: PIN_SIZE });
  }
  // o nome da rua desliza por ela até achar espaço
  const streets = atlas.streetLabels.flatMap(({ text, point, angle }) => {
    const [px, py] = at(point);
    const radians = (angle * Math.PI) / 180;
    for (const step of ALONG) {
      const name = {
        text,
        angle,
        x: px + Math.cos(radians) * step,
        y: py + Math.sin(radians) * step,
      };
      const boxes = streetBoxes(name);
      if (boxes.some(box => occupied.some(other => overlaps(box, other))))
        continue;
      occupied.push(...boxes);
      return [name];
    }
    return [];
  });
  // os nomes: o escolhido primeiro, para nunca ficar sem o dele
  const names = atlas.places.filter(place => !isFixed(place));
  for (const place of [
    ...names.filter(({ id }) => id === selected),
    ...names.filter(({ id }) => id !== selected),
  ]) {
    const anchor = at(place.point);
    const [dx, dy] = place.labelOffset ?? [0, 0];
    const box = {
      width: place.name.length * LETTER_WIDTH + 12,
      height: NAME_HEIGHT,
    };
    const free = AROUND.map(([ax, ay]) => ({
      ...box,
      x: anchor[0] + dx + ax,
      y: anchor[1] + dy + ay,
    })).find(next => !occupied.some(other => overlaps(next, other)));
    const fits = Boolean(free);
    const mark: PlaceMark = {
      place,
      anchor,
      kind: 'name',
      fits,
      ...(free ?? { ...box, x: anchor[0], y: anchor[1] }),
    };
    if (fits) occupied.push(mark);
    placed.set(place.id, mark);
  }
  const places = atlas.places.map(({ id }) => placed.get(id)!);
  return { streets, places, targets: targetsOf(places) };
}
