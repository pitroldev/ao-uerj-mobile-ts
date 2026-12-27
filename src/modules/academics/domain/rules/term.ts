import { campusOf, classCampus } from '@root/modules/campus/domain/campus';

/**
 * Datas de um período letivo, do calendário acadêmico da UERJ. O portal não as
 * informa: vêm do aviso remoto (`terms`). Cada dia é "AAAA-MM-DD".
 */
export type AcademicTerm = {
  /** "2026.2", como o portal escreve. */
  period: string;
  /** Primeiro e último dia de aula. */
  from: string;
  until: string;
  /** Dias sem aula: feriados, recesso e férias. */
  breaks: TermBreak[];
};

export type TermBreak = {
  from: string;
  until: string;
  /** Feriado municipal: só para as aulas nesta cidade (`classCity`). */
  city?: string;
};

/**
 * A cidade de uma aula, para os feriados municipais: a do campus dela.
 * Teresópolis tem aulas da UERJ, mas não é um campus da graduação.
 */
export function classCity(
  location: string | null | undefined,
  subjectId?: string | null,
): string {
  return /teres[oó]polis/i.test(location ?? '')
    ? 'Teresópolis'
    : campusOf(classCampus(location, subjectId)).city;
}

/**
 * As datas do período do aluno. O portal nem sempre informa o semestre
 * ("current"): aí vale o primeiro que ainda não acabou.
 */
export function termOf(
  terms: readonly AcademicTerm[],
  period: string,
  today: string,
): AcademicTerm | null {
  const candidates =
    period === 'current'
      ? terms
          .filter(term => term.until >= today)
          .sort((a, b) => a.from.localeCompare(b.from))
      : terms.filter(term => term.period === period);
  return candidates[0] ?? null;
}

/** Tem aula neste dia, nesta cidade. */
export function hasClassesOn(
  { from, until, breaks }: Pick<AcademicTerm, 'from' | 'until' | 'breaks'>,
  date: string,
  city: string,
): boolean {
  return (
    date >= from &&
    date <= until &&
    !breaks.some(
      pause =>
        date >= pause.from &&
        date <= pause.until &&
        (!pause.city || pause.city === city),
    )
  );
}
