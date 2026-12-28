import type { PartialRID, PartialRidResult } from '../models';

const DAY = 24 * 60 * 60 * 1000;
/**
 * Durante a inscrição o portal atualiza o RID Parcial todo dia. Passado esse
 * prazo da última atualização, ele é o retrato de uma inscrição que já
 * acabou (o portal o mantém no menu o período inteiro).
 */
const CURRENT_RID_DAYS = 30;

/** "03/03/2026" (o portal escreve com espaços em volta); fora disso, `null`. */
export function ridUpdatedAt(text: string): Date | null {
  const match = /(\d{2})\/(\d{2})\/(\d{4})/.exec(text);
  if (!match) return null;
  const [, day, month, year] = match.map(Number);
  const date = new Date(year, month - 1, day);
  return date.getDate() === day && date.getMonth() === month - 1 ? date : null;
}

/**
 * O RID Parcial é o da inscrição em curso: tem disciplinas e foi atualizado
 * há no máximo 30 dias. Sem data legível, vale (como antes).
 */
export function isCurrentPartialRid(
  rid: PartialRidResult | undefined,
  now: Date,
): boolean {
  if (!rid?.subjects.length) return false;
  const updated = ridUpdatedAt(rid.updatedAt);
  return (
    !updated || now.getTime() - updated.getTime() <= CURRENT_RID_DAYS * DAY
  );
}

/** Há um RID Parcial, mas de uma inscrição que já acabou. */
export function isPastPartialRid(
  rid: PartialRidResult | undefined,
  now: Date,
): boolean {
  return Boolean(rid?.subjects.length) && !isCurrentPartialRid(rid, now);
}

/** Onde um pedido está na fila da turma. */
export type RidStanding =
  /** Dentro das vagas; `slack` são os lugares até a última vaga. */
  | { kind: 'in'; slack: number | null }
  /** Fora das vagas; `missing` são os lugares que faltam para entrar. */
  | { kind: 'out'; missing: number | null }
  /** O portal não deu posição ("Aguardando", "Indeferida: choque de…"). */
  | { kind: 'none' };

const ACCEPTED = /^(?:classificad|deferid|aceit)/i;
const REFUSED =
  /^(?:excedente|desclassificad|n[ãa]o\s|indeferid|recusad|cancelad|exclu[ií]d)/i;

/** A situação que o portal escreveu é uma recusa. */
export function isRidRefusal(status: string): boolean {
  return REFUSED.test(status.trim());
}

/**
 * A situação do portal decide; sem uma que se conheça, decide a conta entre a
 * posição e as vagas. Quando os dois não batem, não há número de lugares.
 */
export function ridStanding({
  position,
  available,
  status,
}: Pick<PartialRID, 'position' | 'available' | 'status'>): RidStanding {
  if (position <= 0) return { kind: 'none' };
  const room = available - position;
  const inside =
    ACCEPTED.test(status.trim()) || (!isRidRefusal(status) && room >= 0);
  return inside
    ? { kind: 'in', slack: room >= 0 ? room : null }
    : { kind: 'out', missing: room < 0 ? -room : null };
}

type RidEntry<Kind extends RidStanding['kind']> = {
  subject: PartialRID;
  standing: Extract<RidStanding, { kind: Kind }>;
};

export type RidGroups = {
  /** Fora das vagas, de quem está mais perto de entrar ao mais longe. */
  outside: RidEntry<'out'>[];
  /** Sem posição, na ordem do portal. */
  unplaced: RidEntry<'none'>[];
  /** Dentro das vagas, de quem tem menos folga a quem tem mais. */
  inside: RidEntry<'in'>[];
};

/** Os pedidos separados pelo que o aluno quer saber: entrou ou não. */
export function groupRid(subjects: readonly PartialRID[]): RidGroups {
  const groups: RidGroups = { outside: [], unplaced: [], inside: [] };
  subjects.forEach(subject => {
    const standing = ridStanding(subject);
    if (standing.kind === 'in') groups.inside.push({ subject, standing });
    else if (standing.kind === 'out')
      groups.outside.push({ subject, standing });
    else groups.unplaced.push({ subject, standing });
  });
  groups.outside.sort(
    (a, b) =>
      (a.standing.missing ?? Infinity) - (b.standing.missing ?? Infinity) || 0,
  );
  groups.inside.sort(
    (a, b) => (a.standing.slack ?? 0) - (b.standing.slack ?? 0),
  );
  return groups;
}
