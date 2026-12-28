import type { PartialRID } from '@root/modules/academics/domain/models';

/*
 * A fila de uma turma desenhada: uma bolinha por pedido, as vagas que sobram
 * vazadas, um traço na última vaga e o aluno no lugar dele.
 */

type Queue = Pick<PartialRID, 'available' | 'requested' | 'position'>;

/** Filas até este tamanho dividem a mesma escala, e dá para comparar uma com a outra. */
const SHARED_LENGTH = 60;
const DOT = 2.4;
/** O raio da bolinha em relação ao lugar que cada pessoa ocupa. */
const DOT_FILL = 0.36;
/** Mais apertadas que isso, as bolinhas viram um borrão: entra a faixa. */
const MIN_STEP = 3.4;
export const YOU = 6.5;
/** O vão entre o aluno e a bolinha vizinha. */
const DOT_GAP = 1;
/** O vão entre o aluno e o meio do traço da última vaga. */
const LIMIT_GAP = 2.5;

const queueLength = ({ available, requested, position }: Queue): number =>
  Math.max(available, requested, position, 1);

/** A escala comum às filas da tela, em pessoas. */
export function sharedLength(queues: readonly Queue[]): number {
  return Math.min(SHARED_LENGTH, Math.max(1, ...queues.map(queueLength)));
}

export type QueueShape = {
  /** Raio das bolinhas; `null` quando elas não cabem e a fila vira faixa. */
  dot: number | null;
  /** O centro de cada pedido, menos o que o aluno cobre. */
  people: number[];
  /** O centro de cada vaga que sobra depois do último pedido. */
  free: number[];
  /** Onde acabam os pedidos e as vagas. */
  requestedEnd: number;
  availableEnd: number;
  /** O traço da última vaga: só com mais pedidos do que vagas. */
  limit: number | null;
  /** O centro do aluno. */
  you: number;
};

/** A fila em `width` dp, na escala de `shared` pessoas (ou na dela, se for maior). */
export function queueShape(
  queue: Queue,
  width: number,
  shared: number,
): QueueShape {
  const { available, requested, position } = queue;
  const length = queueLength(queue);
  const step = width / Math.max(shared, length);
  const center = (place: number) => (place - 0.5) * step;
  const limit = requested > available ? available * step : null;

  let you = center(position);
  if (limit !== null) {
    // o aluno fica sempre do lado certo do traço, mesmo colado nele
    const gap = YOU + LIMIT_GAP;
    you =
      position <= available
        ? Math.min(you, limit - gap)
        : Math.max(you, limit + gap);
  }

  const dot = step < MIN_STEP ? null : Math.min(DOT, step * DOT_FILL);
  const people: number[] = [];
  const free: number[] = [];
  if (dot !== null) {
    const covered = YOU + dot + DOT_GAP;
    for (let place = 1; place <= Math.max(available, requested); place += 1) {
      const x = center(place);
      if (Math.abs(x - you) >= covered)
        (place > requested ? free : people).push(x);
    }
  }
  return {
    dot,
    people,
    free,
    requestedEnd: requested * step,
    availableEnd: available * step,
    limit,
    you,
  };
}

const LABEL_GAP = 8;

/**
 * Onde ficam "35 vagas" (acaba no traço) e "você" (começa no aluno), sem um
 * passar por cima do outro nem da borda. `null` quando não cabe.
 */
export function labelSpots(
  { limit, you }: Pick<QueueShape, 'limit' | 'you'>,
  width: number,
  labels: { limit: number; you: number },
): { limit: number | null; you: number | null } {
  const limitLeft = limit === null ? null : Math.max(0, limit - labels.limit);
  const free = limitLeft === null ? 0 : limitLeft + labels.limit + LABEL_GAP;
  const youLeft = Math.min(width - labels.you, Math.max(you - YOU, free));
  return { limit: limitLeft, you: youLeft >= free ? youLeft : null };
}
