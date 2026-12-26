import axios from 'axios';
import { AppError } from '@root/shared/errors/AppError';
import {
  SeatAlertLimitError,
  type SeatAlert,
  type SeatAlertList,
} from '@root/modules/seat-alerts/domain/seatAlerts';
import type { SeatAlertsServerPort } from '@root/modules/seat-alerts/application/ports';
// O contrato do servidor (server/); só tipos, apagados no bundle.
import type {
  CancelSeatAlertRequest,
  SeatAlertDeviceRequest,
  SeatAlertRequest,
  SeatReadingRequest,
  SeatTurnRequest,
  SeatTurnResponse,
} from '../../../../server/src/adapters/inbound/http/contract';
import type { PrivateApiHttpClient } from './index';

const BASE = '/v2/seat-alerts';
/** O nome mais comprido que o servidor aceita: vai só no texto do aviso. */
const MAX_NAME = 120;

const broken = () => new AppError('SERVICE_UNAVAILABLE');

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw broken();
  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  if (typeof value !== 'string') throw broken();
  return value;
}
function texts(value: unknown): string[] {
  if (!Array.isArray(value)) throw broken();
  return value.map(text);
}
function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0)
    throw broken();
  return value;
}
function time(value: unknown): number {
  const parsed = Date.parse(text(value));
  if (Number.isNaN(parsed)) throw broken();
  return parsed;
}

function alert(value: unknown): SeatAlert {
  const data = object(value);
  const seats = data.seats === null ? null : object(data.seats);
  return {
    subjectId: text(data.subject),
    subjectName: text(data.name),
    classNumber: count(data.class),
    expiresAt: time(data.expiresAt),
    seats: seats && {
      available: count(seats.available),
      taken: count(seats.taken),
      readAt: time(seats.readAt),
      openedAt: seats.openedAt === null ? null : time(seats.openedAt),
    },
  };
}

function alertList(value: unknown): SeatAlertList {
  const { alerts, watched } = object(value);
  if (!Array.isArray(alerts)) throw broken();
  return { alerts: alerts.map(alert), watched: texts(watched) };
}

async function request<T>(execute: () => Promise<T>): Promise<T> {
  try {
    return await execute();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (axios.isAxiosError(error)) {
      if (!error.response) throw new AppError('NETWORK');
      const { status, data } = error.response;
      if (
        (data as { error?: unknown } | undefined)?.error === 'seat_alert_limit'
      )
        throw new SeatAlertLimitError();
      if (status === 429) throw new AppError('RATE_LIMITED');
    }
    throw broken();
  }
}

/**
 * O aviso de vaga no servidor, com a sessão de aluno em todo pedido
 * (`student` é o cliente com a sessão).
 */
export function createSeatAlertsServer(
  student: PrivateApiHttpClient,
): SeatAlertsServerPort {
  const post = async (path: string, body: object) =>
    alertList((await student.post(`${BASE}${path}`, body)).data);
  return {
    list: () => request(async () => alertList((await student.get(BASE)).data)),
    ask: ({ subjectId, subjectName, classNumber, token }) =>
      request(() =>
        post('', {
          subject: subjectId,
          name: subjectName.slice(0, MAX_NAME),
          class: classNumber,
          ...(token && { device: { platform: 'ios', token } }),
        } satisfies SeatAlertRequest),
      ),
    cancel: ({ subjectId, classNumber }) =>
      request(() =>
        post('/cancel', {
          subject: subjectId,
          class: classNumber,
        } satisfies CancelSeatAlertRequest),
      ),
    leave: () =>
      request(async () => {
        await student.post(`${BASE}/leave`, {});
      }),
    setDevice: token =>
      request(async () => {
        await student.post(`${BASE}/device`, {
          platform: 'ios',
          token,
        } satisfies SeatAlertDeviceRequest);
      }),
    report: ({ subjectId, classes, seen }) =>
      request(() =>
        post('/readings', {
          subject: subjectId,
          classes: classes.map(item => ({
            class: item.classNumber,
            available: item.available,
            taken: item.taken,
          })),
          seen,
        } satisfies SeatReadingRequest),
      ),
    takeTurn: read =>
      request(async () => {
        const { data } = await student.post(`${BASE}/turn`, {
          read,
        } satisfies SeatTurnRequest);
        const { read: subjects } = object(data) as Partial<SeatTurnResponse>;
        return { ...alertList(data), read: texts(subjects) };
      }),
  };
}
