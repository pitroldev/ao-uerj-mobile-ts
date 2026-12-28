import { TIME_DICTIONARY } from '@utils/constants/time';
import type {
  Horario,
  SubjectClassesSchedule,
  SubjectsTaken,
} from '@root/modules/academics/domain/models';
import type { WeekDay } from '@root/types/dateStuff';

/**
 * Formatação da tela de detalhe da disciplina (só apresentação): horários
 * agrupados, quantas vagas sobram, requisitos já cumpridos e o link da ementa.
 */

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "Segunda", "Segunda e Quarta", "Segunda, Quarta e Sexta". */
export function joinPt(items: string[]): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

const WEEK_ORDER: WeekDay[] = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo',
];

type ScheduleGroup = {
  /** "Segunda e Quarta · 8:50–10:30". */
  text: string;
  /** "Segunda e Quarta, 8:50 às 10:30". */
  accessibilityLabel: string;
};

/**
 * Agrupa os horários da turma por intervalo de tempos, juntando os dias que
 * repetem o mesmo intervalo: "Segunda e Quarta · 8:50–10:30". O tempo que o
 * app não conhece aparece como veio ("X9").
 */
export function groupSchedule(schedule: Horario[] = []): ScheduleGroup[] {
  const groups: { key: string; days: WeekDay[]; start: string; end: string }[] =
    [];
  schedule.forEach(entry => {
    (Object.keys(entry) as WeekDay[]).forEach(day => {
      (entry[day] ?? []).forEach(block => {
        if (!block?.length) return;
        const start = block[0];
        const end = block[block.length - 1];
        const key = `${start}-${end}`;
        const group = groups.find(g => g.key === key);
        if (!group) groups.push({ key, days: [day], start, end });
        else if (!group.days.includes(day)) group.days.push(day);
      });
    });
  });

  return groups.map(({ days, start, end }) => {
    const sorted = [...days].sort(
      (a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b),
    );
    const from = TIME_DICTIONARY[start]?.[0];
    const to = TIME_DICTIONARY[end]?.[1];
    const known = Boolean(from && to);
    const slots = start === end ? start : `${start}–${end}`;
    const dayText = joinPt(sorted);
    return {
      text: `${dayText} · ${known ? `${from}–${to}` : slots}`,
      accessibilityLabel: `${dayText}, ${known ? `${from} às ${to}` : slots}`,
    };
  });
}

/** Mais lugares que isso não cabem no desenho: fica só o número. */
const MAX_SEATS_DRAWN = 160;

export type SeatInfo = {
  /** "28 vagas", "Lotada" ou, sem lugar oferecido, "Sem vagas". */
  headline: string;
  /** "de 40"; na lotada, "30 de 30"; `null` sem lugar oferecido. */
  detail: string | null;
  full: boolean;
  /** Os lugares do desenho; `null` quando não há o que desenhar. */
  seats: { taken: number; total: number } | null;
  /** "28 vagas de 40", "Lotada, 30 de 30". */
  accessibilityLabel: string;
};

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** Quantas vagas sobram na turma; `null` quando o portal não diz. */
export function seatInfo({
  vacancies,
}: Pick<SubjectClassesSchedule, 'vacancies'>): SeatInfo | null {
  const { taken, available: total } = vacancies?.uerj ?? {};
  if (!isCount(taken) || !isCount(total)) return null;
  if (total === 0)
    return {
      headline: 'Sem vagas',
      detail: null,
      full: true,
      seats: null,
      accessibilityLabel: 'Sem vagas',
    };
  const seats =
    total > MAX_SEATS_DRAWN ? null : { taken: Math.min(taken, total), total };
  if (taken >= total)
    return {
      headline: 'Lotada',
      detail: `${taken} de ${total}`,
      full: true,
      seats,
      accessibilityLabel: `Lotada, ${taken} de ${total}`,
    };
  const headline = plural(total - taken, 'vaga', 'vagas');
  return {
    headline,
    detail: `de ${total}`,
    full: false,
    seats,
    accessibilityLabel: `${headline} de ${total}`,
  };
}

/** "36 pediram na inscrição"; `null` quando o portal não diz. */
export function requestsText({
  vacancies,
}: Pick<SubjectClassesSchedule, 'vacancies'>): string | null {
  const requests = vacancies?.uerj?.requestedTaken;
  if (!isCount(requests)) return null;
  if (requests === 0) return 'Ninguém pediu na inscrição';
  return `${requests} ${requests === 1 ? 'pediu' : 'pediram'} na inscrição`;
}

/** Requisito de trava de créditos (não é uma disciplina; não abre detalhe). */
export function isCreditLock(id: string | number): boolean {
  return String(id).toUpperCase().includes('TRAVA');
}

/**
 * "Aprovado em 2025.2" (ou "Isento") quando o histórico salvo mostra o
 * requisito cumprido; `null` caso contrário.
 */
export function requirementMet(
  id: string,
  history?: SubjectsTaken[],
): string | null {
  const hit = history?.find(
    item =>
      item.id === id &&
      (item.status === 'APPROVED' || item.status === 'EXEMPT'),
  );
  if (!hit) return null;
  if (hit.status === 'EXEMPT') return 'Isento';
  return hit.period ? `Aprovado em ${hit.period}` : 'Aprovado';
}

/** Endereço da ementa no ementário da UERJ (só o número do código). */
export function syllabusUrl(code: string | number): string {
  return `https://www.ementario.uerj.br/ementa.php?cdg_disciplina=${String(code)
    .split('-')
    .pop()}`;
}
