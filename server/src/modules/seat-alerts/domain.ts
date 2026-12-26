import type { PushDevice } from '../../shared/push.ts';

/*
 * O aviso de vaga: o aluno pede, e recebe um aviso quando abre uma vaga na
 * turma lotada que ele espera. O servidor não entra no Aluno Online nem tem a
 * senha de ninguém: quem lê as vagas são os celulares, cada um com a própria
 * conta, e ele só junta os números (sem guardar quem leu) e avisa quem espera.
 */

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const SEAT_ALERT_LIMITS = {
  /** Avisos ligados ao mesmo tempo, por aluno. */
  perStudent: 10,
  /** O nome da disciplina, só para o texto do aviso. */
  name: 120,
  /** Turmas de uma disciplina numa leitura. */
  classes: 200,
  /** O maior número de turma e o de vagas que uma leitura aceita. */
  classNumber: 9999,
  seats: 9999,
  /** Disciplinas que um celular lê numa rodada em segundo plano. */
  readsPerTurn: 3,
} as const;

/** O aviso vale 14 dias: cobre a inscrição e o SAID. */
export const SEAT_ALERT_TTL_MS = 14 * DAY;
/** A leitura some depois do último aviso que podia depender dela. */
export const SEAT_READING_TTL_MS = SEAT_ALERT_TTL_MS + DAY;
/** Uma leitura mais velha que isso não garante mais que a vaga existe. */
export const FRESH_READING_MS = HOUR;
/** Em segundo plano, uma disciplina é lida no máximo a cada 10 minutos. */
export const READ_INTERVAL_MS = 10 * MINUTE;
/** A vez de ler: sem a leitura até aqui, ela passa para outro celular. */
export const TURN_MS = 3 * MINUTE;
/**
 * Entre dois avisos da mesma turma: uma leitura errada de um celular não faz
 * os outros tocarem sem parar.
 */
export const TELL_AGAIN_MS = 10 * MINUTE;
/** O aviso que não chegou em 1 hora já não serve. */
export const OPENING_EXPIRY_MS = HOUR;
/**
 * Sem ninguém ler há 30 minutos, o servidor acorda um iPhone de quem espera
 * (o Android acorda sozinho). Cada iPhone, no máximo a cada 30 minutos: a
 * Apple limita os pushes silenciosos.
 */
export const WAKE_AFTER_MS = 30 * MINUTE;
/** O acordado tem 5 minutos para ler antes de o servidor tentar outro. */
export const WAKE_GAP_MS = 5 * MINUTE;
/** O push silencioso que não chegou em 15 minutos já não serve. */
export const WAKE_EXPIRY_MS = 15 * MINUTE;

/** O código do AO sem a unidade ("IME01-01388" é "1388"), como o app o usa. */
export const SUBJECT_CODE = /^[1-9]\d{0,4}$/;

/** As vagas de uma turma, como estão na página da disciplina. */
export type ClassSeats = { number: number; available: number; taken: number };

/** Uma turma na última leitura. */
export type ReadClass = ClassSeats & {
  /** Desde quando há vaga; `null`: lotada. */
  openedAt: Date | null;
};

/** A última leitura de uma disciplina: só números, sem dizer quem leu. */
export type SeatReading = {
  subject: string;
  classes: ReadClass[];
  readAt: Date;
  /** O índice TTL apaga aqui. */
  expiresAt: Date;
};

/** O aviso de um aluno para uma turma. */
export type SeatAlert = {
  student: string;
  subject: string;
  /** O nome da disciplina, só para o texto do aviso. */
  name: string;
  classNumber: number;
  /** O iPhone que recebe o push; `null` no Android, que pergunta sozinho. */
  device: PushDevice | null;
  createdAt: Date;
  /** O índice TTL apaga aqui. */
  expiresAt: Date;
  /** O último aviso que saiu daqui, ou a vaga que o aluno já viu no app. */
  toldAt: Date | null;
  /** O último push silencioso para o iPhone ler as vagas. */
  wokenAt: Date | null;
};

export const hasSeat = ({ available, taken }: ClassSeats) => taken < available;

/**
 * A leitura nova sobre a anterior: a vaga que já estava aberta guarda a hora
 * em que apareceu, a que abriu agora ganha a de agora e a turma que lotou de
 * novo perde a dela. Assim cada vaga avisa uma vez.
 */
export function nextReading(
  subject: string,
  previous: SeatReading | null,
  classes: readonly ClassSeats[],
  now: Date,
): SeatReading {
  const opened = new Map(
    previous?.classes.map(item => [item.number, item.openedAt]),
  );
  return {
    subject,
    classes: classes.map(({ number, available, taken }) => ({
      number,
      available,
      taken,
      openedAt: hasSeat({ number, available, taken })
        ? (opened.get(number) ?? now)
        : null,
    })),
    readAt: now,
    expiresAt: new Date(now.getTime() + SEAT_READING_TTL_MS),
  };
}

const isFresh = (reading: SeatReading, now: Date) =>
  now.getTime() - reading.readAt.getTime() <= FRESH_READING_MS;

/** As vagas da turma de um aviso na última leitura da disciplina. */
export type SeatView = ClassSeats & {
  readAt: Date;
  /** Desde quando há vaga; `null` também com a leitura velha demais. */
  openedAt: Date | null;
};

export function seatsOf(
  alert: Pick<SeatAlert, 'classNumber'>,
  reading: SeatReading | null,
  now: Date,
): SeatView | null {
  const found = reading?.classes.find(
    item => item.number === alert.classNumber,
  );
  if (!reading || !found) return null;
  return {
    ...found,
    readAt: reading.readAt,
    openedAt: isFresh(reading, now) ? found.openedAt : null,
  };
}

/** A vaga que este aviso ainda não contou ao aluno; `null` sem ela. */
export function openingToTell(
  alert: SeatAlert,
  reading: SeatReading | null,
  now: Date,
): SeatView | null {
  const seats = seatsOf(alert, reading, now);
  if (!seats?.openedAt) return null;
  if (!alert.toldAt) return seats;
  const news =
    seats.openedAt > alert.toldAt &&
    now.getTime() - alert.toldAt.getTime() >= TELL_AGAIN_MS;
  return news ? seats : null;
}

/**
 * O aviso no iPhone, nas palavras do app (`seatMessage`, em
 * src/modules/notifications/domain/messages.ts): o mesmo que o Android mostra.
 */
export const openingText = (
  { name, classNumber }: Pick<SeatAlert, 'name' | 'classNumber'>,
  { taken, available }: Pick<ClassSeats, 'taken' | 'available'>,
) => ({
  title: `Abriu vaga em ${name}`,
  body: `Turma ${classNumber} · ${taken} de ${available} ocupadas. Toque para conferir.`,
});
