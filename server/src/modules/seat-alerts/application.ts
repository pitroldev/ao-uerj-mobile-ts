import { systemClock, type Clock } from '../../shared/clock.ts';
import { ConflictError, UnavailableError } from '../../shared/errors.ts';
import type { PushResult, PushSender } from '../../shared/push.ts';
import { isQuietTime } from '../portal/push.ts';
import {
  nextReading,
  openingText,
  openingToTell,
  OPENING_EXPIRY_MS,
  READ_INTERVAL_MS,
  SEAT_ALERT_LIMITS,
  SEAT_ALERT_TTL_MS,
  SEAT_READING_TTL_MS,
  seatsOf,
  TURN_MS,
  WAKE_AFTER_MS,
  WAKE_EXPIRY_MS,
  WAKE_GAP_MS,
  type SeatAlert,
  type SeatReading,
} from './domain.ts';
import type {
  SeatAlertRepository,
  SeatAlerts,
  SeatAlertsView,
  SeatReadingRepository,
} from './ports.ts';

/** Quantos iPhones recebem de uma vez. */
const PUSH_BATCH = 20;

const pushUnavailable = () =>
  new UnavailableError(
    'push_unavailable',
    'Notifications to the iPhone are not available right now',
  );

const subjectsOf = (alerts: readonly SeatAlert[]) => [
  ...new Set(alerts.map(alert => alert.subject)),
];

const timeOf = (date: Date | null | undefined) => date?.getTime() ?? 0;

/**
 * O aviso de vaga. Os celulares leem a página da disciplina no Aluno Online,
 * cada um com a própria conta, e mandam só os números:
 *
 * - quem abre a disciplina no app ajuda quem espera por ela (`report`);
 * - quem espera lê em segundo plano, um celular de cada vez por disciplina
 *   (`takeTurn`), então mais gente esperando não pesa mais no portal;
 * - com o portal fora do ar (`portalDown`), ninguém é mandado ler.
 *
 * O Android pergunta sozinho e monta o aviso; o iPhone recebe por push, e um
 * deles é acordado quando ninguém lê a disciplina há meia hora (`deliver`).
 */
export function createSeatAlerts({
  alerts,
  readings,
  push = null,
  portalDown = () => false,
  onPushError = () => undefined,
  now = systemClock,
}: {
  alerts: SeatAlertRepository;
  readings: SeatReadingRepository;
  /** `null`: sem a chave do APNs, o iPhone não pede aviso. */
  push?: PushSender | null;
  /** O último teste do servidor achou o portal fora do ar. */
  portalDown?: () => boolean;
  onPushError?: (err: unknown) => void;
  now?: Clock;
}): SeatAlerts {
  const at = (ms = 0) => new Date(now() + ms);

  /** O que o aluno vê, com as leituras das disciplinas dele. */
  async function load(student: string, time: Date) {
    const [mine, watched] = await Promise.all([
      alerts.listOf(student, time),
      alerts.listSubjects(time),
    ]);
    const found = mine.length
      ? await readings.list(subjectsOf(mine))
      : new Map<string, SeatReading>();
    const view: SeatAlertsView = {
      alerts: mine.map(alert => ({
        subject: alert.subject,
        name: alert.name,
        classNumber: alert.classNumber,
        expiresAt: alert.expiresAt,
        seats: seatsOf(alert, found.get(alert.subject) ?? null, time),
      })),
      watched,
    };
    return { mine, found, view };
  }

  /** O envio sem exceção: a falha vai para o log e conta como `failed`. */
  async function attempt(
    alert: SeatAlert,
    send: () => Promise<PushResult> | undefined,
  ): Promise<PushResult> {
    let result: PushResult;
    try {
      result = (await send()) ?? 'failed';
    } catch (err) {
      onPushError(err);
      result = 'failed';
    }
    if (result === 'gone' && alert.device)
      await alerts.forgetDevice(alert.student, alert.device.token);
    return result;
  }

  /** Avisa o iPhone da vaga que ele ainda não sabe, uma vez. */
  async function tell(
    alert: SeatAlert,
    reading: SeatReading | null,
    time: Date,
  ) {
    const { device } = alert;
    const seats = openingToTell(alert, reading, time);
    if (!push || !device || !seats) return false;
    if (!(await alerts.claimTell(alert, time))) return false;
    const result = await attempt(alert, () =>
      push.send(device, {
        ...openingText(alert, seats),
        thread: 'seats',
        collapseId: `seat-${alert.subject}-${alert.classNumber}`,
        target: `subject:${alert.subject}`,
        expiresAt: new Date(time.getTime() + OPENING_EXPIRY_MS),
      }),
    );
    // não chegou agora: a próxima rodada tenta de novo
    if (result === 'failed')
      await alerts.restoreTell(alert, time).catch(onPushError);
    return result === 'sent';
  }

  /** Um iPhone para cada disciplina que ninguém lê há meia hora. */
  function readersToWake(
    waiting: readonly SeatAlert[],
    found: Map<string, SeatReading>,
    time: Date,
  ) {
    const before = (ms: number) => time.getTime() - ms;
    const chosen = new Map<string, SeatAlert>();
    for (const subject of subjectsOf(waiting)) {
      const group = waiting
        .filter(alert => alert.subject === subject)
        .sort((a, b) => timeOf(a.wokenAt) - timeOf(b.wokenAt));
      const [next] = group;
      const lastWoken = timeOf(group.at(-1)?.wokenAt);
      if (
        timeOf(found.get(subject)?.readAt) <= before(WAKE_AFTER_MS) &&
        lastWoken <= before(WAKE_GAP_MS) &&
        timeOf(next.wokenAt) <= before(WAKE_AFTER_MS) &&
        // quem já vai ler outra disciplina lê esta na mesma vez
        !group.some(alert => chosen.has(alert.student))
      )
        chosen.set(next.student, next);
    }
    return [...chosen.values()];
  }

  /**
   * O push silencioso, o mesmo do cutucão da verificação no portal: o app
   * acorda, pede a vez e lê.
   */
  async function wake(alert: SeatAlert, time: Date) {
    const { device } = alert;
    if (!push?.wake || !device) return;
    const since = new Date(time.getTime() - WAKE_AFTER_MS);
    if (!(await alerts.claimWake(alert.student, time, since))) return;
    await attempt(alert, () =>
      push.wake?.(device, {
        wake: { portal: 'wake' },
        expiresAt: new Date(time.getTime() + WAKE_EXPIRY_MS),
      }),
    );
  }

  return {
    mine: async ({ studentId }) => (await load(studentId, at())).view,

    async ask({ subject, name, classNumber, device }, { studentId }) {
      if (device && !push) throw pushUnavailable();
      const time = at();
      const others = (await alerts.listOf(studentId, time)).filter(
        alert => alert.subject !== subject || alert.classNumber !== classNumber,
      );
      if (others.length >= SEAT_ALERT_LIMITS.perStudent)
        throw new ConflictError(
          'seat_alert_limit',
          `A student can have at most ${SEAT_ALERT_LIMITS.perStudent} seat alerts`,
        );
      await alerts.put({
        student: studentId,
        subject,
        name,
        classNumber,
        device,
        createdAt: time,
        expiresAt: at(SEAT_ALERT_TTL_MS),
      });
      return (await load(studentId, time)).view;
    },

    async cancel({ subject, classNumber }, { studentId }) {
      await alerts.remove({ student: studentId, subject, classNumber });
      return (await load(studentId, at())).view;
    },

    async setDevice(device, { studentId }) {
      if (!push) throw pushUnavailable();
      await alerts.setDevice(studentId, device);
    },

    async report({ subject, classes, seen }, { studentId }) {
      const time = at();
      // a disciplina que ninguém espera não fica guardada
      if ((await alerts.listSubjects(time)).includes(subject)) {
        const previous = (await readings.list([subject])).get(subject) ?? null;
        const reading = nextReading(subject, previous, classes, time);
        await readings.save(reading);
        const open = reading.classes.filter(item => item.openedAt);
        if (seen && open.length)
          await alerts.markSeen(
            studentId,
            subject,
            open.map(item => item.number),
            time,
          );
      }
      return (await load(studentId, time)).view;
    },

    async takeTurn({ read }, { studentId }) {
      const time = at();
      const { mine, found, view } = await load(studentId, time);
      const turn: string[] = [];
      if (read && !portalDown()) {
        const readAt = (subject: string) => timeOf(found.get(subject)?.readAt);
        const oldestFirst = subjectsOf(mine).sort(
          (a, b) => readAt(a) - readAt(b),
        );
        for (const subject of oldestFirst) {
          if (turn.length === SEAT_ALERT_LIMITS.readsPerTurn) break;
          const claimed = await readings.claimTurn(subject, {
            now: time,
            readBefore: at(-READ_INTERVAL_MS),
            until: at(TURN_MS),
            expiresAt: at(SEAT_READING_TTL_MS),
          });
          if (claimed) turn.push(subject);
        }
      }
      return { ...view, read: turn };
    },

    async deliver() {
      const time = at();
      if (!push || isQuietTime(time)) return 0;
      const waiting = await alerts.listReachable(time);
      if (!waiting.length) return 0;
      const found = await readings.list(subjectsOf(waiting));
      let sent = 0;
      // em lotes, sem segurar a rodada inteira por um aparelho lento
      for (let start = 0; start < waiting.length; start += PUSH_BATCH) {
        const results = await Promise.all(
          waiting
            .slice(start, start + PUSH_BATCH)
            .map(alert => tell(alert, found.get(alert.subject) ?? null, time)),
        );
        sent += results.filter(Boolean).length;
      }
      if (!portalDown())
        for (const alert of readersToWake(waiting, found, time))
          await wake(alert, time);
      return sent;
    },

    dropStudent: studentId => alerts.removeAll(studentId),
  };
}
