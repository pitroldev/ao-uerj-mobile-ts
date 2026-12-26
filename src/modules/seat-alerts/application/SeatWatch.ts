import type { AcademicRecordsPort } from '@root/modules/academics/application/ports';
import type { SubjectInfo } from '@root/modules/academics/domain/models';
import {
  pageOutcome,
  signInOutcome,
} from '@root/modules/notifications/application/portalOutcome';
import {
  isDue,
  isQuietTime,
  PAUSE_AFTER_REFUSAL,
  type CheckOutcome,
} from '@root/modules/notifications/domain/checkState';
import {
  seatMessage,
  type NotificationContent,
} from '@root/modules/notifications/domain/messages';
import type { ErrorCode } from '@root/shared/errors/AppError';
import { alertKey, classSeats } from '../domain/seatAlerts';
import type { SeatAlertsServerPort } from './ports';
import type { SavedSeatAlerts } from './SavedSeatAlerts';

const MINUTE = 60 * 1000;
/**
 * Entre duas leituras do portal por este celular: a tarefa roda a cada 15
 * minutos, e ele lê numa rodada sim, noutra não.
 */
const READ_INTERVAL_MS = 25 * MINUTE;
/**
 * Depois de uma recusa, o celular deixa o portal em paz. Senha recusada: o
 * mesmo tempo da verificação de notas. Bloqueio ou consultas demais: menos,
 * porque a vaga some rápido e a inscrição dura poucos dias.
 */
const PAUSES: Partial<Record<CheckOutcome, number>> = {
  'signed-out': PAUSE_AFTER_REFUSAL,
  blocked: 120 * MINUTE,
};

type Dependencies = {
  server: Pick<SeatAlertsServerPort, 'takeTurn' | 'report'>;
  saved: SavedSeatAlerts;
  records: Pick<AcademicRecordsPort, 'getSubjectDetails'>;
  /** Guarda a página lida no cache que as telas usam. */
  remember: (subjectId: string, subject: SubjectInfo) => void;
  /**
   * O aviso do celular (Android). `null` no iPhone: quem avisa é o servidor,
   * por push, e a rodada só lê.
   */
  notify: ((content: NotificationContent) => Promise<void>) | null;
  setWatch: (on: boolean) => Promise<void>;
  /** Conta salva, lida sem o portal. */
  savedScope: () => Promise<string | null>;
  /** A senha salva foi recusada há pouco na verificação de notas. */
  signInPaused: (scope: string) => Promise<boolean>;
  disabled: () => boolean;
  now: () => number;
};

export type SeatRound = {
  /**
   * O login da rodada, só quando é a vez deste celular ler. Devolve o motivo
   * quando não entrou; `null` com a conta pronta.
   */
  signIn: () => Promise<{ code: ErrorCode | null } | null>;
  /** O portal acabou de não responder: a rodada só pergunta ao servidor. */
  portalDown: boolean;
  signal?: AbortSignal;
};

/**
 * O aviso de vaga com o app fechado, na tarefa do aparelho de 15 em 15
 * minutos (no iPhone, quando o servidor ou o iOS a acordam). Só trabalha para
 * quem espera vaga, das 7h às 22h: pergunta ao servidor o que os outros
 * celulares já leram e, na sua vez, lê no Aluno Online as disciplinas que
 * espera. No Android, mostra o aviso da vaga que o aluno ainda não sabe.
 */
export class SeatWatch {
  constructor(private readonly dependencies: Dependencies) {}

  async checkInBackground(
    round: SeatRound,
  ): Promise<'stopped' | 'waiting' | 'done'> {
    const { server, saved, savedScope, setWatch, disabled, notify, now } =
      this.dependencies;
    let scope: string | null;
    try {
      scope = await savedScope();
    } catch {
      // a conta salva não abriu agora: não é "sem conta"
      return 'waiting';
    }
    const state = scope ? await saved.read(scope) : null;
    if (!scope || !state?.alerts.length || disabled()) {
      await setWatch(false).catch(() => undefined);
      return 'stopped';
    }
    const startedAt = now();
    if (isQuietTime(startedAt)) return 'waiting';
    const read =
      !round.portalDown &&
      !round.signal?.aborted &&
      isDue(state.readAt, startedAt, READ_INTERVAL_MS) &&
      (state.pausedUntil === null || startedAt >= state.pausedUntil) &&
      !(await this.dependencies.signInPaused(scope).catch(() => false));
    // no iPhone, sem poder ler, não há o que perguntar: a vaga chega por push
    if (!read && !notify) return 'waiting';
    const current = scope;
    try {
      const turn = await saved.keep(current, () => server.takeTurn(read));
      if (turn.read.length) await this.readPortal(current, turn.read, round);
    } catch {
      return 'waiting';
    }
    await this.tell(current);
    return 'done';
  }

  /**
   * Android: mostra o aviso de cada vaga de que o aluno ainda não sabe, uma
   * vez por vaga. Também ao abrir o app, porque a tarefa não roda com ele na
   * tela.
   */
  async tell(scope: string): Promise<void> {
    const { saved, notify, disabled } = this.dependencies;
    if (!notify || disabled()) return;
    const { alerts, told } = await saved.read(scope);
    for (const alert of alerts) {
      const key = alertKey(alert);
      const { seats } = alert;
      if (!seats?.openedAt || told[key] === seats.openedAt) continue;
      const { openedAt } = seats;
      try {
        await notify(seatMessage({ ...alert, ...seats }));
      } catch {
        continue;
      }
      await saved.change(scope, state => ({
        ...state,
        told: { ...state.told, [key]: openedAt },
      }));
    }
  }

  /** Lê no portal as disciplinas da vez e manda os números ao servidor. */
  private async readPortal(
    scope: string,
    subjects: readonly string[],
    { signIn, signal }: SeatRound,
  ): Promise<void> {
    const { server, saved, records, remember, disabled, now } =
      this.dependencies;
    // antes de entrar: uma rodada interrompida no meio também conta
    await saved.change(scope, state => ({ ...state, readAt: now() }));
    const refused = await signIn();
    let outcome = refused ? signInOutcome(refused.code) : null;
    for (const subjectId of subjects) {
      if (outcome || signal?.aborted || disabled()) break;
      try {
        const subject = await records.getSubjectDetails(subjectId, { signal });
        remember(subjectId, subject);
        await saved
          .keep(scope, () =>
            server.report({
              subjectId,
              classes: classSeats(subject),
              seen: false,
            }),
          )
          .catch(() => undefined);
      } catch (error) {
        outcome = pageOutcome(error);
      }
    }
    const pause = outcome ? PAUSES[outcome] : undefined;
    if (pause)
      await saved.change(scope, state => ({
        ...state,
        pausedUntil: now() + pause,
      }));
  }
}
