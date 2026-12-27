import { createHash } from 'node:crypto';
import type { DailyStats } from '../../shared/dailyStats.ts';
import {
  ConflictError,
  InvalidInputError,
  LimitError,
} from '../../shared/errors.ts';
import {
  isActive,
  isConfirmed,
  newNoticeId,
  saoPaulo,
  startOfDay,
  type Notice,
} from './domain.ts';
import { noticeTitle, placeText } from './push.ts';
import type { NoticeRepository } from './ports.ts';

const MINUTE = 60_000;
const DAY = 1440 * MINUTE;
export const REQUEST_MS = 15 * MINUTE;
export const ALERT_MS = 30 * MINUTE;
export const MAX_WAIT_MS = 90 * MINUTE;
export const MIN_SAMPLES = 3;

/** O que o aluno espera: a resposta a um pedido ou uma mudança num aviso. */
const REASONS = ['request', 'queue', 'elevators', 'power', 'gate'] as const;

/**
 * O uso por dia, para saber se estas funções servem: cada pedido e alerta
 * criado (`asked`) e respondido a tempo (`answered`), e cada medição de fila
 * começada e terminada. Só contagens, sem aluno, aviso ou hora.
 */
export const CAMPUS_STAT_KEYS = [
  ...REASONS.flatMap(
    reason => [`asked_${reason}`, `answered_${reason}`] as const,
  ),
  'timer_started',
  'timer_finished',
] as const;
export type CampusStatKey = (typeof CAMPUS_STAT_KEYS)[number];
export type CampusDayStats = DailyStats<CampusStatKey>;

export type Interest = {
  id: string;
  source: string;
  reason: (typeof REASONS)[number];
  label: string;
  startedAt: number;
  expiresAt: number;
  answeredAt: number | null;
  message: string | null;
  noticeId: string | null;
};
export type Subscription = Interest & { student: string; channel: string };
export type CampusLive = { requesters: number; watches: Interest[] };
export type Measurement = {
  key: string;
  startedAt: number;
  finishedAt: number | null;
};
export type WaitCommand = 'start' | 'cancel' | 'finish' | 'withdraw';
export type WaitSlot = {
  weekday: number;
  minute: number;
  minutes: number;
  samples: number;
};
export type WaitSummary = {
  startedAt: number | null;
  finishedAt: number | null;
  estimate: { low: number; high: number; samples: number } | null;
  history: WaitSlot[];
};
export type Resolution = {
  channels: string[];
  noticeId: string;
  answeredAt: number;
  message: string;
};

export interface ActivityRepository {
  mine(student: string, now: number): Promise<Subscription[]>;
  requests(now: number): Promise<number>;
  /** Repetir o pedido não renova seu prazo; `false` se ele já valia. */
  subscribe(value: Subscription): Promise<boolean>;
  cancel(student: string, source?: string): Promise<void>;
  /**
   * Só documentos abertos na hora do evento. Cada um é resolvido uma vez;
   * devolve quantos foram agora.
   */
  resolve(event: Resolution & { eventId: string }): Promise<number>;
  recipients(eventId: string): Promise<Subscription[]>;
  measurement(keys: string[]): Promise<Measurement | null>;
  /** `false` se o turno já tem uma medição. */
  start(value: Measurement): Promise<boolean>;
  finish(key: string, startedAt: number, now: number): Promise<boolean>;
  forget(
    key: string,
    startedAt: number,
    finishedAt: number | null,
  ): Promise<void>;
  samples(since: number): Promise<Measurement[]>;
}

function interest(row: Subscription): Interest {
  const {
    id,
    source,
    reason,
    label,
    startedAt,
    expiresAt,
    answeredAt,
    message,
    noticeId,
  } = row;
  return {
    id,
    source,
    reason,
    label,
    startedAt,
    expiresAt,
    answeredAt,
    message,
    noticeId,
  };
}
/** Os pedidos e os alertas são só do Maracanã. */
function topic(
  notice: Notice,
): Pick<Subscription, 'channel' | 'reason' | 'label'> {
  const { kind, status, id } = notice;
  if (notice.campus !== 'maracana')
    throw new InvalidInputError('This notice has no change alert');
  if (kind === 'ru' && (status === 'short_queue' || status === 'long_queue'))
    return { reason: 'queue', channel: status, label: 'Bandejão' };
  if (kind === 'elevators' && status === 'stopped')
    return {
      reason: 'elevators',
      channel: 'elevators',
      label: 'Elevadores do bloco C',
    };
  if (status === 'gate_closed')
    return {
      reason: 'gate',
      channel: id,
      label: placeText(notice).split(',')[0],
    };
  if (status === 'no_power')
    return { reason: 'power', channel: id, label: placeText(notice) };
  throw new InvalidInputError('This notice has no change alert');
}

/** A expiração de um aviso nunca é evidência de que o problema acabou. */
export function change(notice: Notice, now: number): Resolution | null {
  // o bandejão de São Gonçalo não responde a quem perguntou do Maracanã
  if (notice.campus !== 'maracana') return null;
  const { id: noticeId, kind, status } = notice;
  const base = { noticeId, answeredAt: now };
  if (notice.endedBy === 'answers') {
    if (status === 'stopped')
      return {
        ...base,
        channels: ['elevators'],
        message: 'Os elevadores do bloco C voltaram a funcionar.',
      };
    if (status === 'gate_closed')
      return {
        ...base,
        channels: [noticeId],
        message: `${topic(notice).label} reabriu.`,
      };
    if (status === 'no_power')
      return {
        ...base,
        channels: [noticeId],
        message: `A luz voltou. ${placeText(notice)}.`,
      };
    return null;
  }
  if (!isActive(notice, new Date(now)) || notice.confirmations < 1) return null;
  if (kind === 'ru') {
    const channels = ['request'];
    if (status === 'short_queue' || status === 'no_queue')
      channels.push('long_queue');
    if (status === 'no_queue') channels.push('short_queue');
    return { ...base, channels, message: noticeTitle(notice) + '.' };
  }
  if (kind === 'elevators' && status !== 'stopped')
    return {
      ...base,
      channels: ['elevators'],
      message: 'Os elevadores do bloco C voltaram a funcionar.',
    };
  return null;
}
export const resultTitle = (item: Interest) =>
  item.reason === 'request'
    ? 'Responderam ao seu pedido'
    : item.reason === 'queue'
      ? 'A fila diminuiu'
      : 'Mudança confirmada';

/** Uma medição por aluno e turno. Não guardamos a identidade na série histórica. */
function key(student: string, time: number) {
  const { day, hour } = saoPaulo(new Date(time));
  return createHash('sha256')
    .update(`campus-wait:${day}:${hour < 16 ? 'dia' : 'noite'}:${student}`)
    .digest('hex');
}
export function estimateOf(
  samples: Measurement[],
  now: number,
): Pick<WaitSummary, 'estimate' | 'history'> {
  const current: number[] = [];
  const buckets = new Map<number, number[]>();
  const today = startOfDay(saoPaulo(new Date(now)).day).getTime();
  for (const { startedAt, finishedAt } of samples) {
    if (
      !finishedAt ||
      finishedAt > now ||
      finishedAt - startedAt < MINUTE ||
      finishedAt - startedAt > MAX_WAIT_MS
    )
      continue;
    const minutes = Math.round((finishedAt - startedAt) / MINUTE);
    if (finishedAt > now - ALERT_MS) current.push(minutes);
    if (startedAt >= today || startedAt < today - 28 * DAY) continue;
    const date = new Date(startedAt);
    const { hour, weekday } = saoPaulo(date);
    const bucket =
      weekday * 1440 + hour * 60 + Math.floor(date.getUTCMinutes() / 15) * 15;
    const values = buckets.get(bucket) ?? [];
    values.push(minutes);
    buckets.set(bucket, values);
  }
  const ascending = (a: number, b: number) => a - b;
  current.sort(ascending);
  const history: WaitSlot[] = [];
  for (const [bucket, values] of buckets) {
    if (values.length < MIN_SAMPLES) continue;
    values.sort(ascending);
    const i = Math.floor(values.length / 2);
    history.push({
      weekday: Math.floor(bucket / 1440),
      minute: bucket % 1440,
      minutes: Math.round(
        (values[i] + values[Math.floor((values.length - 1) / 2)]) / 2,
      ),
      samples: values.length,
    });
  }
  history.sort((a, b) => a.weekday - b.weekday || a.minute - b.minute);
  return {
    estimate:
      current.length < MIN_SAMPLES
        ? null
        : {
            low: current[Math.floor(current.length / 4)],
            high: current[Math.ceil((3 * current.length) / 4) - 1],
            samples: current.length,
          },
    history,
  };
}

export function createActivity(
  store: ActivityRepository,
  notices: NoticeRepository,
  {
    notify,
    count,
  }: {
    /** Quem esperava e acabou de ter a resposta, sem segurar quem confirmou. */
    notify: (answered: Subscription[]) => void;
    /** Soma ao uso do dia; nunca falha. */
    count: (events: CampusStatKey[], time: Date) => Promise<void>;
  },
) {
  let cached: {
    at: number;
    value: Promise<ReturnType<typeof estimateOf>>;
  } | null = null;
  let history: { day: string; at: number; value: Promise<WaitSlot[]> } | null =
    null;
  let demand: { at: number; value: Promise<number> } | null = null;
  async function live(student: string, now: number): Promise<CampusLive> {
    if (!demand || now - demand.at >= 5000) {
      const entry = { at: now, value: store.requests(now) };
      demand = entry;
      entry.value.catch(() => {
        if (demand === entry) demand = null;
      });
    }
    const [requesters, mine] = await Promise.all([
      demand.value,
      store.mine(student, now),
    ]);
    return { requesters, watches: mine.map(interest) };
  }
  async function resolve(notice: Notice, time: Date) {
    const event = change(notice, time.getTime());
    if (!event) return;
    const eventId = newNoticeId();
    const resolved = await store.resolve({ ...event, eventId });
    demand = null;
    if (!resolved) return;
    const answered = await store.recipients(eventId);
    notify(answered);
    await count(
      answered.map(({ reason }) => `answered_${reason}` as const),
      time,
    );
  }
  async function watch(
    student: string,
    source: string,
    enabled: boolean,
    time: Date,
  ) {
    const now = time.getTime();
    if (!enabled) await store.cancel(student, source);
    else {
      const ask = source === 'ru';
      const notice = ask ? null : await notices.find(source);
      if (!ask && (!notice || !isActive(notice, time) || !isConfirmed(notice)))
        throw new ConflictError(
          'notice_not_active',
          'This alert requires an active confirmed notice',
        );
      if (
        ask &&
        (await notices.listActiveAt('ru', 'ru', time)).some(
          n =>
            n.confirmations > 0 &&
            (n.lastConfirmedAt ?? n.firstConfirmedAt ?? n.createdAt).getTime() >
              now - 10 * MINUTE,
        )
      )
        throw new ConflictError(
          'already_updated',
          'The restaurant has a recent report',
        );
      const mine = await store.mine(student, now);
      if (mine.filter(w => w.expiresAt > now && !w.answeredAt).length >= 12)
        throw new LimitError('watch_limit', 'Too many temporary alerts');
      const item: Subscription = {
        id: newNoticeId(),
        source,
        student,
        startedAt: now,
        expiresAt: now + (ask ? REQUEST_MS : ALERT_MS),
        answeredAt: null,
        message: null,
        noticeId: null,
        ...(notice
          ? topic(notice)
          : { reason: 'request', channel: 'request', label: 'Bandejão' }),
      };
      if (await store.subscribe(item))
        await count([`asked_${item.reason}`], time);
    }
    demand = null;
    return live(student, now);
  }
  async function wait(
    student: string,
    now: number,
    command?: WaitCommand,
  ): Promise<WaitSummary> {
    const currentKey = key(student, now);
    const keys = [currentKey, key(student, now - MAX_WAIT_MS)];
    let mine = await store.measurement(keys);
    if (mine?.finishedAt === null && mine.startedAt < now - MAX_WAIT_MS)
      mine = null;
    if (
      mine?.finishedAt &&
      mine.key !== currentKey &&
      mine.finishedAt <= now - ALERT_MS
    )
      mine = null;
    if (command === 'start' && !mine) {
      const timer = { key: currentKey, startedAt: now, finishedAt: null };
      if (await store.start(timer))
        await count(['timer_started'], new Date(now));
      mine = await store.measurement(keys);
    } else if (command === 'finish' && !mine?.finishedAt) {
      if (!mine || now - mine.startedAt > MAX_WAIT_MS)
        throw new ConflictError('wait_expired', 'No active timer');
      if (now - mine.startedAt < MINUTE)
        throw new ConflictError(
          'wait_short',
          'A measurement requires at least a minute',
        );
      const changed = await store.finish(mine.key, mine.startedAt, now);
      if (changed) {
        cached = null;
        if (
          saoPaulo(new Date(mine.startedAt)).day !== saoPaulo(new Date(now)).day
        )
          history = null;
        await count(['timer_finished'], new Date(now));
      }
      mine = await store.measurement(keys);
      if (!mine?.finishedAt)
        throw new ConflictError('wait_expired', 'No active timer');
    } else if (
      mine &&
      ((command === 'cancel' && mine.finishedAt === null) ||
        (command === 'withdraw' && mine.finishedAt !== null))
    ) {
      await store.forget(mine.key, mine.startedAt, mine.finishedAt);
      if (mine.finishedAt !== null) {
        cached = null;
        if (
          saoPaulo(new Date(mine.startedAt)).day !== saoPaulo(new Date(now)).day
        )
          history = null;
      }
      mine = await store.measurement(keys);
    }
    // O histórico não muda a cada atendimento de hoje. Os dois intervalos
    // compartilham as buscas em andamento durante os horários de pico.
    const { day } = saoPaulo(new Date(now));
    if (!history || history.day !== day || now - history.at >= 5 * MINUTE) {
      const entry = {
        day,
        at: now,
        value: store
          .samples(now - 29 * DAY)
          .then(items => estimateOf(items, now).history),
      };
      history = entry;
      entry.value.catch(() => {
        if (history === entry) history = null;
      });
    }
    if (!cached || now - cached.at >= 30_000) {
      const entry = {
        at: now,
        value: store
          .samples(now - ALERT_MS)
          .then(items => estimateOf(items, now)),
      };
      cached = entry;
      entry.value.catch(() => {
        if (cached === entry) cached = null;
      });
    }
    const [recent, slots] = await Promise.all([cached.value, history.value]);
    return {
      estimate: recent.estimate,
      history: slots,
      startedAt: mine?.startedAt ?? null,
      finishedAt: mine?.finishedAt ?? null,
    };
  }
  return {
    live,
    watch,
    wait,
    resolve,
    async drop(student: string) {
      await store.cancel(student);
      demand = null;
    },
  };
}
