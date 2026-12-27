import { AppError } from '@root/shared/errors/AppError';
import {
  CampusNowError,
  ENDS_TO_CLOSE,
  floorsOf,
  KINDS_BY_CAMPUS,
  monthOf,
  NOTICE_BLOCKS,
  NOTICE_GATES,
  placeKey,
  placeTypeOf,
  previousMonth,
  SAO_GONCALO_BLOCKS,
  STATUSES_BY_KIND,
  type CampusNotice,
  type CampusInterest,
  type WaitSummary,
  type CommunitySummary,
  type Earned,
  type NoticeAnswer,
  type NoticeCampus,
  type NoticeKind,
  type NoticePlace,
  type NoticeRequest,
  type NoticeResult,
  type NoticeState,
  type NoticeStatus,
  type Standing,
  type YouSummary,
} from '@root/modules/campus-now/domain/campusNow';
import type {
  CampusNowServerPort,
  CampusPushServerPort,
} from '@root/modules/campus-now/application/ports';
import type { DemoClock } from '../clock';
import {
  DEMO_CAMPUS_WEEK,
  DEMO_CONTRIBUTOR,
  DEMO_HELPERS_TODAY,
  DEMO_NOTICE_SEEDS,
  DEMO_PROBLEMS,
  DEMO_SAO_GONCALO_PROBLEMS,
  DEMO_WEEK,
  type DemoNoticeSeed,
} from '../data/campus';

/*
 * O Agora no campus da demo: as regras do servidor
 * (server/src/modules/campus-now), na memória e simplificadas. O aluno da
 * demo é o único que age; os avisos dele ganham, com o tempo, quem viu, uma
 * confirmação e um "Valeu" de alunos inventados, para a aba Você mostrar o
 * que o app mostra de verdade.
 */

const MINUTE = 60 * 1000;

/** Quanto cada situação vale, em minutos (STATUSES do servidor). */
const MINUTES: Record<NoticeKind, Partial<Record<NoticeStatus, number>>> = {
  elevators: { short_queue: 45, long_queue: 60, stopped: 180 },
  ru: { no_queue: 15, short_queue: 30, long_queue: 30, closed: 120 },
  power: { no_power: 120, no_ac: 120, no_outlets: 120 },
  internet: { wifi_down: 120, wifi_slow: 120 },
  restroom: { no_water: 120, closed: 180, no_paper: 120 },
  access: { gate_closed: 360, ramp_closed: 360, room_locked: 60 },
};
const MAX_LIFE_MS = 12 * 60 * MINUTE;
const FLAGS_TO_REMOVE = 3;
const DAILY_NOTICE_LIMIT = 10;
const SEEN_LIMIT = 50;
const POINTS = { notice: 10, answer: 3, confirmed: 5, thanks: 1 } as const;
const POINTS_NOTICES_PER_DAY = 5;
const POINTS_ANSWERS_PER_DAY = 10;
const LEVEL_POINTS = [0, 100, 300, 800, 2000] as const;
const TRUSTED_LEVEL = 3;
const ROOM = /^[A-Z0-9]{2,6}$/;

/** Os alunos inventados que reagem ao aviso do aluno da demo. */
const CROWD = {
  /** Quantos veem por minuto, até o teto. */
  viewsPerMinute: 3,
  maxViews: 60,
  confirmAfterMs: 2 * MINUTE,
  thankAfterMs: 4 * MINUTE,
};

type Notice = {
  id: string;
  campus: NoticeCampus;
  kind: NoticeKind;
  status: NoticeStatus;
  place: NoticePlace;
  placeKey: string;
  /** Do aluno da demo. */
  mine: boolean;
  level: number;
  trusted: boolean;
  confirmations: number;
  ends: number;
  flags: number;
  views: number;
  thanks: number;
  createdAt: number;
  expiresAt: number;
  firstConfirmedAt: number | null;
  lastConfirmedAt?: number;
  endedAt: number | null;
  removedAt: number | null;
};

type Answer = {
  answer: NoticeAnswer | null;
  thanked: boolean;
  flagged: boolean;
  seen: boolean;
};

function standing(points: number): Standing {
  const safe = Math.max(0, Math.floor(points));
  let index = 0;
  LEVEL_POINTS.forEach((at, i) => {
    if (safe >= at) index = i;
  });
  return {
    points: safe,
    level: index + 1,
    levelAt: LEVEL_POINTS[index],
    nextLevelAt: LEVEL_POINTS[index + 1] ?? null,
  };
}

const lifetimeMs = (kind: NoticeKind, status: NoticeStatus) =>
  (MINUTES[kind][status] ?? 60) * MINUTE;

const pad = (value: number) => String(value).padStart(2, '0');
/** O dia no fuso do aparelho, AAAA-MM-DD. */
const dayOf = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** A meia-noite da segunda-feira da semana de `now`. */
function weekStart(now: number): Date {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date;
}

/** Os dias de segunda a sexta do mês até hoje (ou o mês inteiro, se passou). */
function weekdaysOf(month: string, now: number): number {
  const [year, value] = month.split('-').map(Number);
  const today = dayOf(new Date(now));
  let total = 0;
  for (
    const date = new Date(year, value - 1, 1, 12);
    date.getMonth() === value - 1 && dayOf(date) <= today;
    date.setDate(date.getDate() + 1)
  )
    if (date.getDay() >= 1 && date.getDay() <= 5) total++;
  return total;
}

const invalid = () => new AppError('INVALID_INPUT');
const badPlace = () => new CampusNowError('place');

/** Confere o pedido como o servidor (checkNotice) e devolve o lugar limpo. */
function checkNotice({
  campus,
  kind,
  status,
  place,
}: NoticeRequest): NoticeRequest {
  if (
    !KINDS_BY_CAMPUS[campus].includes(kind) ||
    !STATUSES_BY_KIND[kind].includes(status)
  )
    throw invalid();
  const checked = (where: NoticePlace) => ({
    campus,
    kind,
    status,
    place: where,
  });
  const type = placeTypeOf(kind, status, campus);
  if (type === 'block' && place.type === 'campus')
    return checked({ type: 'campus' });
  if (place.type !== type) throw badPlace();
  switch (place.type) {
    case 'elevators':
    case 'ru':
    case 'campus':
      return checked({ type: place.type });
    case 'block':
      if (!SAO_GONCALO_BLOCKS.includes(place.block)) throw badPlace();
      return checked({ type: 'block', block: place.block });
    case 'gate':
      if (!NOTICE_GATES.includes(place.gate)) throw badPlace();
      return checked({ type: 'gate', gate: place.gate });
    case 'floor':
    case 'room': {
      const { block, floor } = place;
      if (!NOTICE_BLOCKS.includes(block)) throw badPlace();
      if (!floorsOf(block).includes(floor)) throw badPlace();
      if (place.type === 'floor')
        return checked({ type: 'floor', block, floor });
      const room = place.room.trim().toUpperCase();
      if (!ROOM.test(room)) throw badPlace();
      return checked({ type: 'room', block, floor, room });
    }
  }
}

export function createDemoCampus(clock: DemoClock): CampusNowServerPort {
  const notices = new Map<string, Notice>();
  const answers = new Map<string, Answer>();
  const contributor = { ...DEMO_CONTRIBUTOR };
  let today = { day: '', notices: 0, answers: 0, thanks: 0 };
  /** O aviso de cada semente, para repor quando ele vence sozinho. */
  const seeded = new Map<DemoNoticeSeed, string>();
  let sequence = 0;
  const nextId = () =>
    `demo${(++sequence).toString(36).padStart(4, '0')}${Math.random()
      .toString(36)
      .slice(2, 10)
      .padEnd(8, '0')}`;

  function plan(
    request: NoticeRequest,
    { mine, level, at }: { mine: boolean; level: number; at: number },
  ): Notice {
    return {
      id: nextId(),
      campus: request.campus,
      kind: request.kind,
      status: request.status,
      place: request.place,
      placeKey: placeKey(request.place),
      mine,
      level,
      trusted: level >= TRUSTED_LEVEL,
      confirmations: 0,
      ends: 0,
      flags: 0,
      views: 0,
      thanks: 0,
      createdAt: at,
      expiresAt:
        at + Math.min(MAX_LIFE_MS, lifetimeMs(request.kind, request.status)),
      firstConfirmedAt: null,
      endedAt: null,
      removedAt: null,
    };
  }

  const stateOf = (notice: Notice, now: number): NoticeState =>
    notice.removedAt
      ? 'removed'
      : notice.endedAt
        ? 'ended'
        : notice.expiresAt <= now
          ? 'expired'
          : 'active';
  const isActive = (notice: Notice, now: number) =>
    stateOf(notice, now) === 'active';
  const earlier = (a: Notice, b: Notice) =>
    a.createdAt - b.createdAt || a.id.localeCompare(b.id);

  /** O fim depois de um "Continua": a duração a partir de agora, até 12 horas. */
  const extended = (notice: Notice, now: number) =>
    Math.max(
      notice.expiresAt,
      Math.min(
        notice.createdAt + MAX_LIFE_MS,
        now + lifetimeMs(notice.kind, notice.status),
      ),
    );

  function seed(item: DemoNoticeSeed, now: number) {
    const notice = plan(item, {
      mine: false,
      level: item.level,
      at: now - item.minutesAgo * MINUTE,
    });
    notice.confirmations = item.confirmations;
    notice.views = 12 + item.minutesAgo * 2;
    if (item.confirmations) {
      notice.firstConfirmedAt = notice.createdAt + MINUTE;
      notice.lastConfirmedAt = now - 2 * MINUTE;
    }
    notices.set(notice.id, notice);
    seeded.set(item, notice.id);
  }

  /** O aviso inventado que venceu sozinho volta: a demo nunca envelhece. */
  function refill(now: number) {
    for (const item of DEMO_NOTICE_SEEDS) {
      const current = notices.get(seeded.get(item) ?? '');
      if (!current || stateOf(current, now) === 'expired') seed(item, now);
    }
  }

  /** As contagens do dia do aluno da demo (zeram à meia-noite). */
  function day(now: number) {
    const key = dayOf(new Date(now));
    if (today.day !== key)
      today = { day: key, notices: 0, answers: 0, thanks: 0 };
    return today;
  }

  const earned = (value: number): Earned => ({
    ...standing(contributor.points),
    earned: value,
  });

  /** Os alunos inventados que veem, confirmam e agradecem o aviso do aluno. */
  function crowd(now: number) {
    for (const notice of notices.values()) {
      if (!notice.mine || !isActive(notice, now)) continue;
      const elapsed = now - notice.createdAt;
      const views = Math.min(
        CROWD.maxViews,
        Math.floor((elapsed / MINUTE) * CROWD.viewsPerMinute),
      );
      if (views > notice.views) {
        contributor.viewsReceived += views - notice.views;
        notice.views = views;
      }
      if (elapsed >= CROWD.confirmAfterMs && !notice.firstConfirmedAt) {
        notice.confirmations += 1;
        notice.expiresAt = extended(notice, now);
        notice.firstConfirmedAt = now;
        supersede(notice, now);
        contributor.points += POINTS.confirmed;
        contributor.confirmedNotices += 1;
      }
      if (elapsed >= CROWD.thankAfterMs && notice.thanks === 0) {
        notice.thanks = 1;
        contributor.points += POINTS.thanks;
        contributor.thanksReceived += 1;
      }
    }
  }

  /** Antes de cada leitura: o relógio andou. */
  function tick(now: number) {
    refill(now);
    crowd(now);
  }

  function view(notice: Notice, now: number): CampusNotice {
    const answer = answers.get(notice.id);
    return {
      id: notice.id,
      campus: notice.campus,
      kind: notice.kind,
      status: notice.status,
      place: notice.place,
      createdAt: notice.createdAt,
      lastConfirmedAt: notice.lastConfirmedAt ?? notice.firstConfirmedAt,
      expiresAt: notice.expiresAt,
      state: stateOf(notice, now),
      confirmations: notice.confirmations,
      ends: notice.ends,
      confirmed: notice.confirmations > 0 || notice.trusted,
      level: notice.trusted ? notice.level : null,
      mine: notice.mine,
      answer: answer?.answer ?? null,
      thanked: answer?.thanked ?? false,
      flagged: answer?.flagged ?? false,
      views: notice.mine ? notice.views : null,
      thanks: notice.mine ? notice.thanks : null,
    };
  }

  const answerOf = (id: string): Answer => {
    let answer = answers.get(id);
    if (!answer) {
      answer = { answer: null, thanked: false, flagged: false, seen: false };
      answers.set(id, answer);
    }
    return answer;
  };

  function activeNotice(id: string, now: number): Notice {
    const notice = notices.get(id);
    if (!notice || !isActive(notice, now)) throw new CampusNowError('gone');
    return notice;
  }

  /** Os pontos da resposta (até o limite do dia) e a contagem de sempre. */
  function answerPoints(now: number): Earned {
    const counts = day(now);
    counts.answers += 1;
    const value = counts.answers <= POINTS_ANSWERS_PER_DAY ? POINTS.answer : 0;
    contributor.points += value;
    contributor.answers += 1;
    return earned(value);
  }

  /** "Continua" de outro aluno; `null` se ele já tinha respondido. */
  function confirm(notice: Notice, now: number): Earned | null {
    const answer = answerOf(notice.id);
    if (answer.answer !== null) return null;
    answer.answer = 'confirm';
    notice.confirmations += 1;
    notice.expiresAt = extended(notice, now);
    notice.firstConfirmedAt ??= now;
    notice.lastConfirmedAt = now;
    supersede(notice, now);
    return answerPoints(now);
  }

  function supersede(latest: Notice, now: number) {
    if (latest.kind !== 'ru' && latest.kind !== 'elevators') return;
    for (const other of notices.values()) {
      if (
        other.campus === latest.campus &&
        other.kind === latest.kind &&
        other.status !== latest.status &&
        earlier(other, latest) < 0 &&
        isActive(other, now)
      )
        other.endedAt = now;
    }
  }

  function report(request: NoticeRequest, now: number): NoticeResult {
    const checked = checkNotice(request);
    const key = placeKey(checked.place);
    const same = [...notices.values()].filter(
      notice =>
        notice.campus === checked.campus &&
        notice.kind === checked.kind &&
        notice.placeKey === key &&
        isActive(notice, now),
    );
    const identical = same
      .filter(notice => notice.status === checked.status)
      .sort(earlier)[0];
    // igual a um que já vale: vira a confirmação dele
    if (identical) {
      const you = (!identical.mine && confirm(identical, now)) || earned(0);
      return {
        notice: view(identical, now),
        merged: true,
        replaced: null,
        you,
      };
    }
    const counts = day(now);
    if (counts.notices >= DAILY_NOTICE_LIMIT) throw new CampusNowError('limit');
    counts.notices += 1;
    const notice = plan(checked, {
      mine: true,
      level: standing(contributor.points).level,
      at: now,
    });
    notices.set(notice.id, notice);
    // Uma mudança a confirmar mantém a última situação confirmada.
    let replaced: string | null = null;
    for (const other of same.sort((a, b) => earlier(b, a))) {
      if (checked.kind !== 'ru' && checked.kind !== 'elevators') continue;
      if (other.trusted || other.confirmations) {
        notice.trusted = false;
        continue;
      }
      other.endedAt = now;
      replaced ??= other.id;
    }
    const value = counts.notices <= POINTS_NOTICES_PER_DAY ? POINTS.notice : 0;
    contributor.points += value;
    contributor.notices += 1;
    return {
      notice: view(notice, now),
      merged: false,
      replaced,
      you: earned(value),
    };
  }

  function answerNotice(id: string, value: NoticeAnswer, now: number) {
    const notice = activeNotice(id, now);
    if (notice.mine) {
      if (value === 'confirm') throw new CampusNowError('own');
      // "Já resolveu": o "Acabou" de quem avisou encerra na hora
      notice.endedAt = now;
      return { notice: view(notice, now), you: earned(0) };
    }
    if (value === 'confirm') {
      const you = confirm(notice, now);
      if (!you) throw new CampusNowError('answered');
      return { notice: view(notice, now), you };
    }
    const answer = answerOf(id);
    if (answer.answer === 'end') throw new CampusNowError('answered');
    const previous = answer.answer;
    answer.answer = 'end';
    notice.ends += 1;
    if (notice.ends >= ENDS_TO_CLOSE) notice.endedAt = now;
    // de "Continua" para "Acabou" não dá pontos de novo
    const you = previous === null ? answerPoints(now) : earned(0);
    return { notice: view(notice, now), you };
  }

  function thank(id: string, now: number) {
    const notice = activeNotice(id, now);
    if (notice.mine) throw new CampusNowError('own');
    const answer = answerOf(id);
    if (!answer.thanked) {
      answer.thanked = true;
      notice.thanks += 1;
      day(now).thanks += 1;
    }
    return { notice: view(notice, now), you: earned(0) };
  }

  function flag(id: string, now: number) {
    const notice = activeNotice(id, now);
    if (notice.mine) throw new CampusNowError('own');
    const answer = answerOf(id);
    if (answer.flagged) return;
    answer.flagged = true;
    notice.flags += 1;
    if (notice.flags >= FLAGS_TO_REMOVE) notice.removedAt = now;
  }

  function seen(ids: readonly string[]) {
    for (const id of [...new Set(ids)].slice(0, SEEN_LIMIT)) {
      const notice = notices.get(id);
      if (!notice || notice.mine) continue;
      const answer = answerOf(id);
      if (answer.seen) continue;
      answer.seen = true;
      notice.views += 1;
    }
  }

  /** Os avisos do aluno da demo desde a segunda-feira (fora os tirados do ar). */
  const mineThisWeek = (now: number) =>
    [...notices.values()].filter(
      notice =>
        notice.mine &&
        !notice.removedAt &&
        notice.createdAt >= weekStart(now).getTime(),
    );

  function summary(campus: NoticeCampus, now: number): YouSummary {
    const week = mineThisWeek(now);
    const todayKey = dayOf(new Date(now));
    return {
      you: standing(contributor.points),
      counts: {
        notices: contributor.notices,
        answers: contributor.answers,
        confirmedNotices: contributor.confirmedNotices,
        thanksReceived: contributor.thanksReceived,
        viewsReceived: contributor.viewsReceived,
      },
      week: {
        notices: DEMO_WEEK.notices + week.length,
        views:
          DEMO_WEEK.views + week.reduce((sum, item) => sum + item.views, 0),
        thanks:
          DEMO_WEEK.thanks + week.reduce((sum, item) => sum + item.thanks, 0),
      },
      today: [...notices.values()]
        .filter(
          notice =>
            notice.mine &&
            notice.campus === campus &&
            dayOf(new Date(notice.createdAt)) === todayKey,
        )
        .sort((a, b) => earlier(b, a))
        .map(notice => view(notice, now)),
    };
  }

  function community(
    campus: NoticeCampus,
    month: string,
    now: number,
  ): CommunitySummary {
    const current = monthOf(new Date(now));
    if (month !== current && month !== previousMonth(current)) throw invalid();
    const weekdays = weekdaysOf(month, now);
    // os problemas crescem com o mês: no começo, poucos dias e poucos avisos
    const seeds =
      campus === 'maracana'
        ? DEMO_PROBLEMS[month === current ? 'current' : 'previous']
        : DEMO_SAO_GONCALO_PROBLEMS;
    const problems = seeds
      .map(({ share, ...problem }) => {
        const days = Math.min(
          weekdays,
          Math.max(1, Math.round(share * weekdays)),
        );
        return {
          ...problem,
          days,
          notices: Math.max(
            days,
            Math.round((problem.notices * weekdays) / 21),
          ),
        };
      })
      .filter(() => weekdays > 0);
    const base = DEMO_CAMPUS_WEEK[campus];
    const week = mineThisWeek(now).filter(item => item.campus === campus);
    const answered = [...answers].filter(
      ([id, item]) => item.answer && notices.get(id)?.campus === campus,
    ).length;
    return {
      week: {
        from: dayOf(weekStart(now)),
        notices: base.notices + week.length,
        answers: base.answers + answered,
        views: base.views + week.reduce((sum, item) => sum + item.views, 0),
        minutesToEnd: base.minutesToEnd,
      },
      month: {
        month,
        weekdays,
        notices:
          problems.reduce((sum, item) => sum + item.notices, 0) +
          Math.round(weekdays / 2),
        problems,
      },
    };
  }

  const watches = new Map<string, CampusInterest>();
  let startedAt: number | null = null;
  let finishedAt: number | null = null;

  function live(now: number) {
    for (const item of watches.values()) {
      if (item.answeredAt || item.expiresAt <= now) continue;
      // A conta de teste simula colegas respondendo, sem chamar o servidor.
      if (now - item.startedAt < 15_000) continue;
      const source = notices.get(item.source);
      const isQueue = item.reason === 'queue';
      const meal = isQueue || item.reason === 'request';
      let result = source;
      if (meal) {
        const status =
          item.reason === 'request'
            ? 'long_queue'
            : source?.status === 'short_queue'
              ? 'no_queue'
              : 'short_queue';
        result = plan(
          { campus: 'maracana', kind: 'ru', status, place: { type: 'ru' } },
          { mine: false, level: 2, at: now - 1000 },
        );
        result.confirmations = 2;
        result.firstConfirmedAt = now;
        notices.set(result.id, result);
        supersede(result, now);
        item.message =
          status === 'no_queue'
            ? 'Bandejão sem fila.'
            : isQueue
              ? 'Fila pequena no bandejão.'
              : 'Fila grande no bandejão.';
      } else if (source) {
        source.endedAt = now;
        item.message =
          item.reason === 'elevators'
            ? 'Os elevadores voltaram a funcionar.'
            : item.reason === 'power'
              ? 'A luz voltou.'
              : item.label + ' reabriu.';
      }
      item.answeredAt = now;
      item.noticeId = result?.id ?? null;
    }
    const pending = watches.get('ru');
    const known = [...notices.values()].some(
      n =>
        n.campus === 'maracana' &&
        n.kind === 'ru' &&
        isActive(n, now) &&
        (n.confirmations > 0 || n.trusted),
    );
    return {
      requesters: known
        ? 0
        : pending && pending.expiresAt > now && !pending.answeredAt
          ? 8
          : 7,
      watches: [...watches.values()].filter(
        w => w.expiresAt + 30 * MINUTE > now,
      ),
    };
  }

  refill(clock.now());

  /** Faz a ação depois da espera da resposta, com o relógio de então. */
  const act = <T>(run: (now: number) => T, signal?: AbortSignal) =>
    clock.respond(() => {
      const now = clock.now();
      tick(now);
      return run(now);
    }, signal);

  return {
    watch: (source, enabled) =>
      act(now => {
        if (!enabled) watches.delete(source);
        else {
          const existing = watches.get(source);
          if (existing && existing.expiresAt > now && !existing.answeredAt)
            return live(now);
          const n = source === 'ru' ? null : activeNotice(source, now);
          const reason = !n
            ? 'request'
            : n.kind === 'ru'
              ? 'queue'
              : n.kind === 'power'
                ? 'power'
                : n.kind === 'access'
                  ? 'gate'
                  : 'elevators';
          const label =
            n?.place.type === 'floor'
              ? `Bloco ${n.place.block}, ${n.place.floor}º andar`
              : n?.place.type === 'gate'
                ? `Portão ${[1, 3, 4, 5, 6, 7][NOTICE_GATES.indexOf(n.place.gate)]}`
                : n?.kind === 'elevators'
                  ? 'Elevadores do bloco C'
                  : 'Bandejão';
          watches.set(source, {
            id: nextId(),
            source,
            reason,
            label,
            startedAt: now,
            expiresAt: now + (n ? 30 : 15) * MINUTE,
            answeredAt: null,
            message: null,
            noticeId: null,
          });
        }
        return live(now);
      }),
    wait: (command, options) =>
      act((now): WaitSummary => {
        if (startedAt && now - startedAt > (finishedAt ? 8 * 60 : 90) * MINUTE)
          startedAt = finishedAt = null;
        if (command === 'start' && !startedAt) startedAt = now;
        if (command === 'finish' && startedAt && !finishedAt) {
          if (now - startedAt < MINUTE) throw new CampusNowError('short');
          finishedAt = now;
        }
        if (
          (command === 'cancel' && !finishedAt) ||
          (command === 'withdraw' && finishedAt)
        )
          startedAt = finishedAt = null;
        const history = Array.from({ length: 5 }, (_, i) =>
          [690, 1050].flatMap((start, j) =>
            [5, 8, 14, 18, 15, 11, 8, 6].map((value, slot) => ({
              weekday: i + 1,
              minute: start + slot * 15,
              minutes: value + ((i + slot) % 3) - j,
              samples: 9 + i,
            })),
          ),
        );
        return {
          startedAt,
          finishedAt,
          estimate: { low: 12, high: 16, samples: finishedAt ? 10 : 9 },
          history: history.flat(),
        };
      }, options?.signal),
    list: (campus, options) =>
      act(now => {
        const activity = campus === 'maracana' ? live(now) : undefined;
        const helped =
          today.day === dayOf(new Date(now)) &&
          today.notices + today.answers + today.thanks > 0;
        return {
          notices: [...notices.values()]
            .filter(notice => notice.campus === campus && isActive(notice, now))
            .sort((a, b) => earlier(b, a))
            .map(notice => view(notice, now)),
          live: activity,
          helpersToday: DEMO_HELPERS_TODAY + (helped ? 1 : 0),
          you: standing(contributor.points),
        };
      }, options?.signal),
    report: request => act(now => report(request, now)),
    answer: (id, value) => act(now => answerNotice(id, value, now)),
    thank: id => act(now => thank(id, now)),
    flag: id => act(now => flag(id, now)),
    seen: ids => act(() => seen(ids)),
    you: (campus, options) => act(now => summary(campus, now), options?.signal),
    community: (campus, month, options) =>
      act(now => community(campus, month, now), options?.signal),
  };
}

/**
 * O Agora no campus em segundo plano do iPhone na demo: sem servidor, não há
 * push, e a chave de avisos do campus não aparece no iPhone. No Android, a
 * demo segue pela tarefa sem tela, lendo a lista de mentira.
 */
export function createDemoCampusPush(): CampusPushServerPort {
  return {
    status: async () => ({ available: false, registered: false }),
    register: async () => {
      throw new AppError('SERVICE_UNAVAILABLE');
    },
    unregister: async () => undefined,
  };
}
