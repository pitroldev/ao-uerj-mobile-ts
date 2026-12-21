import { randomBytes } from 'node:crypto';
import type { StudentActor } from '../students/ports.ts';
import type { Clock } from '../../shared/clock.ts';
import { UnavailableError } from '../../shared/errors.ts';
import type { CallReportRepository, PushSender } from './ports.ts';
import { newCallId, type CallReport, type StatKey } from './domain.ts';
import {
  changeDeparture,
  changed,
  closesAt,
  departureView,
  expiresAt,
  forStudent,
  phaseOf,
  removeRider,
  type Decline,
  type Departure,
  type DepartureAction,
  type DepartureCounts,
  type DepartureView,
} from './departure.ts';

/** Uma revisão curta para o conjunto de saídas do Maracanã. Sem a lista pública do v2. */
export type DepartureBoard = {
  revision: string;
  groups: Departure[];
  pendingReports: CallReport[];
};
type Edit<T> = (
  groups: Departure[],
  time: number,
  pending: CallReport[],
) => Promise<{ value: T; write: boolean }>;
export interface DepartureRepository {
  read(): Promise<DepartureBoard | null>;
  /** Leitura frequente. O banco só devolve a saída do aluno da sessão. */
  mine(student: string): Promise<Departure | undefined>;
  replace(expected: string | null, next: DepartureBoard): Promise<boolean>;
  excluded(student: string): Promise<ReadonlySet<string>>;
  block(student: string, other: string): Promise<void>;
}

export type DepartureEvent =
  'seen' | 'adjusted' | 'declined' | 'failed' | Decline;
export type DepartureStatus = {
  departure: DepartureView | null;
  pushAvailable: boolean;
};
export interface Departures {
  status(actor: StudentActor): Promise<DepartureStatus>;
  act(actor: StudentActor, action: DepartureAction): Promise<DepartureStatus>;
  record(event: DepartureEvent): Promise<void>;
  drop(student: string): Promise<void>;
  hide(id: string): Promise<boolean>;
  alive(id: string): Promise<boolean>;
  sweep(): Promise<number>;
}

type Dependencies = {
  store: DepartureRepository;
  reports: CallReportRepository;
  bump: (counts: DepartureCounts) => Promise<void>;
  push: PushSender | null;
  onPushError: (err: unknown) => void;
  now: Clock;
};

/** Sem transações entre documentos: até a troca de horário disputa a mesma revisão que o segundo aceite. */
export function createDepartures({
  store,
  reports,
  bump,
  push,
  onPushError: onDeliveryError,
  now,
}: Dependencies): Departures {
  function view(
    group: Departure | undefined,
    student: string,
  ): DepartureStatus {
    return {
      departure: departureView(group, student, now()),
      pushAvailable: !!push,
    };
  }

  // Evita que uma turma inteira dispute a mesma revisão neste processo.
  // O banco ainda compara a revisão para coordenar instâncias diferentes.
  let tail = Promise.resolve();
  function edit<T>(change: Edit<T>) {
    const run = tail.then(() => commit(change));
    tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async function commit<T>(change: Edit<T>) {
    for (let n = 0; n < 16; n++) {
      const previous = await store.read();
      const time = now();
      const groups = (previous?.groups ?? []).filter(g => expiresAt(g) > time);
      const pending = (previous?.pendingReports ?? []).filter(
        r => r.expiresAt.getTime() > time,
      );
      const before = groups.length;
      let expired = 0;
      for (const g of groups) {
        if (!g.formed && !g.expired && closesAt(g.at) <= time) {
          g.expired = true;
          for (const r of g.riders) r.token = null;
          expired++;
        }
      }
      const pruned =
        before !== (previous?.groups.length ?? 0) ||
        pending.length !== (previous?.pendingReports.length ?? 0);
      const { value, write } = await change(groups, time, pending);
      if (!write && !expired && !pruned) return value;
      if (
        !(await store.replace(previous?.revision ?? null, {
          revision: newCallId(),
          groups,
          pendingReports: pending,
        }))
      )
        continue;
      if (expired) await bump({ return_expired: expired });
      return value;
    }
    throw new UnavailableError('companion_full', 'Please retry the request');
  }

  /** Se a moderação estiver indisponível, a próxima rodada tenta a mesma denúncia, com o mesmo id. */
  async function deliverReports(pending: CallReport[]) {
    if (!pending.length) return;
    const sent = new Set<string>();
    for (const { id, ...report } of pending) {
      try {
        await reports.create(report, id);
        if (report.hidden) await reports.markHidden(report.callId, 'reports');
        sent.add(id);
      } catch (error) {
        onDeliveryError(error);
      }
    }
    if (sent.size)
      await edit(async (_groups, _time, queue) => {
        const remaining = queue.filter(item => !sent.has(item.id));
        const write = remaining.length !== queue.length;
        if (write) queue.splice(0, queue.length, ...remaining);
        return { write, value: null };
      });
  }

  type Delivery = { token: string; ref: string; at: number };
  async function sweep() {
    const { tokens, queued } = await edit(async (groups, time, queue) => {
      const value: Delivery[] = [];
      let write = false;
      for (const g of groups) {
        for (const r of g.riders) {
          if (!r.token) continue;
          if (g.ended || time >= g.at) {
            r.token = null;
            write = true;
            continue;
          }
          if (!g.formed || !push) continue;
          value.push({ token: r.token, ref: r.ref, at: g.at });
          r.token = null;
          write = true;
        }
      }
      return { value: { tokens: value, queued: queue }, write };
    });
    await deliverReports(queued);
    if (!push) return 0;
    let sent = 0;
    for (const item of tokens) {
      if (now() >= item.at) continue;
      const result = await push
        .send(
          { platform: 'ios', token: item.token },
          {
            title: 'Companhia agora',
            body: 'Seu pedido de companhia foi atualizado. Confira antes de sair.',
            thread: 'companion',
            target: 'companion',
            collapseId: 'companion-departure',
            expiresAt: new Date(item.at),
          },
        )
        .catch(err => {
          onDeliveryError(err);
          return 'failed' as const;
        });
      if (result === 'sent') sent++;
      if (result === 'failed')
        await edit(async (groups, time) => {
          const group = groups.find(
            g =>
              !g.ended && time < g.at && g.riders.some(r => r.ref === item.ref),
          );
          const member = group?.riders.find(r => r.ref === item.ref);
          if (member) member.token = item.token;
          return { value: null, write: !!member };
        });
    }
    return sent;
  }

  return {
    async status({ studentId }) {
      return view(await store.mine(studentId), studentId);
    },
    async act({ studentId }, action) {
      if (action.action === 'notify' && action.token && !push)
        throw new UnavailableError(
          'push_unavailable',
          'Notifications are not configured',
        );
      if (action.action === 'block') {
        // O apelido só vale no grupo a que os dois pertencem.
        const group = await store.mine(studentId);
        const me = group?.riders.find(r => r.student === studentId);
        const other = group?.riders.find(r => r.ref === action.ref && r !== me);
        if (
          !group ||
          me?.ref !== action.request ||
          !other ||
          phaseOf(group, now()) !== 'formed'
        )
          throw changed();
        await store.block(studentId, other.student);
      }
      const { group, counts, report } = await edit(
        async (groups, _time, queue) => {
          const excluded =
            action.action === 'accept'
              ? await store.excluded(studentId)
              : new Set<string>();
          const time = now();
          const update = changeDeparture(
            groups,
            studentId,
            action,
            time,
            excluded,
          );
          const queuedReport = update.report
            ? { ...update.report, id: randomBytes(12).toString('hex') }
            : null;
          if (queuedReport) queue.push(queuedReport);
          return {
            value: {
              counts: update.counts,
              report: queuedReport,
              group: forStudent(groups, studentId, time),
            },
            write: true,
          };
        },
      );
      if (report) await deliverReports([report]).catch(onDeliveryError);
      if (group?.formed && group.riders.some(r => r.token))
        void sweep().catch(onDeliveryError);
      await bump(counts);
      return view(group, studentId);
    },
    async record(event) {
      const key: StatKey =
        event === 'seen' ||
        event === 'adjusted' ||
        event === 'declined' ||
        event === 'failed'
          ? `return_${event}`
          : `decline_${event}`;
      await bump({ [key]: 1 });
    },
    async drop(student) {
      await edit(async (groups, time) => {
        const group = forStudent(groups, student, time);
        if (group) removeRider(groups, group, student);
        return { value: null, write: !!group };
      });
    },
    async hide(id) {
      return edit(async groups => {
        const group = groups.find(g => g.id === id && !g.ended && g.formed);
        if (group) group.ended = true;
        return { value: !!group, write: !!group };
      });
    },
    async alive(id) {
      const time = now();
      return !!(await store.read())?.groups.some(
        g => g.id === id && g.formed && !g.ended && expiresAt(g) > time,
      );
    },
    sweep,
  };
}
