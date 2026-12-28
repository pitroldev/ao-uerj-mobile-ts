/** O desenho do plano (`PlanDrawing`): só as contas, sem React. */
import { textWidth } from '@features/AttendedClassesSchedule/weekImage/textMetrics';
import { periodAfter } from '@root/modules/graduation/domain/periods';

/** O capelo, no alto: menor nas colunas estreitas, para não tapar as vizinhas. */
const CAP = 42;
const SMALL_CAP = 34;
/** Os textos do desenho. */
export const LABEL = 12;
const NOW = 'agora';
const DEADLINE = 'prazo';
/** O chão verde entre a formatura e o prazo. */
export const SLACK_HEIGHT = 12;

const LABEL_LINE = 16;
/** Entre o capelo e o que vem embaixo dele. */
const CAP_GAP = 4;
/** Um quadrado e o vão até o de cima; as pilhas altas diminuem os dois. */
const STEP = 15;
const TALLEST = 150;
const SHORTEST = 64;
const DEADLINE_LINE = 92;

/** Largura de uma coluna: a maior, a que ainda se lê bem e a menor. */
const WIDEST = 36;
const COMFORTABLE = 22;
const NARROWEST = 13;
/** O corte do eixo ("//"), onde ele pula períodos. */
const CUT = 16;
const LABEL_GAP = 5;

export type DrawingInput = {
  width: number;
  /** Escala dos textos: a fonte do sistema. */
  scale: number;
  /** Aprovadas em cada período passado, do primeiro ao último. */
  past: readonly number[];
  /** Disciplinas em curso. */
  now: number;
  /** Quantas disciplinas em cada período, em cada formatura possível. */
  plans: readonly (readonly number[])[];
  /** Períodos que ainda cabem no prazo, depois do em curso. */
  deadline: number | null;
};

/**
 * As colunas são os períodos: 0 é o em curso, as negativas já passaram e, de 1
 * em diante, vêm as do plano.
 */
export type DrawingFrame = {
  width: number;
  height: number;
  scale: number;
  first: number;
  last: number;
  /** Onde começa a primeira coluna. */
  left: number;
  /** Largura de uma coluna. */
  pitch: number;
  /** O diâmetro do capelo. */
  cap: number;
  /** Um quadrado, e quanto o de cima sobe. */
  box: { width: number; height: number };
  step: number;
  /** A linha do chão. */
  floor: number;
  /** Os períodos antigos que não couberam. */
  hidden: number;
  deadline: {
    /** A linha tracejada, no fim do último período do prazo. */
    x: number;
    top: number;
    /** O meio do corte do eixo, com o prazo longe. */
    cut: number | null;
    /** O meio da coluna do prazo e quantos períodos depois do em curso ela é. */
    column: number;
    index: number;
    /** O plano passa do prazo: a linha cai no meio das colunas. */
    inside: boolean;
  } | null;
};

/**
 * O prazo costuma ficar muito depois da formatura. Desenhar cada período até
 * ele espremeria os que importam: quando as colunas ficam estreitas, o eixo
 * pula do último período possível direto para o do prazo, no canto.
 */
export function drawingFrame({
  width,
  scale,
  past,
  now,
  plans,
  deadline,
}: DrawingInput): DrawingFrame {
  const font = LABEL * scale;
  const last = Math.max(1, ...plans.map(plan => plan.length));
  const inside = deadline !== null && deadline < last;
  // a palavra "prazo" fica à direita da linha, onde nada passa
  const word = Math.ceil(textWidth(DEADLINE, 'Inter-Medium', font)) + LABEL_GAP;
  const far =
    deadline !== null &&
    deadline > last + 1 &&
    (width - word) / (past.length + 1 + deadline) < COMFORTABLE;
  const year = Math.ceil(textWidth('2000', 'Inter-Medium', font)) + 4;
  let side = 0;
  if (far) side = CUT + year;
  else if (deadline !== null && !inside) side = word;
  const ahead = deadline === null || far ? last : Math.max(last, deadline);

  // os períodos do plano sempre aparecem; os antigos, enquanto couberem
  const room = (reserve: number) =>
    Math.max(0, Math.floor((width - side - reserve) / NARROWEST) - 1 - ahead);
  const kept =
    past.length > room(0) ? Math.min(past.length, room(CUT)) : past.length;
  const hidden = past.length - kept;
  const left = hidden ? CUT : 0;
  const pitch = Math.min(WIDEST, (width - side - left) / (kept + 1 + ahead));
  const right = (column: number) => left + (column + kept + 1) * pitch;

  const highest = Math.max(1, now, ...past.slice(hidden), ...plans.flat());
  const step = Math.min(STEP, TALLEST / highest);
  const gap = step >= 10 ? 3 : step >= 5 ? 2 : 1;
  const stack = Math.max(SHORTEST, highest * step);
  const line = LABEL_LINE * scale;
  const cap = pitch < COMFORTABLE ? SMALL_CAP : CAP;
  const floor = Math.round(cap + CAP_GAP + line + stack);

  return {
    width,
    height: Math.ceil(floor + 2 * line + 9),
    scale,
    first: -kept,
    last: ahead,
    left,
    pitch,
    cap,
    box: {
      width: pitch - (pitch >= 20 ? 6 : pitch >= 15 ? 4 : 3),
      height: step - gap,
    },
    step,
    floor,
    hidden,
    deadline:
      deadline === null
        ? null
        : {
            x: far ? width - 1 : Math.max(left, right(deadline)),
            top: floor - (inside ? stack : Math.min(stack, DEADLINE_LINE)),
            cut: far ? (right(last) + width - year) / 2 : null,
            column: far ? width - year / 2 : right(deadline) - pitch / 2,
            index: deadline,
            inside,
          },
  };
}

/** O meio de uma coluna. */
export function columnX(frame: DrawingFrame, column: number): number {
  return frame.left + (column - frame.first + 0.5) * frame.pitch;
}

/** O alto de uma pilha com tantos quadrados. */
export function stackTop(frame: DrawingFrame, squares: number): number {
  return squares
    ? frame.floor - (squares - 1) * frame.step - frame.box.height
    : frame.floor;
}

export type DrawingLabel = {
  text: string;
  x: number;
  /** A linha de base. */
  y: number;
  anchor: 'start' | 'middle' | 'end';
  /** O quanto ele ocupa, de um lado ao outro. */
  from: number;
  to: number;
};

function labelAt(
  text: string,
  x: number,
  y: number,
  anchor: DrawingLabel['anchor'],
  width: number,
): DrawingLabel {
  const from =
    anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return { text, x, y, anchor, from, to: from + width };
}

/**
 * "agora", em cima da coluna em curso. Com as colunas estreitas a palavra
 * passa da coluna: ela vai para o lado das passadas, sem sair do desenho, e sobe
 * até não encostar em nenhuma pilha.
 */
export function nowLabel(
  frame: DrawingFrame,
  { past, now, plans }: Pick<DrawingInput, 'past' | 'now' | 'plans'>,
): DrawingLabel {
  const width = textWidth(NOW, 'Inter-SemiBold', LABEL * frame.scale);
  const centre = columnX(frame, 0);
  const half = frame.box.width / 2;
  const anchor =
    width / 2 <= frame.pitch / 2 ? 'middle' : frame.first < 0 ? 'end' : 'start';
  const x =
    anchor === 'middle'
      ? centre
      : anchor === 'end'
        ? centre + half
        : centre - half;
  const aside = labelAt(NOW, x, 0, anchor, width);
  const label = aside.from < 0 ? labelAt(NOW, 0, 0, 'start', width) : aside;
  let highest = now;
  for (let column = frame.first; column <= frame.last; column += 1) {
    const middle = columnX(frame, column);
    if (middle + half <= label.from || middle - half >= label.to) continue;
    if (column < 0) {
      highest = Math.max(highest, past[past.length + column] ?? 0);
    } else if (column > 0) {
      highest = Math.max(highest, ...plans.map(plan => plan[column - 1] ?? 0));
    }
  }
  return { ...label, y: stackTop(frame, highest) - LABEL_GAP };
}

/** O fio de "agora" até a coluna em curso, quando a palavra precisou subir. */
export function nowLeader(
  frame: DrawingFrame,
  now: number,
  label: DrawingLabel,
): { x: number; from: number; to: number } | null {
  const from = label.y + LABEL_GAP;
  const to = stackTop(frame, now) - LABEL_GAP / 2;
  return to - from < frame.step ? null : { x: columnX(frame, 0), from, to };
}

/** "prazo", ao lado da linha tracejada (ou em cima dela, entre as colunas). */
export function deadlineLabel(frame: DrawingFrame): DrawingLabel | null {
  const { deadline } = frame;
  if (!deadline) return null;
  const font = LABEL * frame.scale;
  const width = textWidth(DEADLINE, 'Inter-Medium', font);
  if (deadline.inside) {
    const fits = deadline.x - width >= 0;
    return labelAt(
      DEADLINE,
      fits ? deadline.x : 0,
      deadline.top - LABEL_GAP,
      fits ? 'end' : 'start',
      width,
    );
  }
  const y = deadline.top + font * 0.75;
  return deadline.cut === null
    ? labelAt(DEADLINE, deadline.x + LABEL_GAP, y, 'start', width)
    : labelAt(DEADLINE, deadline.x - LABEL_GAP, y, 'end', width);
}

/** O semestre de cada coluna e, embaixo, o ano. */
export function axisLabels(
  frame: DrawingFrame,
  current: string | null,
): { semesters: DrawingLabel[]; years: DrawingLabel[] } {
  const { deadline, first, last, scale } = frame;
  const font = LABEL * scale;
  const rows = [
    frame.floor + 3 + font,
    frame.floor + 6 + LABEL_LINE * scale + font,
  ];
  const columns = Array.from({ length: last - first + 1 }, (_, offset) => ({
    column: first + offset,
    x: columnX(frame, first + offset),
  }));
  if (deadline && deadline.cut !== null)
    columns.push({ column: deadline.index, x: deadline.column });

  if (current === null) {
    return {
      semesters: columns
        .filter(({ column }) => column > 0)
        .map(({ column, x }) =>
          labelAt(
            String(column),
            x,
            rows[0],
            'middle',
            textWidth(String(column), 'Inter-Regular', font),
          ),
        ),
      years: [],
    };
  }

  const semesters: DrawingLabel[] = [];
  const spans = new Map<string, { from: number; to: number; now: number }>();
  for (const { column, x } of columns) {
    const [year, semester] = (periodAfter(current, column) ?? '.').split('.');
    semesters.push(
      labelAt(
        semester,
        x,
        rows[0],
        'middle',
        textWidth(semester, 'Inter-Regular', font),
      ),
    );
    const span = spans.get(year);
    spans.set(year, {
      from: span?.from ?? x,
      to: x,
      now: Math.min(span?.now ?? Infinity, Math.abs(column)),
    });
  }
  const width = textWidth('2000', 'Inter-Medium', font);
  const all = [...spans].map(([year, { from, to, now }]) => ({
    now,
    label: labelAt(
      year,
      Math.min(Math.max((from + to) / 2, width / 2), frame.width - width / 2),
      rows[1],
      'middle' as const,
      width,
    ),
  }));
  // sem lugar para todos, ficam o do prazo, o de agora e os que cabem dali
  const end = deadline && deadline.cut !== null ? all.pop() : undefined;
  const years = end ? [end.label] : [];
  for (const { label } of [...all].sort((a, b) => a.now - b.now)) {
    if (
      years.every(
        other =>
          label.to + LABEL_GAP <= other.from ||
          label.from >= other.to + LABEL_GAP,
      )
    )
      years.push(label);
  }
  return { semesters, years };
}

/** A formatura mais perto de um ponto do desenho. */
export function nearestStop(stops: readonly number[], x: number): number {
  'worklet';
  let nearest = 0;
  for (let index = 1; index < stops.length; index += 1) {
    if (Math.abs(stops[index] - x) < Math.abs(stops[nearest] - x))
      nearest = index;
  }
  return nearest;
}
