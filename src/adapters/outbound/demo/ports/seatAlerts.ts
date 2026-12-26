import {
  alertKey,
  classSeats,
  type SeatAlert,
  type SeatAlertList,
  type SeatAlertTarget,
} from '@root/modules/seat-alerts/domain/seatAlerts';
import type { SeatAlertsServerPort } from '@root/modules/seat-alerts/application/ports';
import type { DemoClock } from '../clock';
import { numericCode, subjectDetails } from '../data/catalog';

const MINUTE = 60 * 1000;
const ALERT_LIFE_MS = 14 * 24 * 60 * MINUTE;
/** Este tempo depois do pedido, um aluno inventado sai da turma. */
const OPENS_AFTER_MS = 10 * MINUTE;

/**
 * A vaga que abre na turma lotada da demo: a mesma na página da disciplina e
 * no aviso.
 */
export function createDemoSeats(now: () => number) {
  const asked = new Map<string, number>();
  return {
    ask(target: SeatAlertTarget) {
      const key = alertKey(target);
      if (!asked.has(key)) asked.set(key, now());
    },
    /** Desde quando há vaga; `null` antes disso (ou sem pedido). */
    openedAt(target: SeatAlertTarget): number | null {
      const at = asked.get(alertKey(target));
      return at === undefined || now() - at < OPENS_AFTER_MS
        ? null
        : at + OPENS_AFTER_MS;
    },
  };
}

export type DemoSeats = ReturnType<typeof createDemoSeats>;

/** O código de uma disciplina da demo como o app o usa ("10892"). */
const codeOf = (subjectId: string | number) =>
  String(numericCode(String(subjectId)));

/** A página da disciplina com a vaga que abriu. */
export function subjectWithSeats(subjectId: string | number, seats: DemoSeats) {
  const subject = subjectDetails(subjectId);
  if (!subject) return null;
  return {
    ...subject,
    classes: subject.classes?.map(item => {
      const { uerj } = item.vacancies;
      const opened = seats.openedAt({
        subjectId: codeOf(subjectId),
        classNumber: item.classNumber ?? 0,
      });
      return opened === null
        ? item
        : {
            ...item,
            vacancies: {
              ...item.vacancies,
              uerj: { ...uerj, taken: (uerj.taken ?? 0) - 1 },
            },
          };
    }),
  };
}

/**
 * O aviso de vaga da demo, na memória. Não há portal para ler (`read` vem
 * vazio) nem push: no iPhone, a vaga aparece só dentro do app.
 */
export function createDemoSeatAlerts(
  clock: DemoClock,
  seats: DemoSeats,
): SeatAlertsServerPort {
  const alerts = new Map<string, Omit<SeatAlert, 'seats'>>();

  const view = (): SeatAlertList => ({
    alerts: [...alerts.values()].map(alert => {
      const subject = subjectWithSeats(alert.subjectId, seats);
      const found = classSeats(subject ?? {}).find(
        item => item.classNumber === alert.classNumber,
      );
      return {
        ...alert,
        seats: found
          ? {
              available: found.available,
              taken: found.taken,
              readAt: clock.now(),
              openedAt: seats.openedAt(alert),
            }
          : null,
      };
    }),
    watched: [...new Set([...alerts.values()].map(alert => alert.subjectId))],
  });
  const answer = () => clock.respond(view);

  return {
    list: answer,
    ask: ({ subjectId, subjectName, classNumber }) => {
      const target = { subjectId, classNumber };
      seats.ask(target);
      alerts.set(alertKey(target), {
        ...target,
        subjectName,
        expiresAt: clock.now() + ALERT_LIFE_MS,
      });
      return answer();
    },
    cancel: target => {
      alerts.delete(alertKey(target));
      return answer();
    },
    leave: async () => alerts.clear(),
    setDevice: async () => undefined,
    report: answer,
    takeTurn: () => clock.respond(() => ({ ...view(), read: [] })),
  };
}
