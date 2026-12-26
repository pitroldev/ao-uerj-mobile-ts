import { alertKey, type SeatAlert } from '../../domain/seatAlerts';
import type { SeatAlertsServerPort } from '../ports';

/** Sexta, 16/10/2026, 14h. */
export const NOW = new Date(2026, 9, 16, 14, 0).getTime();
export const MINUTE = 60 * 1000;
export const DAY = 24 * 60 * MINUTE;

/** O aviso da turma 2 de Cálculo III, lotada na última leitura. */
export const seatAlert = (patch: Partial<SeatAlert> = {}): SeatAlert => ({
  subjectId: '1388',
  subjectName: 'Cálculo III',
  classNumber: 2,
  expiresAt: NOW + 14 * DAY,
  seats: {
    available: 40,
    taken: 40,
    readAt: NOW - 5 * MINUTE,
    openedAt: null,
  },
  ...patch,
});

/** A mesma turma com uma vaga desde `openedAt`. */
export const openSeat = (openedAt = NOW - 5 * MINUTE): SeatAlert['seats'] => ({
  available: 40,
  taken: 39,
  readAt: NOW - MINUTE,
  openedAt,
});

/**
 * O servidor dos avisos na memória. `state.watched`: as disciplinas que
 * alguém espera; `state.read`: as que ele manda este celular ler.
 */
export function createSeatServer(
  alerts: SeatAlert[] = [],
  now: () => number = () => NOW,
) {
  const state = {
    alerts,
    watched: alerts.map(alert => alert.subjectId),
    read: [] as string[],
  };
  const list = async () => ({ alerts: state.alerts, watched: state.watched });
  const server = {
    list: jest.fn(list),
    ask: jest.fn(async request => {
      const { subjectId, subjectName, classNumber } = request;
      const next = seatAlert({
        subjectId,
        subjectName,
        classNumber,
        expiresAt: now() + 14 * DAY,
        seats: null,
      });
      state.alerts = [
        next,
        ...state.alerts.filter(alert => alertKey(alert) !== alertKey(next)),
      ];
      state.watched = [...new Set([...state.watched, subjectId])];
      return list();
    }),
    cancel: jest.fn(async target => {
      state.alerts = state.alerts.filter(
        alert => alertKey(alert) !== alertKey(target),
      );
      return list();
    }),
    leave: jest.fn(async () => undefined),
    setDevice: jest.fn(async () => undefined),
    report: jest.fn(async () => list()),
    takeTurn: jest.fn(async read => ({
      ...(await list()),
      read: read ? state.read : [],
    })),
  } satisfies { [K in keyof SeatAlertsServerPort]: SeatAlertsServerPort[K] };
  return Object.assign(server, { state });
}
