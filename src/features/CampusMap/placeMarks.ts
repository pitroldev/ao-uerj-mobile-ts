import type { IconName } from '@components/ui';
import type { Point } from '@root/modules/campus-map/domain/types';

/**
 * Os nomes e os ícones por cima do desenho. O tamanho deles não muda com o
 * zoom, então o que cabe muda: aqui se decide onde vai cada um.
 */

export type MapMark = {
  id: string;
  /**
   * `letter`: um bloco. `building`: o nome no telhado. `pin`: um portão, o
   * metrô, o bandejão. `stop`: um ponto de ônibus, só com o nome se escolhido.
   * `flag`: a placa em cima de uma sala; a da escolhida só repete o cartão,
   * e o toque passa por ela até a planta.
   */
  kind: 'letter' | 'building' | 'pin' | 'stop' | 'flag';
  /** Em metros do desenho; o de um prédio já vem na altura do telhado. */
  point: Point;
  /** O que se lê no mapa: "A", "Portão 1". */
  label: string;
  /** O que o leitor de tela diz. */
  name: string;
  icon?: IconName;
  selected?: boolean;
  /** Um aviso de agora neste lugar; `good`, uma notícia boa ("sem fila"). */
  badge?: { icon: IconName; good: boolean };
  /** O nome fica melhor à esquerda: a beira da tela está à direita. */
  leftward?: boolean;
  /** A placa fica embaixo da sala: a porta e o caminho chegam por cima. */
  below?: boolean;
};
export type StreetLabel = { text: string; point: Point; angle: number };

/** Um retângulo pelo centro, em dp. */
type Box = { x: number; y: number; width: number; height: number };
type Target = { left: number; top: number; width: number; height: number };

export type PlacedMark = {
  mark: MapMark;
  /** O nome, a partir do ponto; `undefined` quando não coube neste zoom. */
  label?: Box;
  /** O alvo de toque, a partir do ponto. */
  target: Target;
};
/** O nome de uma rua, em dp a partir da origem do desenho. */
export type PlacedStreet = {
  text: string;
  x: number;
  y: number;
  angle: number;
};

export const LETTER_SIZE = 22;
export const PIN_SIZE = 24;
export const STOP_SIZE = 16;
/** O nome de um prédio: o ícone em cima do texto. */
export const GLYPH_SIZE = 16;
/** A placa da sala e a ponta que encosta nela. */
export const FLAG_HEIGHT = 26;
export const FLAG_TAIL = 7;
const TEXT_HEIGHT = 15;
const TOUCH = 48;
/** Largura média de uma letra do Inter semibold a 11 dp. */
const LETTER_WIDTH = 6;

export const labelWidth = (text: string) => text.length * LETTER_WIDTH + 4;
/** O texto da placa tem 14 dp. */
const flagWidth = (text: string) => text.length * 8 + 18;

const overlaps = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + 1 &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2 + 1;

/** Ao longo da rua: 0, -12, 12… até 120 dp. */
const ALONG = [
  0,
  ...Array.from({ length: 10 }, (_, i) => (i + 1) * 12),
].flatMap(step => (step ? [-step, step] : [0]));

const ALONG_ROOF = [0, -14, 14, -28, 28];

/** O nome da rua, em quadrados ao longo do texto inclinado. */
function streetBoxes({ text, x, y, angle }: PlacedStreet): Box[] {
  const radians = (angle * Math.PI) / 180;
  const length = text.length * LETTER_WIDTH;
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

/** O que o marcador ocupa sem o nome ao lado, com o ponto dele em (x, y). */
function iconBox(
  { kind, label, icon, below }: MapMark,
  x: number,
  y: number,
): Box {
  if (kind === 'flag')
    return {
      x,
      y: y + (FLAG_TAIL + FLAG_HEIGHT / 2) * (below ? 1 : -1),
      width: flagWidth(label),
      height: FLAG_HEIGHT,
    };
  if (kind === 'building')
    return {
      x,
      y,
      width: labelWidth(label),
      height: TEXT_HEIGHT + (icon ? GLYPH_SIZE : 0),
    };
  const size =
    kind === 'letter' ? LETTER_SIZE : kind === 'pin' ? PIN_SIZE : STOP_SIZE;
  return { x, y, width: size, height: size };
}

/** Nunca somem: as letras dos blocos, as placas, o escolhido e os avisos. */
const pinned = ({ kind, selected, badge }: MapMark) =>
  Boolean(kind === 'letter' || kind === 'flag' || selected || badge);

/** O alvo de 48 dp, cortado no meio do caminho até o vizinho. */
function targetOf(box: Box, others: readonly Box[], [x, y]: Point): Target {
  const halfWidth = Math.max(TOUCH, box.width) / 2;
  const halfHeight = Math.max(TOUCH, box.height) / 2;
  let left = box.x - halfWidth,
    right = box.x + halfWidth,
    top = box.y - halfHeight,
    bottom = box.y + halfHeight;
  for (const other of others) {
    if (other === box) continue;
    const dx = other.x - box.x,
      dy = other.y - box.y;
    if (
      Math.abs(dx) >= halfWidth + Math.max(TOUCH, other.width) / 2 ||
      Math.abs(dy) >= halfHeight + Math.max(TOUCH, other.height) / 2
    )
      continue;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0) right = Math.min(right, box.x + dx / 2);
      else left = Math.max(left, box.x + dx / 2);
    } else if (dy > 0) bottom = Math.min(bottom, box.y + dy / 2);
    else top = Math.max(top, box.y + dy / 2);
  }
  return {
    left: left - x,
    top: top - y,
    width: right - left,
    height: bottom - top,
  };
}

/** Os lugares do nome em volta de um ícone de lado `size`. */
function around(size: number, { label, leftward }: MapMark): Box[] {
  const box = { width: labelWidth(label), height: TEXT_HEIGHT };
  const beside = ((size + box.width) / 2 + 2) * (leftward ? -1 : 1);
  const stacked = (size + box.height) / 2 + 1;
  return [
    { ...box, x: beside, y: 0 },
    { ...box, x: -beside, y: 0 },
    { ...box, x: 0, y: stacked },
    { ...box, x: 0, y: -stacked },
  ];
}

/**
 * O que cabe num zoom (`unit`, em metros por dp). Na ordem em que chegam, com
 * o escolhido e os avisos na frente: os ícones, os nomes das ruas, os pontos
 * de ônibus e, por fim, os nomes dos lugares. Arrastar o mapa não muda nada
 * aqui.
 */
export function placeMarks(
  marks: readonly MapMark[],
  streets: readonly StreetLabel[],
  unit: number,
): { marks: PlacedMark[]; streets: PlacedStreet[] } {
  const at = ([x, y]: Point): Point => [x / unit, y / unit];
  const occupied: Box[] = [];
  const free = (box: Box) => !occupied.some(other => overlaps(box, other));

  const shown: { mark: MapMark; anchor: Point; box: Box }[] = [];
  const order = (mark: MapMark) =>
    mark.selected ? 0 : mark.badge ? 1 : mark.kind === 'letter' ? 2 : 3;
  const place = (mark: MapMark) => {
    const anchor = at(mark.point);
    const show = (look: MapMark, box: Box) => {
      occupied.push(box);
      shown.push({ mark: look, anchor, box });
    };
    // o nome de um prédio procura espaço para cima e para baixo no telhado, e
    // vale mais que o ícone em cima dele
    const looks =
      mark.kind === 'building' && mark.icon
        ? [mark, { ...mark, icon: undefined }]
        : [mark];
    for (const look of looks) {
      const box = iconBox(look, ...anchor);
      const found = (mark.kind === 'building' ? ALONG_ROOF : [0])
        .map(step => ({ ...box, y: box.y + step }))
        .find(free);
      if (found) {
        show(look, found);
        return;
      }
    }
    if (pinned(mark)) show(mark, iconBox(mark, ...anchor));
  };
  /** Dá a vez ao nome da rua, que procura onde cobre menos pontos. */
  const yields = (mark: MapMark) => mark.kind === 'stop' && !pinned(mark);
  const stops = marks.filter(yields);
  marks
    .filter(mark => !yields(mark))
    .sort((a, b) => order(a) - order(b))
    .forEach(place);

  const stopBoxes = stops.map(mark => iconBox(mark, ...at(mark.point)));
  const placedStreets = streets.flatMap(({ text, point, angle }) => {
    const [px, py] = at(point);
    const radians = (angle * Math.PI) / 180;
    let best: { name: PlacedStreet; boxes: Box[]; covered: number } | undefined;
    for (const step of ALONG) {
      const name = {
        text,
        angle,
        x: px + Math.cos(radians) * step,
        y: py + Math.sin(radians) * step,
      };
      const boxes = streetBoxes(name);
      if (!boxes.every(free)) continue;
      const covered = stopBoxes.filter(stop =>
        boxes.some(box => overlaps(box, stop)),
      ).length;
      if (!best || covered < best.covered) best = { name, boxes, covered };
      if (!covered) break;
    }
    if (!best) return [];
    occupied.push(...best.boxes);
    return [best.name];
  });
  stops.forEach(place);

  const boxes = shown.map(({ box }) => box);
  return {
    streets: placedStreets,
    marks: shown.map(({ mark, anchor, box }) => {
      const target = targetOf(box, boxes, anchor);
      if (mark.kind === 'letter') return { mark, target };
      if (mark.kind === 'building' || mark.kind === 'flag')
        return {
          mark,
          target,
          label: { ...box, x: box.x - anchor[0], y: box.y - anchor[1] },
        };
      if (mark.kind === 'stop' && !mark.selected) return { mark, target };
      const places = around(box.width, mark);
      const label =
        places.find(spot =>
          free({ ...spot, x: anchor[0] + spot.x, y: anchor[1] + spot.y }),
        ) ?? (mark.selected ? places[2] : undefined);
      if (label)
        occupied.push({
          ...label,
          x: anchor[0] + label.x,
          y: anchor[1] + label.y,
        });
      return { mark, target, label };
    }),
  };
}
