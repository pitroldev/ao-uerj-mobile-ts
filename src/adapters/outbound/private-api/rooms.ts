import axios from 'axios';
import { AppError } from '@root/shared/errors/AppError';
import type {
  RoomDay,
  RoomOption,
  RoomSegment,
} from '@root/modules/rooms/domain/rooms';
import type { RoomsServerPort } from '@root/modules/rooms/application/ports';
// O contrato do servidor (server/); só tipos, apagados no bundle.
import type {
  RoomAnswersRequest,
  RoomsResponse,
} from '../../../../server/src/adapters/inbound/http/contract';
import type { PrivateApiHttpClient } from './index';

const BASE = '/v2/rooms';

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
function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0)
    throw broken();
  return value;
}
function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw broken();
  return value;
}

function segment(value: unknown): RoomSegment {
  const data = object(value);
  return { from: count(data.from), rooms: list(data.rooms).map(text) };
}

function option(value: unknown): RoomOption {
  const data = object(value);
  return {
    segments: list(data.segments).map(segment),
    others: count(data.others),
    mine: data.mine === true,
  };
}

function roomDay(value: unknown): RoomDay {
  const data = object(value);
  return {
    subject: text(data.subject),
    classNumber: count(data.class),
    day: count(data.day),
    start: count(data.start),
    options: list(data.options).map(option),
  };
}

async function request<T>(execute: () => Promise<T>): Promise<T> {
  try {
    return await execute();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (axios.isAxiosError(error)) {
      if (!error.response) throw new AppError('NETWORK');
      const { status } = error.response;
      if (status === 429) throw new AppError('RATE_LIMITED');
      // 400: uma sala que o servidor não aceita; 409: aulas demais no período
      if (status === 400 || status === 409) throw new AppError('INVALID_INPUT');
    }
    throw broken();
  }
}

/**
 * As salas da turma no servidor, com a sessão de aluno em todo pedido
 * (`student` é o cliente com a sessão). A lista é a do período inteiro: o
 * pedido não diz quais são as turmas do aluno.
 */
export function createRoomsServer(
  student: PrivateApiHttpClient,
): RoomsServerPort {
  return {
    list: period =>
      request(async () => {
        const { data } = await student.get(
          `${BASE}?term=${encodeURIComponent(period)}`,
        );
        return list((object(data) as Partial<RoomsResponse>).days).map(roomDay);
      }),
    answer: ({ period, until }, answers) =>
      request(async () => {
        await student.post(BASE, {
          term: period,
          ...(until ? { until } : {}),
          answers: answers.map(({ classNumber, ...answer }) => ({
            ...answer,
            class: classNumber,
          })),
        } satisfies RoomAnswersRequest);
      }),
  };
}
