import { randomInt } from 'node:crypto';
import {
  ConflictError,
  InvalidInputError,
  UnavailableError,
} from '../../shared/errors.ts';
import {
  CALL_TIMES,
  COMPANION_LIMITS,
  MAX_ALIVE_CALLS,
  MEMBER_REPORTS_TO_HIDE,
  REPORT_RETENTION_MS,
  checkName,
  newCallId,
  newMemberRef,
  statSlot,
  type CallReport,
  type PhraseId,
  type ReportReason,
  type StatKey,
} from './domain.ts';

/** Um só trecho até a Estação Maracanã, seja qual for o transporte seguinte. */
export const ROUTES = ['station', 'bus'] as const;
export type Route = (typeof ROUTES)[number];
export const REPLIES = ['yes', 'no', 'skip'] as const;
export type Reply = (typeof REPLIES)[number];
export const DECLINES = [
  'company',
  'time',
  'route',
  'alone',
  'known',
  'other',
] as const;
export type Decline = (typeof DECLINES)[number];
const MINUTE = 60_000;
export const closesAt = (at: number) => at - 5 * MINUTE;
export const checkAt = (at: number) => at + 10 * MINUTE;
export const expiresAt = (group: Departure) =>
  group.at + (group.formed ? CALL_TIMES.lifetimeMs.home : 40 * MINUTE);

export type Rider = {
  student: string;
  ref: string;
  name: string;
  phrase: PhraseId | null;
  reply: Reply | null;
  /** Só o iPhone que pediu aviso. Nunca sai na vista dos participantes. */
  token: string | null;
};

export type Departure = {
  id: string;
  route: Route;
  at: number;
  riders: Rider[];
  formed: boolean;
  ended: boolean;
  arrived: boolean;
  reporters: string[];
  respondents: string[];
  positives: number;
  expired: boolean;
  /** Frase escolhida uma só vez quando a segunda pessoa entra. */
  signal: string | null;
};

const SIGNALS = [
  'Lua cheia',
  'Vento sul',
  'Chuva de estrelas',
  'Pipa no céu',
  'Sol de inverno',
  'Maré alta',
  'Farol aceso',
  'Céu de verão',
  'Canto de sabiá',
  'Onda azul',
  'Noite de festa',
  'Balão azul',
  'Samba de roda',
  'Fim de tarde',
  'Raio de sol',
  'Flor de maio',
  'Bola na rede',
  'Brisa do mar',
  'Folha ao vento',
  'Ipê amarelo',
  'Barco a vela',
  'Serra verde',
  'Nuvem branca',
  'Violão na praça',
  'Jardim em flor',
] as const;

/** Todos os aparelhos recebem a frase já escolhida. Só repetimos uma frase
 * com um número se todas estiverem em uso no mesmo portão. */
function chooseSignal(groups: Departure[], route: Route, now: number) {
  const used = new Set(
    groups
      .filter(
        g => g.route === route && g.formed && !g.ended && now < checkAt(g.at),
      )
      .map(g => g.signal),
  );
  const first = randomInt(SIGNALS.length);
  for (let offset = 0; ; offset++) {
    const phrase = SIGNALS[(first + offset) % SIGNALS.length];
    const round = Math.floor(offset / SIGNALS.length) + 1;
    const label = round === 1 ? phrase : `${phrase} · ${round}`;
    if (!used.has(label)) return label;
  }
}

export type DepartureAction =
  | {
      action: 'accept';
      route: Route;
      at: number;
      name: string;
      replace?: string;
    }
  | { action: 'cancel' | 'leave'; request: string }
  | { action: 'say'; request: string; phrase: PhraseId }
  | { action: 'answer'; request: string; reply: Reply }
  | { action: 'report'; request: string; reason: ReportReason }
  | { action: 'block'; request: string; ref: string }
  | { action: 'notify'; request: string; token: string | null };

export type DepartureView = {
  request: string;
  route: Route;
  at: number;
  name: string;
  phase: 'waiting' | 'formed' | 'expired' | 'ended' | 'feedback' | 'done';
  signal: string | null;
  members: {
    ref: string;
    name: string;
    you: boolean;
    phrase: PhraseId | null;
  }[];
  /** Só a própria resposta. A de outro participante não faz parte do contrato. */
  reply: Reply | null;
  notifying: boolean;
};

export type DepartureCounts = Partial<Record<StatKey, number>>;
export const changed = () =>
  new ConflictError(
    'departure_changed',
    'Refresh your departure before making this change',
  );
export const tooLate = () =>
  new ConflictError(
    'departure_closed',
    'The five minute acceptance window has closed',
  );
export function forStudent(groups: Departure[], student: string, now: number) {
  return groups.find(
    group =>
      expiresAt(group) > now && group.riders.some(r => r.student === student),
  );
}

export function phaseOf(group: Departure, now: number): DepartureView['phase'] {
  if (group.ended) return 'ended';
  if (!group.formed) return now >= closesAt(group.at) ? 'expired' : 'waiting';
  return now >= checkAt(group.at) ? 'feedback' : 'formed';
}

export function departureView(
  group: Departure | undefined,
  student: string,
  now: number,
): DepartureView | null {
  if (!group || expiresAt(group) <= now) return null;
  const me = group.riders.find(r => r.student === student);
  if (!me) return null;
  const phase = phaseOf(group, now);
  const visible = phase === 'formed';
  return {
    request: me.ref,
    route: group.route,
    at: group.at,
    name: me.name,
    phase: phase === 'feedback' && me.reply ? 'done' : phase,
    signal: visible ? group.signal : null,
    members: visible
      ? group.riders.map(r => ({
          ref: r.ref,
          name: r.name,
          you: r === me,
          phrase: r.phrase,
        }))
      : [],
    reply: me.reply,
    notifying: phase === 'waiting' && !!me.token,
  };
}

/** Sem anfitrião. Ao restar uma pessoa, o encontro acaba para ela também. */
export function removeRider(
  groups: Departure[],
  group: Departure,
  student: string,
) {
  group.riders = group.riders.filter(r => r.student !== student);
  if (!group.riders.length) groups.splice(groups.indexOf(group), 1);
  else if (group.riders.length < 2) group.ended = true;
}

function checkDeparture(at: number, now: number) {
  if (
    !Number.isSafeInteger(at) ||
    at % (5 * MINUTE) !== 0 ||
    at > now + CALL_TIMES.leadMs
  )
    throw new InvalidInputError('Choose a five-minute slot within three hours');
  if (now >= closesAt(at)) throw tooLate();
  if (statSlot(new Date(at)).day !== statSlot(new Date(now)).day)
    throw new InvalidInputError('Choose a departure today');
}

function accept(
  groups: Departure[],
  student: string,
  action: Extract<DepartureAction, { action: 'accept' }>,
  now: number,
  excluded: ReadonlySet<string>,
): DepartureCounts {
  const { at, route } = action;
  const name = checkName(action.name);
  const previous = forStudent(groups, student, now);
  if (previous) {
    const me = previous.riders.find(r => r.student === student)!;
    const phase = phaseOf(previous, now);
    if (
      (phase === 'waiting' || phase === 'formed') &&
      previous.at === at &&
      previous.route === route &&
      me.name === name
    )
      return {}; // resposta perdida ou dois aparelhos da mesma conta
    if (
      phase === 'formed' ||
      (phase === 'waiting' && action.replace !== me.ref) ||
      (action.replace && action.replace !== me.ref)
    )
      throw changed();
  } else if (action.replace) throw changed();
  checkDeparture(at, now);
  if (previous) removeRider(groups, previous, student);
  const rider: Rider = {
    student,
    ref: newMemberRef(),
    name,
    phrase: null,
    reply: null,
    token: null,
  };
  const same = groups.filter(g => !g.ended && g.at === at && g.route === route);
  // Primeiro os pedidos sozinhos. A turma já formada também aceita até oito.
  const group = same
    .filter(
      g =>
        !g.reporters.includes(student) &&
        !g.respondents.includes(student) &&
        g.riders.length < COMPANION_LIMITS.capacity.home.max &&
        !g.riders.some(r => excluded.has(r.student)),
    )
    .sort((a, b) => Number(a.formed) - Number(b.formed))[0];
  const counts: DepartureCounts = {
    return_requests: 1,
    [route === 'station' ? 'return_station' : 'return_bus']: 1,
  };
  if (!group) {
    if (groups.length >= MAX_ALIVE_CALLS)
      throw new UnavailableError('companion_full', 'Try again later');
    groups.push({
      id: newCallId(),
      at,
      route,
      riders: [rider],
      formed: false,
      ended: false,
      arrived: false,
      reporters: [],
      respondents: [],
      positives: 0,
      expired: false,
      signal: null,
    });
  } else {
    group.riders.push(rider);
    counts.return_matched = group.formed ? 1 : 2;
    if (!group.formed) {
      group.signal = chooseSignal(groups, route, now);
      group.formed = true;
      counts.return_groups = 1;
    }
  }
  return counts;
}

export type ChangeResult = {
  counts: DepartureCounts;
  report?: Omit<CallReport, 'id'>;
};

/** Muda somente uma cópia de trabalho. O repositório publica a revisão inteira ou nenhuma parte. */
export function changeDeparture(
  groups: Departure[],
  student: string,
  action: DepartureAction,
  now: number,
  excluded: ReadonlySet<string>,
): ChangeResult {
  if (action.action === 'accept')
    return { counts: accept(groups, student, action, now, excluded) };
  const group = forStudent(groups, student, now);
  const me = group?.riders.find(r => r.student === student);
  if (!group || !me || me.ref !== action.request) throw changed();
  const phase = phaseOf(group, now);
  if (action.action === 'notify') {
    if (phase !== 'waiting') throw changed();
    me.token = action.token;
    return { counts: {} };
  }
  if (action.action === 'cancel' || action.action === 'leave') {
    if (action.action === 'cancel' && phase !== 'waiting') throw changed();
    removeRider(groups, group, student);
    return {
      counts:
        phase === 'waiting'
          ? { return_cancelled: 1 }
          : phase === 'formed'
            ? { return_left: 1 }
            : {},
    };
  }
  if (!group.formed) throw changed();
  if (action.action === 'report') {
    group.reporters.push(student);
    const hidden =
      action.reason === 'harassment' ||
      group.reporters.length >= MEMBER_REPORTS_TO_HIDE;
    const people = group.riders.map(r => ({
      student: r.student,
      name: r.name,
      host: false,
    }));
    const report: Omit<CallReport, 'id'> = {
      callId: group.id,
      kind: 'home',
      at: new Date(group.at),
      spot: group.route === 'station' ? 'portao-1' : 'portao-5',
      destination: group.route === 'station' ? 'station' : 'onibus',
      note: '',
      names: people.map(p => p.name),
      people,
      reporterStudent: student,
      reason: action.reason,
      source: 'member',
      count: group.reporters.length,
      hidden,
      hiddenBy: hidden ? 'reports' : null,
      reviewedAt: null,
      callExpiresAt: new Date(expiresAt(group)),
      createdAt: new Date(now),
      expiresAt: new Date(now + REPORT_RETENTION_MS),
    };
    if (hidden) group.ended = true;
    removeRider(groups, group, student);
    return {
      counts: hidden
        ? { reports_member: 1, hidden_reports: 1 }
        : { reports_member: 1 },
      report,
    };
  }
  if (group.ended) throw changed();
  if (action.action === 'block') {
    if (
      phase !== 'formed' ||
      !group.riders.some(r => r.ref === action.ref && r !== me)
    )
      throw changed();
    removeRider(groups, group, student);
    return { counts: { return_blocked: 1 } };
  }
  if (action.action === 'say') {
    if (phase !== 'formed') throw changed();
    if (me.phrase === action.phrase) return { counts: {} };
    me.phrase = action.phrase;
    const counts: DepartureCounts = { [`phrase_${action.phrase}`]: 1 };
    if (action.phrase === 'at_spot' && !group.arrived) {
      group.arrived = true;
      counts.return_arrived = 1;
    }
    return { counts };
  }
  if (action.action === 'answer') {
    if (me.reply === action.reply) return { counts: {} };
    if (
      me.reply ||
      (phase !== 'feedback' &&
        (me.phrase !== 'at_spot' ||
          group.riders.filter(r => r.phrase === 'at_spot').length < 2))
    )
      throw changed();
    group.respondents.push(student);
    me.reply = action.reply;
    const counts: DepartureCounts = { [`return_${action.reply}`]: 1 };
    if (action.reply === 'yes') group.positives++;
    const positives = group.positives;
    if (action.reply === 'yes' && positives >= 2) {
      if (positives === 2) counts.return_confirmed = 1;
      counts.return_met = positives === 2 ? 2 : 1;
    }
    return { counts };
  }
  throw changed();
}
