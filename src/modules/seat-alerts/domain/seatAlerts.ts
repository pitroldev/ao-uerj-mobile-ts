import type { SubjectInfo } from '@root/modules/academics/domain/models';

/*
 * O aviso de vaga: o aluno pede, na página da disciplina, e recebe um aviso
 * quando abre uma vaga na turma lotada que ele espera. Quem lê as vagas no
 * Aluno Online são os celulares, cada um com a própria conta; o servidor
 * junta os números e avisa quem espera (server/src/modules/seat-alerts).
 */

/** Avisos ligados ao mesmo tempo, por aluno (o limite do servidor). */
export const MAX_SEAT_ALERTS = 10;
/** O maior número de turma e o de vagas que o servidor aceita. */
const MAX_COUNT = 9999;

/** As vagas de uma turma, como estão na página da disciplina. */
export type ClassSeats = {
  classNumber: number;
  available: number;
  taken: number;
};

/** A turma que o aluno espera. */
export type SeatAlertTarget = {
  /** O código sem a unidade ("1388"), o de `normalizeSubjectId`. */
  subjectId: string;
  classNumber: number;
};

export type SeatAlert = SeatAlertTarget & {
  subjectName: string;
  /** Quando o aviso acaba sozinho (ms). */
  expiresAt: number;
  /** A última leitura da turma; `null`: ninguém leu ainda. */
  seats:
    | (Pick<ClassSeats, 'available' | 'taken'> & {
        readAt: number;
        /**
         * Desde quando há vaga: o mesmo valor enquanto a vaga dura. `null` com
         * a turma lotada ou a leitura velha demais para garantir a vaga.
         */
        openedAt: number | null;
      })
    | null;
};

/** Os avisos do aluno e as disciplinas que alguém espera. */
export type SeatAlertList = { alerts: SeatAlert[]; watched: string[] };

/** Já há avisos demais ligados (`MAX_SEAT_ALERTS`). */
export class SeatAlertLimitError extends Error {
  constructor() {
    super('seat_alert_limit');
    this.name = 'SeatAlertLimitError';
  }
}

export const alertKey = ({ subjectId, classNumber }: SeatAlertTarget) =>
  `${subjectId}:${classNumber}`;

/** Sem vaga sobrando: "Lotada" e "Sem vagas" na página da disciplina. */
export const isFull = ({
  available,
  taken,
}: Pick<ClassSeats, 'available' | 'taken'>) => taken >= available;

const isCount = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= MAX_COUNT;

/** As vagas ocupadas de cada turma; a turma sem os números fica de fora. */
export function classSeats(
  subject: Pick<SubjectInfo, 'classes'>,
): ClassSeats[] {
  return (subject.classes ?? []).flatMap(({ classNumber, vacancies }) => {
    const { available, taken } = vacancies?.uerj ?? {};
    return isCount(classNumber) && isCount(available) && isCount(taken)
      ? [{ classNumber, available, taken }]
      : [];
  });
}
