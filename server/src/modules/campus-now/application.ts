import {
  createActivity,
  resultTitle,
  type ActivityRepository,
  type CampusDayStats,
  type CampusStatKey,
} from './activity.ts';
import { systemClock, type Clock } from '../../shared/clock.ts';
import { STATS_RETENTION_MS } from '../../shared/dailyStats.ts';
import type { PushDevice, PushResult, PushSender } from '../../shared/push.ts';
import {
  ConflictError,
  ForbiddenError,
  InvalidInputError,
  LimitError,
  NotFoundError,
  UnavailableError,
} from '../../shared/errors.ts';
import type { StudentActor } from '../students/ports.ts';
import {
  addDays,
  ANSWER_RETENTION_MS,
  checkNotice,
  DAILY_NOTICE_LIMIT,
  DAY_RETENTION_MS,
  earlier,
  exclusive,
  retired,
  emptyContributor,
  ENDS_TO_CLOSE,
  extendedExpiry,
  FLAGS_TO_REMOVE,
  isActive,
  isConfirmed,
  MAX_ACTIVE_NOTICES,
  monthOf,
  monthRange,
  monthSummary,
  newNoticeId,
  noticeView,
  placeKey,
  planNotice,
  POINTS,
  POINTS_ANSWERS_PER_DAY,
  POINTS_NOTICES_PER_DAY,
  previousMonth,
  saoPaulo,
  SEEN_LIMIT,
  standing,
  startOfDay,
  weekdaysOf,
  weekStart,
  weekSummary,
  type Answer,
  type Contributor,
  type ContributorChange,
  type DayField,
  type Notice,
  type NoticeCampus,
} from './domain.ts';
import type {
  AnswerRepository,
  CampusNow,
  CampusPushDeviceRepository,
  CampusStatsRepository,
  Community,
  ContributorRepository,
  DayRepository,
  Earned,
  NoticeRepository,
  ReportResult,
} from './ports.ts';
import {
  ALERT_EXPIRY_MS,
  confirmedText,
  isQuietTime,
  levelText,
  PUSH_DEVICE_TTL_MS,
  THANKS_EXPIRY_MS,
  THANKS_LOOKBACK_MS,
  thanksText,
  WAKE_EXPIRY_MS,
  WAKE_INTERVAL_MS,
  type AlertText,
  type CampusPushDevice,
} from './push.ts';

/** A lista que vale para todos fica guardada por poucos segundos. */
export const LIST_CACHE_MS = 5 * 1000;
/** "Quantos ajudaram hoje" muda devagar: um minuto. */
export const HELPERS_CACHE_MS = 60 * 1000;
/** O campus somado: dez minutos. */
export const COMMUNITY_CACHE_MS = 10 * 60 * 1000;
/** A moderação olha os denunciados dos últimos 7 dias. */
export const FLAGGED_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** Os dias dos números da moderação (avisos por dia e por lugar). */
export const MODERATION_DAYS = 14;
/** O histórico de um aluno na moderação: 30 dias. */
const STUDENT_HISTORY_MS = 30 * 24 * 60 * 60 * 1000;
/** Quantos avisos cada parte da página da moderação mostra. */
const MODERATION_PAGE = 100;
const RECENT_PAGE = 50;

const notFound = () =>
  new NotFoundError(
    'notice_not_found',
    'The notice is over, was removed or never existed',
  );

/** Quantos iPhones são acordados de uma vez na rodada. */
const WAKE_BATCH = 20;

const pushUnavailable = () =>
  new UnavailableError(
    'push_unavailable',
    'Notifications to the iPhone are not available right now',
  );

const ownNotice = () =>
  new ForbiddenError(
    'own_notice',
    'Students do not confirm, thank or flag their own notice',
  );

const alreadyAnswered = () =>
  new ConflictError(
    'already_answered',
    'This student already answered this notice',
  );

/** Os dias dos números da moderação, do mais antigo a hoje. */
const reviewDays = (time: Date) => {
  const today = saoPaulo(time).day;
  return Array.from({ length: MODERATION_DAYS }, (_, index) =>
    addDays(today, index - MODERATION_DAYS + 1),
  );
};

/** Até quando a resposta de um aluno a um aviso fica no banco. */
const purgeOf = (notice: Notice) =>
  new Date(notice.createdAt.getTime() + ANSWER_RETENTION_MS);

const earnedOf = (contributor: Contributor | null, earned: number): Earned => ({
  ...standing(contributor?.points ?? 0),
  earned,
});

/**
 * Os casos de uso de Agora no campus. Todo pedido vem de um aluno
 * identificado (a sessão): é por ele que cada um responde uma vez a cada
 * aviso, que os pontos somam e que o limite do dia vale. Os outros alunos
 * nunca veem quem avisou.
 *
 * Para muitos alunos ao mesmo tempo, a lista que vale para todos fica
 * guardada por poucos segundos (e é refeita a cada gravação deste processo);
 * o que é de cada um (o que respondeu) vem numa consulta só, pelos ids.
 *
 * No iPhone (`pushDevices` e `push`), quem avisou recebe por push o aviso
 * confirmado, quantos agradeceram e o nível novo, e os aparelhos registrados
 * são acordados (o push silencioso) para o celular perguntar "ainda está
 * lá?" com a grade dele. Nenhum envio segura quem pediu; a falha vai só
 * para `onPushError`.
 *
 * O uso do dia (`stats`) é só contagem; uma falha ao gravá-la não atrapalha o
 * pedido de ninguém.
 */
export function createCampusNow({
  activity,
  notices,
  answers,
  contributors,
  days,
  stats = null,
  pushDevices = null,
  push = null,
  onPushError = () => undefined,
  now = systemClock,
  listCacheMs = LIST_CACHE_MS,
  helpersCacheMs = HELPERS_CACHE_MS,
  communityCacheMs = COMMUNITY_CACHE_MS,
}: {
  activity: ActivityRepository;
  notices: NoticeRepository;
  answers: AnswerRepository;
  contributors: ContributorRepository;
  days: DayRepository;
  /** `null`: nada é contado. */
  stats?: CampusStatsRepository | null;
  /** `null` (ou sem `push`): sem os avisos do Agora no campus no iPhone. */
  pushDevices?: CampusPushDeviceRepository | null;
  /** `null`: sem a chave do APNs, o push fica desligado. */
  push?: PushSender | null;
  onPushError?: (err: unknown) => void;
  now?: Clock;
  listCacheMs?: number;
  helpersCacheMs?: number;
  communityCacheMs?: number;
}): CampusNow {
  const at = () => new Date(now());
  const alerts = pushDevices && push ? { devices: pushDevices, push } : null;

  /** O push que não segura quem pediu: o erro vai só para `onPushError`. */
  const later = (task: () => Promise<unknown>) => {
    if (alerts) void task().catch(onPushError);
  };

  /** Soma ao uso do dia; erro ao gravar não sobe. */
  async function count(events: CampusStatKey[], time: Date) {
    if (!stats || !events.length) return;
    const counts: CampusDayStats['counts'] = {};
    for (const key of events) counts[key] = (counts[key] ?? 0) + 1;
    try {
      await stats.add(
        saoPaulo(time).day,
        counts,
        new Date(time.getTime() + STATS_RETENTION_MS),
      );
    } catch {
      // os números são o de menos: o aluno segue
    }
  }

  const extra = createActivity(activity, notices, {
    count,
    notify: answered =>
      later(async () => {
        for (let i = 0; i < answered.length; i += WAKE_BATCH) {
          await Promise.all(
            answered.slice(i, i + WAKE_BATCH).map(async item => {
              const time = at();
              if (!item.message || item.expiresAt <= time.getTime()) return;
              await alert(
                item.student,
                { title: resultTitle(item), body: item.message },
                `campus-once-${item.id}`,
                item.expiresAt - time.getTime(),
                time,
              ).catch(onPushError);
            }),
          );
        }
      }),
  });

  /** O que a Apple disse: o token que não recebe mais vai embora. */
  async function settle(entry: CampusPushDevice, result: PushResult) {
    if (result === 'gone')
      await alerts?.devices.forget(entry.student, entry.device.token);
    return result === 'sent';
  }

  /** O alerta para o iPhone do aluno, se ele registrou; das 22h às 7h, nada. */
  async function alert(
    student: string,
    text: AlertText,
    collapseId: string,
    expiresInMs: number,
    time: Date,
  ) {
    if (!alerts || isQuietTime(time)) return false;
    const entry = await alerts.devices.find(student, time);
    if (!entry) return false;
    const result = await alerts.push.send(entry.device, {
      ...text,
      thread: 'campus',
      collapseId,
      target: 'campus',
      expiresAt: new Date(time.getTime() + expiresInMs),
    });
    return settle(entry, result);
  }

  /** Soma os pontos; o nível que subiu vira um aviso para o aluno. */
  async function award(student: string, change: ContributorChange, time: Date) {
    const after = await contributors.add(student, change);
    const gained = change.points ?? 0;
    if (gained > 0) {
      const { level } = standing(after.points);
      if (level > standing(after.points - gained).level)
        later(() =>
          alert(
            student,
            levelText(level),
            'campus-level',
            ALERT_EXPIRY_MS,
            time,
          ),
        );
    }
    return after;
  }

  /**
   * O "quantos agradeceram" de um aviso que acabou, uma vez só (marcado
   * mesmo sem o iPhone registrado, para a rodada não voltar a ele).
   */
  async function tellThanks(id: string, time: Date) {
    if (!alerts) return;
    const notice = await notices.find(id);
    if (
      !notice ||
      notice.removedAt ||
      notice.thanks <= 0 ||
      notice.thanksToldAt ||
      !(await notices.markThanksTold(id, time))
    )
      return;
    await alert(
      notice.reporter,
      thanksText(notice),
      `campus-thanks-${id}`,
      THANKS_EXPIRY_MS,
      time,
    );
  }

  /**
   * O push silencioso, para o celular perguntar "ainda está lá?" com a grade
   * dele: das 7h às 22h, enquanto houver aviso do Maracanã que vale e está
   * confirmado (`confirmed`: quem chama já sabe que há), no máximo um a cada
   * meia hora por aparelho. Em São Gonçalo o celular não sabe o caminho do
   * aluno e não pergunta. Em lotes, sem segurar a rodada por um aparelho
   * lento.
   */
  async function wakeDevices(time: Date, confirmed = false) {
    if (!alerts?.push.wake || isQuietTime(time)) return 0;
    const sender = alerts.push;
    const live =
      confirmed ||
      (await activeNotices(time)).some(
        notice =>
          notice.campus === 'maracana' &&
          isActive(notice, time) &&
          isConfirmed(notice),
      );
    if (!live) return 0;
    const since = new Date(time.getTime() - WAKE_INTERVAL_MS);
    const due = await alerts.devices.listWakeable(time, since);
    let woken = 0;
    for (let start = 0; start < due.length; start += WAKE_BATCH) {
      const sent = await Promise.all(
        due.slice(start, start + WAKE_BATCH).map(async entry => {
          if (!(await alerts.devices.claimWake(entry.student, time, since)))
            return false;
          const result =
            (await sender.wake?.(entry.device, {
              wake: { campus: 'wake' },
              expiresAt: new Date(time.getTime() + WAKE_EXPIRY_MS),
            })) ?? 'failed';
          return settle(entry, result);
        }),
      );
      woken += sent.filter(Boolean).length;
    }
    return woken;
  }

  let cached: { value: Promise<Notice[]>; at: number } | null = null;
  /** Os que valem, da lista guardada (a falha não fica guardada). */
  function activeNotices(time: Date) {
    if (cached && time.getTime() - cached.at < listCacheMs) return cached.value;
    const entry = { value: notices.listActive(time), at: time.getTime() };
    cached = entry;
    entry.value.catch(() => {
      if (cached === entry) cached = null;
    });
    return entry.value;
  }
  /** Uma gravação mudou a lista: a próxima leitura vai ao banco. */
  const changed = () => {
    cached = null;
  };

  let helpers: { day: string; value: number; at: number } | null = null;
  async function helpersToday(time: Date) {
    const { day } = saoPaulo(time);
    if (
      helpers &&
      helpers.day === day &&
      time.getTime() - helpers.at < helpersCacheMs
    )
      return helpers.value;
    const value = await days.countDay(day);
    helpers = { day, value, at: time.getTime() };
    return value;
  }

  const communities = new Map<
    string,
    { value: Promise<Community>; at: number }
  >();

  /** Mais um (ou menos um) na contagem do dia do aluno. */
  const dayAdd = (
    student: string,
    field: DayField,
    amount: number,
    time: Date,
  ) =>
    days.add(
      student,
      saoPaulo(time).day,
      field,
      amount,
      new Date(time.getTime() + DAY_RETENTION_MS),
    );

  /** O aviso que vale agora; senão, 404. */
  async function activeNotice(id: string, time: Date) {
    const notice = await notices.find(id);
    if (!notice || !isActive(notice, time)) throw notFound();
    return notice;
  }

  /** O que o aluno fez com o aviso (para a resposta), lido de novo. */
  async function answerOf(notice: string, student: string) {
    const [answer] = await answers.forStudent(student, [notice]);
    return answer ?? null;
  }

  /**
   * Os pontos da primeira resposta de um aviso (dentro do limite do dia) e a
   * contagem de respostas de sempre.
   */
  async function answerPoints(student: string, time: Date) {
    const counts = await dayAdd(student, 'answers', 1, time);
    const earned = counts.answers <= POINTS_ANSWERS_PER_DAY ? POINTS.answer : 0;
    const contributor = await award(
      student,
      { points: earned, answers: 1 },
      time,
    );
    return earnedOf(contributor, earned);
  }

  /** Quem avisou perde os pontos de aviso tirado do ar, uma vez só. */
  async function penalize(notice: Notice) {
    if (await notices.setPenalized(notice.id, true))
      await contributors.add(notice.reporter, { points: POINTS.removed });
  }

  /**
   * "Continua" de outro aluno: empurra o fim e, na primeira confirmação,
   * dá os pontos de quem avisou. `null` se o aluno já tinha respondido.
   */
  async function confirm(notice: Notice, student: string, time: Date) {
    const recorded = await answers.answer(
      notice.id,
      student,
      'confirm',
      purgeOf(notice),
    );
    if (!recorded) return null;
    let updated = await notices.addConfirmation(
      notice.id,
      extendedExpiry(notice, time),
      time,
    );
    if (!updated) throw notFound();
    changed();
    const replaced = exclusive(notice.kind)
      ? await supersede(
          updated,
          await notices.listActiveAt(notice.kind, notice.placeKey, time),
          time,
        )
      : null;
    await extra.resolve(updated, time).catch(onPushError);
    if (
      !updated.firstConfirmedAt &&
      (await notices.markFirstConfirmed(notice.id, time))
    ) {
      await award(
        notice.reporter,
        { points: POINTS.confirmed, confirmedNotices: 1 },
        time,
      );
      updated = { ...updated, firstConfirmedAt: time };
      // quem avisou fica sabendo, e os iPhones acordam para o "ainda está lá?"
      const confirmed = updated;
      later(async () => {
        await alert(
          confirmed.reporter,
          confirmedText(confirmed),
          `campus-confirmed-${confirmed.id}`,
          ALERT_EXPIRY_MS,
          time,
        );
        if (confirmed.campus === 'maracana') await wakeDevices(time, true);
      });
    }
    const you = await answerPoints(student, time);
    changed();
    return { notice: updated, you, replaced };
  }

  /** Uma alteração só substitui a situação confirmada depois de uma
   * confirmação independente. Avisos compatíveis seguem separados. */
  async function supersede(notice: Notice, others: Notice[], time: Date) {
    if (!exclusive(notice.kind)) return null;
    let replaced: string | null = null;
    for (const other of others.sort((a, b) => earlier(b, a))) {
      if (other.status === notice.status || earlier(other, notice) >= 0)
        continue;
      if (isConfirmed(other) && !notice.confirmations) continue;
      if (await notices.end(other.id, time, 'replaced')) {
        replaced ??= other.id;
        later(() => tellThanks(other.id, time));
      }
    }
    return replaced;
  }

  /** O pedido igual a um aviso que já vale vira a confirmação dele. */
  async function mergeInto(
    notice: Notice,
    student: string,
    time: Date,
  ): Promise<ReportResult> {
    const confirmed =
      notice.reporter === student ? null : await confirm(notice, student, time);
    const current = confirmed?.notice ?? notice;
    const you = confirmed?.you ?? earnedOf(await contributors.find(student), 0);
    return {
      notice: noticeView(
        current,
        student,
        await answerOf(current.id, student),
        time,
      ),
      merged: true,
      replaced: confirmed?.replaced ?? null,
      you,
    };
  }

  async function buildCommunity(
    month: string,
    campus: NoticeCampus,
    time: Date,
  ): Promise<Community> {
    const from = weekStart(time);
    const range = monthRange(month);
    const created = async (since: Date, until: Date) =>
      (await notices.listCreated(since, until)).filter(
        notice => notice.campus === campus,
      );
    const [week, inMonth] = await Promise.all([
      created(startOfDay(from), time),
      created(
        range.from,
        new Date(Math.min(range.to.getTime(), time.getTime())),
      ),
    ]);
    return {
      week: { from, ...weekSummary(week) },
      month: {
        month,
        weekdays: weekdaysOf(month, time),
        ...monthSummary(inMonth),
      },
    };
  }

  function community(month: string | null, campus: NoticeCampus) {
    const time = at();
    const current = monthOf(time);
    const wanted = month ?? current;
    if (wanted !== current && wanted !== previousMonth(current))
      throw new InvalidInputError(
        'month must be the current month or the previous one',
      );
    const cacheKey = `${campus}:${wanted}`;
    const entry = communities.get(cacheKey);
    if (entry && time.getTime() - entry.at < communityCacheMs)
      return entry.value;
    const fresh = {
      value: buildCommunity(wanted, campus, time),
      at: time.getTime(),
    };
    communities.set(cacheKey, fresh);
    fresh.value.catch(() => {
      if (communities.get(cacheKey) === fresh) communities.delete(cacheKey);
    });
    return fresh.value;
  }

  return {
    live: ({ studentId }) => extra.live(studentId, now()),
    watch: (source, enabled, { studentId }) =>
      extra.watch(studentId, source, enabled, at()),
    wait: ({ studentId }, command) => extra.wait(studentId, now(), command),
    async list({ studentId }: StudentActor, campus = 'maracana') {
      const time = at();
      const [all, contributor, helped] = await Promise.all([
        activeNotices(time),
        contributors.find(studentId),
        helpersToday(time),
      ]);
      const live = all
        .filter(notice => notice.campus === campus && isActive(notice, time))
        .sort((a, b) => earlier(b, a));
      const mine = await answers.forStudent(
        studentId,
        live.map(notice => notice.id),
      );
      const byNotice = new Map<string, Answer>(
        mine.map(answer => [answer.notice, answer]),
      );
      return {
        notices: live.map(notice =>
          noticeView(notice, studentId, byNotice.get(notice.id), time),
        ),
        helpersToday: helped,
        you: standing(contributor?.points ?? 0),
      };
    },

    async report(request, { studentId }) {
      const time = at();
      const checked = checkNotice(request);
      if (retired.has(checked.status))
        throw new InvalidInputError('This notice is no longer available');
      const key = placeKey(checked.place, checked.campus);
      const same = await notices.listActiveAt(checked.kind, key, time);
      const identical = same
        .filter(notice => notice.status === checked.status)
        .sort(earlier)[0];
      if (identical) return mergeInto(identical, studentId, time);

      if ((await notices.countActive(time)) >= MAX_ACTIVE_NOTICES)
        throw new UnavailableError(
          'campus_full',
          'Too many notices are active right now; try again in a few minutes',
        );
      const counts = await dayAdd(studentId, 'notices', 1, time);
      if (counts.notices > DAILY_NOTICE_LIMIT) {
        await dayAdd(studentId, 'notices', -1, time);
        throw new LimitError(
          'notice_limit_reached',
          `A student posts at most ${DAILY_NOTICE_LIMIT} notices a day`,
        );
      }
      const before = await contributors.find(studentId);
      const notice = planNotice(checked, {
        id: newNoticeId(),
        reporter: studentId,
        level: standing(before?.points ?? 0).level,
        now: time,
      });
      if (exclusive(notice.kind) && same.some(isConfirmed))
        notice.trusted = false;
      await notices.create(notice);
      changed();

      // duas pessoas avisaram o mesmo ao mesmo tempo: fica o primeiro, e
      // este vira a confirmação dele (os dois pedidos chegam à mesma conta)
      const twin = (await notices.listActiveAt(checked.kind, key, time))
        .filter(
          other =>
            other.id !== notice.id &&
            other.status === checked.status &&
            earlier(other, notice) < 0,
        )
        .sort(earlier)[0];
      if (twin) {
        await notices.end(notice.id, time, 'replaced');
        await dayAdd(studentId, 'notices', -1, time);
        return mergeInto(twin, studentId, time);
      }

      const replaced = await supersede(notice, same, time);
      changed();

      const earned =
        counts.notices <= POINTS_NOTICES_PER_DAY ? POINTS.notice : 0;
      const contributor = await award(
        studentId,
        { points: earned, notices: 1 },
        time,
      );
      // o aviso de quem é de confiança já vale para todos: os iPhones acordam
      if (notice.trusted && notice.campus === 'maracana')
        later(() => wakeDevices(time, true));
      return {
        notice: noticeView(notice, studentId, null, time),
        merged: false,
        replaced,
        you: earnedOf(contributor, earned),
      };
    },

    async answer(id, value, { studentId }) {
      const time = at();
      const notice = await activeNotice(id, time);
      if (notice.reporter === studentId) {
        if (value === 'confirm') throw ownNotice();
        // "Já resolveu": o "Acabou" de quem avisou encerra na hora
        if (await notices.end(id, time, 'reporter'))
          later(() => tellThanks(id, time));
        changed();
        return {
          notice: noticeView(
            { ...notice, endedAt: time, endedBy: 'reporter' },
            studentId,
            null,
            time,
          ),
          you: earnedOf(await contributors.find(studentId), 0),
        };
      }
      if (value === 'confirm') {
        const confirmed = await confirm(notice, studentId, time);
        if (!confirmed) throw alreadyAnswered();
        return {
          notice: noticeView(
            confirmed.notice,
            studentId,
            await answerOf(id, studentId),
            time,
          ),
          you: confirmed.you,
        };
      }
      const recorded = await answers.answer(
        id,
        studentId,
        'end',
        purgeOf(notice),
      );
      if (!recorded) throw alreadyAnswered();
      let updated = (await notices.addEnd(id)) ?? notice;
      if (
        updated.ends >= ENDS_TO_CLOSE &&
        !updated.endedAt &&
        (await notices.end(id, time, 'answers'))
      ) {
        updated = { ...updated, endedAt: time, endedBy: 'answers' };
        await extra.resolve(updated, time).catch(onPushError);
        later(() => tellThanks(id, time));
      }
      changed();
      // de "Continua" para "Acabou" não dá pontos de novo
      const you =
        recorded.previous === null
          ? await answerPoints(studentId, time)
          : earnedOf(await contributors.find(studentId), 0);
      return {
        notice: noticeView(
          updated,
          studentId,
          await answerOf(id, studentId),
          time,
        ),
        you,
      };
    },

    async thank(id, { studentId }) {
      const time = at();
      const notice = await activeNotice(id, time);
      if (notice.reporter === studentId) throw ownNotice();
      let updated = notice;
      if (await answers.mark(id, studentId, 'thanked', purgeOf(notice))) {
        updated = (await notices.addThanks(id)) ?? notice;
        await award(
          notice.reporter,
          { points: POINTS.thanks, thanksReceived: 1 },
          time,
        );
        await dayAdd(studentId, 'thanks', 1, time);
        changed();
      }
      return {
        notice: noticeView(
          updated,
          studentId,
          await answerOf(id, studentId),
          time,
        ),
        you: earnedOf(await contributors.find(studentId), 0),
      };
    },

    async flag(id, { studentId }) {
      const time = at();
      const notice = await activeNotice(id, time);
      if (notice.reporter === studentId) throw ownNotice();
      if (!(await answers.mark(id, studentId, 'flagged', purgeOf(notice))))
        return;
      const updated = await notices.addFlag(id);
      // três alunos dizem que não é verdade: sai do ar, e quem avisou perde
      // os pontos. Um aviso que a moderação manteve não sai mais assim
      if (
        updated &&
        updated.flags >= FLAGS_TO_REMOVE &&
        !updated.reviewedAt &&
        !updated.removedAt &&
        (await notices.remove(id, time, 'flags'))
      )
        await penalize(updated);
      changed();
    },

    async seen(ids, { studentId }) {
      const unique = [...new Set(ids)].slice(0, SEEN_LIMIT);
      if (!unique.length) return;
      const found = (await notices.findMany(unique)).filter(
        notice => notice.reporter !== studentId,
      );
      if (!found.length) return;
      const fresh = await answers.see(
        found.map(notice => ({ id: notice.id, purgeAt: purgeOf(notice) })),
        studentId,
      );
      if (!fresh.length) return;
      await notices.addViews(fresh);
      // "quantos viram" de cada um que avisou; a lista guardada não muda
      // por isso (só quem avisou vê o número)
      const byReporter = new Map<string, number>();
      for (const notice of found)
        if (fresh.includes(notice.id))
          byReporter.set(
            notice.reporter,
            (byReporter.get(notice.reporter) ?? 0) + 1,
          );
      for (const [reporter, views] of byReporter)
        await contributors.add(reporter, { viewsReceived: views });
    },

    async you({ studentId }, campus = 'maracana') {
      const time = at();
      const today = saoPaulo(time).day;
      const [contributor, mine] = await Promise.all([
        contributors.find(studentId),
        notices.listByReporter(studentId, startOfDay(weekStart(time))),
      ]);
      const counted = mine.filter(notice => !notice.removedAt);
      const all = contributor ?? emptyContributor(studentId);
      return {
        you: standing(all.points),
        counts: {
          notices: all.notices,
          answers: all.answers,
          confirmedNotices: all.confirmedNotices,
          thanksReceived: all.thanksReceived,
          viewsReceived: all.viewsReceived,
        },
        week: {
          notices: counted.length,
          views: counted.reduce((sum, notice) => sum + notice.views, 0),
          thanks: counted.reduce((sum, notice) => sum + notice.thanks, 0),
        },
        today: mine
          .filter(
            notice =>
              notice.campus === campus &&
              saoPaulo(notice.createdAt).day === today,
          )
          .sort((a, b) => earlier(b, a))
          .map(notice => noticeView(notice, studentId, null, time)),
      };
    },

    community: async (month, campus = 'maracana') => community(month, campus),

    async dropStudent(studentId) {
      const time = at();
      // o banido não recebe mais os avisos no iPhone
      await pushDevices?.remove(studentId);
      await extra.drop(studentId);
      for (const notice of await notices.listActiveBy(studentId, time))
        await notices.remove(notice.id, time, 'ban');
      changed();
    },

    async pushStatus({ studentId }) {
      const entry = await pushDevices?.find(studentId, at());
      return { available: Boolean(alerts), registered: Boolean(entry) };
    },

    async registerPush(device: PushDevice, { studentId }) {
      if (!alerts) throw pushUnavailable();
      const time = at();
      await alerts.devices.put({
        student: studentId,
        device: { platform: device.platform, token: device.token },
        updatedAt: time,
        expiresAt: new Date(time.getTime() + PUSH_DEVICE_TTL_MS),
      });
    },

    async unregisterPush({ studentId }) {
      await pushDevices?.remove(studentId);
    },

    async deliverPush() {
      if (!alerts) return;
      const time = at();
      // os que acabaram sozinhos (venceram), e os que o envio na hora perdeu
      const ended = await notices.listThanksPending(
        new Date(time.getTime() - THANKS_LOOKBACK_MS),
        time,
      );
      for (const notice of ended)
        await tellThanks(notice.id, time).catch(onPushError);
      await wakeDevices(time);
    },

    async moderation() {
      const time = at();
      const since = new Date(time.getTime() - FLAGGED_WINDOW_MS);
      const window = reviewDays(time);
      const [flagged, recent, live, created] = await Promise.all([
        notices.listFlagged(since, MODERATION_PAGE),
        notices.listRecent(RECENT_PAGE + MODERATION_PAGE),
        notices.listActive(time),
        notices.listCreated(startOfDay(window[0]), time),
      ]);
      // a semana cabe nos dias dos números, que já vieram do banco
      const monday = weekStart(time);
      const week = created.filter(
        notice => notice.createdAt >= startOfDay(monday),
      );
      const shown = new Set(flagged.map(notice => notice.id));
      const perDay = window.map(day => ({
        day,
        notices: 0,
        removedByFlags: 0,
      }));
      const byDay = new Map(perDay.map(entry => [entry.day, entry]));
      const places = new Map<
        string,
        Pick<Notice, 'campus' | 'place'> & { notices: number }
      >();
      for (const notice of created) {
        const entry = byDay.get(saoPaulo(notice.createdAt).day);
        if (entry) {
          entry.notices += 1;
          if (notice.removedBy === 'flags') entry.removedByFlags += 1;
        }
        const place = places.get(notice.placeKey);
        if (place) place.notices += 1;
        else
          places.set(notice.placeKey, {
            campus: notice.campus,
            place: notice.place,
            notices: 1,
          });
      }
      const valid = live
        .filter(notice => isActive(notice, time))
        .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());
      return {
        flagged,
        recent: recent
          .filter(notice => !shown.has(notice.id))
          .slice(0, RECENT_PAGE),
        active: valid.length,
        live: valid,
        week: { from: monday, ...weekSummary(week) },
        days: perDay,
        places: [...places.values()].sort((a, b) => b.notices - a.notices),
      };
    },

    async statsForReview() {
      const stored = (await stats?.listRecent(MODERATION_DAYS)) ?? [];
      const byDay = new Map(stored.map(({ day, counts }) => [day, counts]));
      return reviewDays(at()).map(day => ({
        day,
        counts: byDay.get(day) ?? {},
      }));
    },

    noticesBy: studentId =>
      notices.listByReporter(studentId, new Date(now() - STUDENT_HISTORY_MS)),

    pendingFlags: () =>
      notices.countPendingFlags(new Date(now() - FLAGGED_WINDOW_MS)),

    async removeByModerator(id) {
      const time = at();
      const notice = await notices.find(id);
      if (!notice) return 'gone';
      if (!notice.removedAt) await notices.remove(id, time, 'moderation');
      // o banido já saiu do ar, sem perder pontos por isso
      if (notice.removedBy !== 'ban') await penalize(notice);
      await notices.markReviewed(id, time);
      changed();
      return 'removed';
    },

    async restoreByModerator(id) {
      const time = at();
      const notice = await notices.find(id);
      if (!notice || notice.removedBy === 'ban') return 'gone';
      if (notice.removedAt) await notices.restore(id, time);
      // devolve os pontos que as denúncias (ou a moderação) tiraram
      if (await notices.setPenalized(id, false))
        await contributors.add(notice.reporter, { points: -POINTS.removed });
      await notices.markReviewed(id, time);
      changed();
      return 'restored';
    },
  };
}
