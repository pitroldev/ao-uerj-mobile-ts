import axios from 'axios';
import { AppError } from '@root/shared/errors/AppError';
import type {
  Message,
  MessageThread,
  Teacher,
} from '@root/modules/community/domain/models';
import type {
  MessageBoardPort,
  TeacherDirectoryPort,
  RequestOptions,
} from '@root/modules/community/application/ports';
import type { ErrorReporterPort } from '@root/modules/support/application/ports';
import type { SharedPortalStatusPort } from '@root/modules/connectivity/application/ports';
import type { SharedPortalStatus } from '@root/modules/connectivity/domain/sharedStatus';
// O contrato do servidor (server/): os corpos enviados conferem com o que ele
// lê. Só tipos, apagados no bundle.
import type {
  ErrorReportRequest,
  MessageThreadRequest,
  MuralSummaryRequest,
  PostMessageRequest,
  StudentErrorReportRequest,
} from '../../../../server/src/adapters/inbound/http/contract';

/** O `signal` das telas e, nas rotas de aluno da v2, a sessão no `Authorization`. */
export type HttpOptions = RequestOptions & { headers?: Record<string, string> };

export interface PrivateApiHttpClient {
  get(url: string, options?: HttpOptions): Promise<{ data: unknown }>;
  post(
    url: string,
    body: unknown,
    options?: HttpOptions,
  ): Promise<{ data: unknown }>;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new AppError('SERVICE_UNAVAILABLE');
  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  if (typeof value !== 'string') throw new AppError('SERVICE_UNAVAILABLE');
  return value;
}
function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new AppError('SERVICE_UNAVAILABLE');
  return value;
}
function identifier(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return text(value);
}
function date(value: unknown): string {
  const parsed = text(value);
  if (Number.isNaN(Date.parse(parsed)))
    throw new AppError('SERVICE_UNAVAILABLE');
  return parsed;
}
function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0)
    throw new AppError('SERVICE_UNAVAILABLE');
  return value;
}
const threadBody = (thread: MessageThread): MessageThreadRequest => ({
  disciplina: thread.subjectId,
  turma: thread.classNumber,
  periodo: thread.period,
});
function message(value: unknown): Message {
  const data = object(value);
  return {
    id: text(data._id),
    authorName: text(data.fullName),
    subjectId: text(data.disciplina),
    period: text(data.periodo),
    classNumber: identifier(data.turma),
    text: text(data.message),
    createdAt: date(data.createdAt),
  };
}
function teacher(value: unknown): Teacher {
  const data = object(value);
  return {
    id: text(data._id),
    name: text(data.docente),
    updatedAt: date(data.createdAt),
    subjects: Object.entries(object(data.disciplinas)).map(([id, raw]) => {
      const subject = object(raw);
      return {
        id,
        name: text(subject.disciplina),
        classes: list(subject.turmas).map(rawClass => {
          const item = object(rawClass);
          return {
            number: identifier(item.turma),
            location: item.local == null ? '' : text(item.local),
          };
        }),
      };
    }),
  };
}

const PORTAL_STATUS_TIMEOUT = 5000;

/** `{ state, since, checkedAt }` do servidor; sem consulta recente, `null`. */
function sharedPortalStatus(value: unknown): SharedPortalStatus | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const time = (raw: unknown) => {
    if (typeof raw !== 'string') return null;
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? null : parsed;
  };
  const checkedAt = time(data.checkedAt);
  if ((data.state !== 'up' && data.state !== 'down') || checkedAt === null)
    return null;
  return { state: data.state, since: time(data.since), checkedAt };
}

async function request<T>(execute: () => Promise<T>): Promise<T> {
  try {
    return await execute();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (axios.isCancel(error)) throw new AppError('CANCELLED');
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 429) throw new AppError('RATE_LIMITED');
      if (
        error.response?.status === 400 &&
        error.response.data?.error === 'invalid_request'
      )
        throw new AppError('INVALID_INPUT');
      if (error.response) throw new AppError('SERVICE_UNAVAILABLE');
      throw new AppError('NETWORK');
    }
    throw new AppError('SERVICE_UNAVAILABLE');
  }
}

const PRIVATE_API_URL = 'https://pitrol.dev/aouerj';

/** O cliente HTTP do app; o teste de contrato o aponta para um servidor local. */
export function createPrivateApiClient(
  baseURL = PRIVATE_API_URL,
): PrivateApiHttpClient {
  return axios.create({
    baseURL,
    timeout: 15000,
    withCredentials: false,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

/**
 * Os adaptadores do servidor. O que é do aluno (mural, docentes, relato) vai
 * às rotas da v2 pelo `student`, o cliente com a sessão; o estado do portal
 * é público. Os apps antigos seguem nas rotas de `/aouerj`.
 */
export function createPrivateApiAdapters(
  client: PrivateApiHttpClient,
  student: PrivateApiHttpClient,
): {
  portalStatus: SharedPortalStatusPort;
  messageBoard: MessageBoardPort;
  teacherDirectory: TeacherDirectoryPort;
  errorReporter: ErrorReporterPort;
} {
  return {
    portalStatus: {
      // Só um aviso a mais durante a queda: qualquer falha, formato
      // estranho ou servidor sem a rota vira "não sei".
      async read(options) {
        const controller = new AbortController();
        const abort = () => controller.abort();
        options?.signal?.addEventListener('abort', abort);
        const timer = setTimeout(abort, PORTAL_STATUS_TIMEOUT);
        try {
          const { data } = await client.get('/portal-status', {
            signal: controller.signal,
          });
          return sharedPortalStatus(data);
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
          options?.signal?.removeEventListener('abort', abort);
        }
      },
    },
    messageBoard: {
      read: (thread, options) =>
        request(async () => {
          const { data } = await student.post(
            '/v2/mural/thread',
            threadBody(thread),
            options,
          );
          return list(data).map(message);
        }),
      summary: (threads, options) =>
        request(async () => {
          const { data } = await student.post(
            '/v2/mural/summary',
            {
              threads: threads.map(({ thread, since }) => ({
                ...threadBody(thread),
                since,
              })),
            } satisfies MuralSummaryRequest,
            options,
          );
          const answers = list(object(data).threads).map(object);
          return threads.map(({ thread }, index) => {
            const { last, unread } = object(answers[index]);
            return {
              thread,
              last: last == null ? null : message(last),
              unread: count(unread),
            };
          });
        }),
      post: (input, options) =>
        request(async () => {
          const { data } = await student.post(
            '/v2/mural/messages',
            {
              fullName: input.authorName,
              ...threadBody(input),
              message: input.text,
            } satisfies PostMessageRequest,
            options,
          );
          return message(data);
        }),
    },
    teacherDirectory: {
      list: options =>
        request(async () => {
          const { data } = await student.get('/v2/teachers', options);
          return list(object(data).docentes).map(text);
        }),
      find: (name, options) =>
        request(async () => {
          const { data } = await student.get(
            `/v2/teachers/${encodeURIComponent(name)}`,
            options,
          );
          const found = list(object(data).docentes);
          return found.length === 0 ? null : teacher(found[0]);
        }),
    },
    errorReporter: {
      submit: report =>
        request(async () => {
          // o envelope de sempre: primeiro o diagnóstico (só campos da lista),
          // depois as páginas do portal, já anonimizadas no aparelho
          const body = {
            page: report.page,
            description: report.description,
            html: [
              JSON.stringify(report.diagnostic),
              ...(report.attachments ?? []),
            ],
          } satisfies StudentErrorReportRequest;
          try {
            await student.post('/v2/reports', body);
          } catch (error) {
            // sem a sessão (simulador, aparelho sem a Play, fora da conta, a
            // entrada recusada), o relato ainda chega, pela rota antiga, sem
            // o aluno: é por ele que se sabe de um problema. O `AppError` é
            // o da sessão; a falha do envio em si vem do axios e não repete.
            // O banido fica sem relatar, como no resto
            if (!(error instanceof AppError) || error.code === 'STUDENT_BANNED')
              throw error;
            await client.post(
              '/reportError',
              body satisfies ErrorReportRequest,
            );
          }
        }),
    },
  };
}
