import type { PushDevice } from '../../shared/push.ts';
import type { StudentActor } from '../students/ports.ts';
import type { ClassSeats, SeatAlert, SeatReading, SeatView } from './domain.ts';

/** Um aviso como o aluno o vê, com a última leitura da turma. */
export type SeatAlertView = Pick<
  SeatAlert,
  'subject' | 'name' | 'classNumber' | 'expiresAt'
> & {
  /** `null`: ninguém leu a turma ainda. */
  seats: SeatView | null;
};

/** Os avisos do aluno e as disciplinas que alguém espera. */
export type SeatAlertsView = {
  alerts: SeatAlertView[];
  watched: string[];
};

/** O pedido de aviso de uma turma. */
export type SeatAlertRequest = Pick<
  SeatAlert,
  'subject' | 'name' | 'classNumber' | 'device'
>;

/** As vagas de uma disciplina, lidas agora num celular. */
export type SeatReport = {
  subject: string;
  classes: ClassSeats[];
  /** Lidas com o app na tela: o aluno já viu a vaga, e o aviso dele não sai. */
  seen: boolean;
};

/** Porta de entrada: os avisos de vaga, só com a sessão de aluno. */
export interface SeatAlerts {
  mine(actor: StudentActor): Promise<SeatAlertsView>;
  /**
   * Liga (ou renova) o aviso de uma turma. 409 `seat_alert_limit` com avisos
   * demais e 503 `push_unavailable` para um iPhone sem o APNs.
   */
  ask(request: SeatAlertRequest, actor: StudentActor): Promise<SeatAlertsView>;
  cancel(
    alert: Pick<SeatAlert, 'subject' | 'classNumber'>,
    actor: StudentActor,
  ): Promise<SeatAlertsView>;
  /** O token novo do iPhone de quem tem avisos (o app manda a cada abertura). */
  setDevice(device: PushDevice, actor: StudentActor): Promise<void>;
  /**
   * As vagas que um celular leu. Só conta a disciplina que alguém espera, e
   * nada diz quem leu.
   */
  report(report: SeatReport, actor: StudentActor): Promise<SeatAlertsView>;
  /**
   * A rodada em segundo plano de um celular que espera: os avisos dele e, com
   * `read`, as disciplinas dele que é a vez deste celular ler agora.
   */
  takeTurn(
    options: { read: boolean },
    actor: StudentActor,
  ): Promise<SeatAlertsView & { read: string[] }>;
  /**
   * A rodada do servidor (a cada minuto, das 7h às 22h): avisa os iPhones das
   * vagas abertas e acorda um deles quando ninguém lê uma disciplina há meia
   * hora. Devolve quantos avisos saíram.
   */
  deliver(): Promise<number>;
  /** O aluno saiu da conta ou foi banido: os avisos dele acabam. */
  dropStudent(studentId: string): Promise<void>;
}

/** Porta de saída: os avisos, um por aluno e turma. */
export interface SeatAlertRepository {
  /** Os do aluno que valem em `now`, do mais novo ao mais antigo. */
  listOf(student: string, now: Date): Promise<SeatAlert[]>;
  /** As disciplinas que alguém espera em `now`. */
  listSubjects(now: Date): Promise<string[]>;
  /** Os que valem em `now` e têm um iPhone para avisar. */
  listReachable(now: Date): Promise<SeatAlert[]>;
  /**
   * Grava o aviso novo ou renova o que existe, sem mexer no que ele já
   * contou. O mesmo token com outro aluno sai do outro: um dono por token.
   */
  put(alert: Omit<SeatAlert, 'toldAt' | 'wokenAt'>): Promise<void>;
  remove(
    alert: Pick<SeatAlert, 'student' | 'subject' | 'classNumber'>,
  ): Promise<void>;
  removeAll(student: string): Promise<void>;
  /** Troca o iPhone de todos os avisos do aluno (um dono por token). */
  setDevice(student: string, device: PushDevice): Promise<void>;
  /** A Apple recusou o token de vez: os avisos ficam, sem o iPhone. */
  forgetDevice(student: string, token: string): Promise<void>;
  /**
   * Marca o aviso como contado em `now`, se ninguém contou desde que ele foi
   * lido: dois envios juntos (as duas cores do azul/verde) não avisam duas
   * vezes.
   */
  claimTell(alert: SeatAlert, now: Date): Promise<boolean>;
  /** O aviso de `now` não chegou: volta ao que era. */
  restoreTell(alert: SeatAlert, now: Date): Promise<void>;
  /** O aluno já viu as vagas destas turmas no app. */
  markSeen(
    student: string,
    subject: string,
    classNumbers: readonly number[],
    now: Date,
  ): Promise<void>;
  /** Marca que o iPhone do aluno foi acordado, se não foi desde `since`. */
  claimWake(student: string, now: Date, since: Date): Promise<boolean>;
}

/** Porta de saída: a última leitura de cada disciplina, sem dizer de quem. */
export interface SeatReadingRepository {
  list(subjects: readonly string[]): Promise<Map<string, SeatReading>>;
  /** Grava a leitura; a vez de quem lia acaba. */
  save(reading: SeatReading): Promise<void>;
  /**
   * Dá a vez de ler a disciplina até `until`, se ninguém a leu desde
   * `readBefore` e a vez de outro celular não está correndo. A disciplina que
   * ninguém leu ainda também tem vez (`expiresAt`: quando a anotação some).
   */
  claimTurn(
    subject: string,
    times: { now: Date; readBefore: Date; until: Date; expiresAt: Date },
  ): Promise<boolean>;
}
