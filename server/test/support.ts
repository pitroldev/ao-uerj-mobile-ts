import { memoryCampusActivity } from './memoryCampusActivity.ts';
import { pino } from 'pino';

import { loadConfig, type Config } from '../src/config.ts';
import { memoryDepartures } from './departureSupport.ts';
import { memoryIdeas } from './ideasSupport.ts';
import { memoryRooms } from './roomsSupport.ts';
import type { Overrides } from '../src/composition.ts';
import type {
  IssuanceCounter,
  SingleUse,
} from '../src/modules/access/ports.ts';
import {
  isListed,
  removedStudent,
  type Call,
  type CallReport,
  type CallWatch,
  type HourStatKey,
  type StatKey,
} from '../src/modules/companion/domain.ts';
import type {
  CallReportRepository,
  CallRepository,
  CallWatchRepository,
  WatcherRepository,
} from '../src/modules/companion/ports.ts';
import type { CampusStatKey } from '../src/modules/campus-now/activity.ts';
import {
  answerId,
  type Answer,
  type Contributor,
  type DayCounts,
  type Notice,
} from '../src/modules/campus-now/domain.ts';
import type {
  AnswerRepository,
  CampusPushDeviceRepository,
  ContributorRepository,
  DayRepository,
  NoticeRepository,
} from '../src/modules/campus-now/ports.ts';
import type { CampusPushDevice } from '../src/modules/campus-now/push.ts';
import type { Message, MessageThread } from '../src/modules/mural/domain.ts';
import type { MessageRepository } from '../src/modules/mural/ports.ts';
import type { OtaEntry } from '../src/modules/ota/domain.ts';
import type { OtaEntryRepository } from '../src/modules/ota/ports.ts';
import type {
  PortalPushDeviceRepository,
  ReturnAlertRepository,
} from '../src/modules/portal/ports.ts';
import type {
  PortalPushDevice,
  ReturnAlert,
} from '../src/modules/portal/push.ts';
import type {
  ErrorReport,
  ReviewFilter,
} from '../src/modules/reports/domain.ts';
import type {
  AttachmentStore,
  ErrorReportRepository,
} from '../src/modules/reports/ports.ts';
import type {
  SeatAlert,
  SeatReading,
} from '../src/modules/seat-alerts/domain.ts';
import type {
  SeatAlertRepository,
  SeatReadingRepository,
} from '../src/modules/seat-alerts/ports.ts';
import type {
  StoredSession,
  StoredStudent,
} from '../src/modules/students/domain.ts';
import type {
  StudentRepository,
  StudentSessionRepository,
} from '../src/modules/students/ports.ts';
import type { Suggestion } from '../src/modules/suggestions/domain.ts';
import type { SuggestionRepository } from '../src/modules/suggestions/ports.ts';
import type { Teacher } from '../src/modules/teachers/domain.ts';
import type { TeacherRepository } from '../src/modules/teachers/ports.ts';
import type {
  DailyStats,
  DailyStatsRepository,
} from '../src/shared/dailyStats.ts';

export const silentLogger = pino({ level: 'silent' });

/** A configuração dos testes: o ambiente mínimo mais o que o teste pedir. */
export function testConfig(env: Record<string, string> = {}): Config {
  return loadConfig({ NODE_ENV: 'test', ...env });
}

/**
 * O HTML da administração com os espaços como o navegador os junta: o
 * Prettier quebra as linhas dentro dos templates (`</span\n>`, um atributo
 * por linha), e os testes comparam o que aparece, não onde a linha quebrou.
 */
export const tidy = (page: string) =>
  page
    .replace(/\s+/g, ' ')
    .replace(/<\/([a-z0-9]+) >/gi, '</$1>')
    .replace(/<([a-z0-9]+) >/gi, '<$1>')
    .replace(/" >/g, '">');

/** Um relógio que só anda quando o teste manda. */
export function manualClock(start = Date.UTC(2026, 9, 22, 12)) {
  let time = start;
  return {
    now: () => time,
    advance(ms: number) {
      time += ms;
    },
  };
}

/** Um banco em memória para os casos de uso e o HTTP. */
export function memoryRepositories(clock = manualClock()) {
  let sequence = 0;
  const id = () => `id-${++sequence}`;
  const stamp = () => {
    clock.advance(1000);
    return new Date(clock.now());
  };
  const messages: Message[] = [];
  const teachers: Teacher[] = [];
  const reports: ErrorReport[] = [];
  const suggestions: Suggestion[] = [];
  const appIdeas = memoryIdeas();

  const inThread = (thread: MessageThread) => (message: Message) =>
    message.thread.subjectId === thread.subjectId &&
    message.thread.period === thread.period &&
    message.thread.classNumber === thread.classNumber;
  const messageRepository: MessageRepository = {
    async listThread(thread, limit) {
      return messages.filter(inThread(thread)).slice(-limit);
    },
    async countSince(thread, since, { except, limit }) {
      return messages
        .filter(inThread(thread))
        .filter(
          message =>
            message.createdAt > since &&
            (except === null || message.studentId !== except),
        )
        .slice(0, limit).length;
    },
    async create(message) {
      const at = stamp();
      const created = { ...message, id: id(), createdAt: at, updatedAt: at };
      messages.push(created);
      return created;
    },
  };

  const teacherRepository: TeacherRepository = {
    async listNames() {
      return teachers.map(teacher => teacher.name);
    },
    async searchByName(fragment, limit) {
      const lower = fragment.toLowerCase();
      return teachers
        .filter(teacher => teacher.name.toLowerCase().includes(lower))
        .slice(0, limit);
    },
  };

  const inReview = ({ status, page }: ReviewFilter) =>
    [...reports]
      .reverse()
      .filter(
        report =>
          (status === 'all' ||
            (status === 'open') === (report.resolvedAt === null)) &&
          (page === undefined || report.page === page),
      );
  const reportRepository: ErrorReportRepository = {
    async create(report) {
      const at = stamp();
      const created = {
        ...report,
        id: id(),
        resolvedAt: null,
        createdAt: at,
        updatedAt: at,
      };
      reports.push(created);
      return created;
    },
    async listRecent(limit) {
      return [...reports].reverse().slice(0, limit);
    },
    async findById(reportId) {
      return reports.find(report => report.id === reportId) ?? null;
    },
    async listForReview(filter, limit) {
      const found = inReview(filter);
      return { reports: found.slice(0, limit), total: found.length };
    },
    async summarize() {
      const pages = new Map<string, { open: number; resolved: number }>();
      for (const report of reports) {
        const entry = pages.get(report.page) ?? { open: 0, resolved: 0 };
        if (report.resolvedAt) entry.resolved += 1;
        else entry.open += 1;
        pages.set(report.page, entry);
      }
      const list = [...pages].map(([page, counts]) => ({ page, ...counts }));
      return {
        open: list.reduce((sum, item) => sum + item.open, 0),
        resolved: list.reduce((sum, item) => sum + item.resolved, 0),
        pages: list.sort((a, b) => b.open - a.open || b.resolved - a.resolved),
      };
    },
    async setResolvedAt(reportId, at) {
      const report = reports.find(item => item.id === reportId);
      if (!report) return null;
      report.resolvedAt = at;
      report.updatedAt = stamp();
      return report;
    },
    async listByStudent(studentId, limit) {
      return [...reports]
        .reverse()
        .filter(report => report.studentId === studentId)
        .slice(0, limit);
    },
    async listCreatedSince(since, limit) {
      return [...reports]
        .reverse()
        .filter(report => report.createdAt >= since)
        .slice(0, limit);
    },
  };

  const suggestionRepository: SuggestionRepository = {
    async create(suggestion) {
      const at = stamp();
      const created = {
        ...suggestion,
        id: id(),
        archivedAt: null,
        createdAt: at,
        updatedAt: at,
      };
      suggestions.push(created);
      return created;
    },
    async listRecent(limit) {
      return [...suggestions].reverse().slice(0, limit);
    },
    async setArchivedAt(suggestionId, at) {
      const suggestion = suggestions.find(item => item.id === suggestionId);
      if (!suggestion) return null;
      suggestion.archivedAt = at;
      suggestion.updatedAt = stamp();
      return suggestion;
    },
  };

  // os tokens de aluno gastos e os desafios usados: o hash e até quando
  const spent = new Map<string, Date>();
  const usedChallenges = new Map<string, Date>();
  // os lotes por instalação e dia
  const counters = new Map<string, { count: number; until: Date }>();

  const companion = memoryCompanion();
  const people = memoryStudents();
  const campus = memoryCampusNow();
  const campusStats = memoryDailyStats<CampusStatKey>();
  const portal = memoryPortalAlerts();
  const seats = memorySeatAlerts();
  const rooms = memoryRooms();
  const ota = memoryOtaEntries();

  return {
    data: {
      students: people.students,
      studentSessions: people.sessions,
      messages,
      teachers,
      reports,
      suggestions,
      spent,
      usedChallenges,
      counters,
      calls: companion.calls,
      callReports: companion.reports,
      companionStats: companion.stats,
      watched: companion.watched,
      callWatches: companion.callWatches,
      campusNotices: campus.notices,
      campusAnswers: campus.answers,
      campusPeople: campus.people,
      campusStats: campusStats.days,
      campusPushDevices: campus.pushDevices,
      portalReturnAlerts: portal.returnAlerts,
      portalPushDevices: portal.pushDevices,
      seatAlerts: seats.alerts,
      seatReadings: seats.readings,
      roomAnswers: rooms.answers,
      otaEntries: ota.entries,
      ideas: appIdeas.ideas,
      ideaVotes: appIdeas.votes,
      trackedIssues: appIdeas.tracked,
    },
    repositories: {
      messages: messageRepository,
      teachers: teacherRepository,
      reports: reportRepository,
      suggestions: suggestionRepository,
      spentTokens: memorySingleUse(spent),
      usedChallenges: memorySingleUse(usedChallenges),
      issuanceCounters: memoryCounter(counters),
      companionDepartures: memoryDepartures(),
      companionCalls: companion.callRepository,
      companionReports: companion.reportRepository,
      companionStats: companion.statsRepository,
      companionWatchers: companion.watcherRepository,
      companionCallWatches: companion.callWatchRepository,
      campusActivity: memoryCampusActivity(),
      campusStats: campusStats.repository,
      campusNotices: campus.noticeRepository,
      campusAnswers: campus.answerRepository,
      campusPeople: campus.contributorRepository,
      campusDays: campus.dayRepository,
      campusPushDevices: campus.pushDeviceRepository,
      portalReturnAlerts: portal.returnAlertRepository,
      portalPushDevices: portal.pushDeviceRepository,
      seatAlerts: seats.alertRepository,
      seatReadings: seats.readingRepository,
      roomAnswers: rooms.repository,
      students: people.studentRepository,
      studentSessions: people.sessionRepository,
      otaEntries: ota.repository,
      ...appIdeas.repositories,
    },
  };
}

/** As contagens do dia, como no MongoDB: cada gravação soma ao dia. */
export function memoryDailyStats<Key extends string>() {
  const days = new Map<string, Record<string, number>>();
  const repository: DailyStatsRepository<Key> = {
    async add(day, counts) {
      const current = days.get(day) ?? {};
      for (const [key, value] of Object.entries<number | undefined>(counts))
        current[key] = (current[key] ?? 0) + (value ?? 0);
      days.set(day, current);
    },
    async listRecent(limit) {
      return [...days.entries()]
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, limit)
        .map(([day, counts]) => ({
          day,
          counts: { ...counts } as DailyStats<Key>['counts'],
        }));
    },
  };
  return { days, repository };
}

/** As publicações das atualizações pelo ar, como no MongoDB (os índices únicos inclusive). */
export function memoryOtaEntries() {
  const entries: OtaEntry[] = [];
  let sequence = 0;
  const of = (platform: string, runtimeVersion: string) =>
    entries.filter(
      entry =>
        entry.platform === platform && entry.runtimeVersion === runtimeVersion,
    );
  const newestFirst = (list: OtaEntry[]) =>
    [...list].sort(
      (a, b) =>
        b.publishedAt.getTime() - a.publishedAt.getTime() ||
        Number(b.id) - Number(a.id),
    );
  const copy = (entry: OtaEntry | undefined) =>
    entry ? structuredClone(entry) : null;

  const repository: OtaEntryRepository = {
    async latest(platform, runtimeVersion) {
      return copy(newestFirst(of(platform, runtimeVersion))[0]);
    },
    async findByUpdateId(platform, runtimeVersion, updateId) {
      return copy(
        of(platform, runtimeVersion).find(entry => entry.updateId === updateId),
      );
    },
    async findByBodyHash(platform, runtimeVersion, bodyHash) {
      return copy(
        of(platform, runtimeVersion).find(entry => entry.bodyHash === bodyHash),
      );
    },
    async isLaunchAssetOfOtherPlatform(hash, platform) {
      return entries.some(
        entry => entry.launchAsset === hash && entry.platform !== platform,
      );
    },
    async create(entry) {
      const same = of(entry.platform, entry.runtimeVersion).some(
        stored =>
          stored.bodyHash === entry.bodyHash ||
          (entry.updateId !== null && stored.updateId === entry.updateId),
      );
      if (same) return null;
      const created = { ...structuredClone(entry), id: String(++sequence) };
      entries.push(created);
      return copy(created);
    },
    async keptAssets(perRuntime) {
      const groups = new Map<string, OtaEntry[]>();
      for (const entry of entries.filter(item => item.kind === 'manifest')) {
        const key = `${entry.platform}\n${entry.runtimeVersion}`;
        groups.set(key, [...(groups.get(key) ?? []), entry]);
      }
      return new Set(
        [...groups.values()].flatMap(group =>
          newestFirst(group)
            .slice(0, perRuntime)
            .flatMap(entry => entry.assets),
        ),
      );
    },
  };
  return { entries, repository };
}

/** As chamadas e as denúncias da Companhia agora, como no MongoDB. */
export function memoryCompanion() {
  const calls = new Map<string, Call>();
  const reports: CallReport[] = [];
  const alive = (call: Call | undefined, now: Date): call is Call =>
    Boolean(call && now < call.expiresAt && !call.hiddenAt);
  // cópias, para o caso de uso não mexer no que está guardado
  const copy = (call: Call): Call => structuredClone(call);

  const callRepository: CallRepository = {
    async create(call) {
      calls.set(call.id, copy(call));
    },
    async listListed(now) {
      return [...calls.values()]
        .filter(call => alive(call, now) && isListed(call, now))
        .map(copy);
    },
    async countAlive(now) {
      return [...calls.values()].filter(call => alive(call, now)).length;
    },
    async listAliveWith(student, now) {
      return [...calls.values()]
        .filter(
          call =>
            alive(call, now) &&
            call.members.some(member => member.student === student),
        )
        .map(copy);
    },
    async find(callId, now) {
      const call = calls.get(callId);
      return alive(call, now) ? copy(call) : null;
    },
    async addMember(callId, member, now) {
      const call = calls.get(callId);
      if (!alive(call, now) || !isListed(call, now)) return null;
      if (call.members.length >= call.capacity) return null;
      const { student } = member;
      if (
        student &&
        (call.members.some(item => item.student === student) ||
          call.removed.includes(removedStudent(student)))
      )
        return null;
      call.members.push(structuredClone(member));
      return copy(call);
    },
    async removeMember(callId, member) {
      const call = calls.get(callId);
      if (call)
        call.members = call.members.filter(
          item => item.host || item.id !== member,
        );
    },
    async end(callId, now) {
      const call = calls.get(callId);
      if (call && !call.endedAt) call.endedAt = now;
    },
    async addFeed(callId, entry, keep, now) {
      const call = calls.get(callId);
      if (!alive(call, now) || call.endedAt) return null;
      if (!call.members.some(member => member.id === entry.member)) return null;
      call.feed = [...call.feed, structuredClone(entry)].slice(-keep);
      return copy(call);
    },
    async addReporter(callId, reporter, now) {
      const call = calls.get(callId);
      if (!alive(call, now) || call.reporters.includes(reporter)) return null;
      call.reporters.push(reporter);
      return copy(call);
    },
    async hide(callId, now) {
      const call = calls.get(callId);
      if (call && !call.hiddenAt) call.hiddenAt = now;
    },
    async expel(callId, member) {
      const call = calls.get(callId);
      if (!call) return;
      call.members = call.members.filter(
        item => item.host || item.id !== member,
      );
      if (!call.removed.includes(member)) call.removed.push(member);
    },
    async mark(callId, field, now) {
      const call = calls.get(callId);
      if (!call || call[field]) return false;
      call[field] = now;
      return true;
    },
  };

  let sequence = 0;
  const reportRepository: CallReportRepository = {
    async create(report, id) {
      if (id && reports.some(item => item.id === id)) return;
      reports.push({
        ...structuredClone(report),
        id: id ?? `report-${++sequence}`,
      });
    },
    async listRecent(limit) {
      return [...reports].reverse().slice(0, limit);
    },
    async markHidden(callId, by) {
      for (const report of reports)
        if (report.callId === callId) {
          report.hidden = true;
          report.hiddenBy = by;
        }
    },
    async markReviewed(callId, at) {
      for (const report of reports)
        if (report.callId === callId) report.reviewedAt = at;
    },
  };

  // os números do dia e quem olhou a lista, como no MongoDB
  const { days: stats, repository: statsRepository } = memoryDailyStats<
    StatKey | HourStatKey
  >();
  const watched = new Map<string, Date>();
  const watcherRepository: WatcherRepository = {
    async see(viewer, now, until) {
      const before = watched.get(viewer);
      watched.set(viewer, until);
      return !before || before <= now;
    },
    async count(now) {
      return [...watched.values()].filter(until => until > now).length;
    },
  };

  // os pedidos de "Me avise se abrirem", um por aluno, como no MongoDB: o
  // `claim` leva o pedido uma vez só
  const callWatches = new Map<string, CallWatch>();
  const callWatchRepository: CallWatchRepository = {
    async put(watch) {
      callWatches.set(watch.student, structuredClone(watch));
    },
    async find(student, now) {
      const watch = callWatches.get(student);
      return watch && watch.until > now ? structuredClone(watch) : null;
    },
    async listActive(now) {
      return [...callWatches.values()]
        .filter(watch => watch.until > now)
        .map(watch => structuredClone(watch));
    },
    async claim(watch) {
      const stored = callWatches.get(watch.student);
      if (stored?.createdAt.getTime() !== watch.createdAt.getTime())
        return false;
      callWatches.delete(watch.student);
      return true;
    },
    async restore(watch) {
      if (!callWatches.has(watch.student))
        callWatches.set(watch.student, structuredClone(watch));
    },
    async remove(student) {
      callWatches.delete(student);
    },
  };

  return {
    calls,
    reports,
    stats,
    watched,
    callWatches,
    callRepository,
    reportRepository,
    statsRepository,
    watcherRepository,
    callWatchRepository,
  };
}

/**
 * Os avisos de Agora no campus, as respostas, os pontos e os dias, como no
 * MongoDB: cada marca de uma resposta liga uma vez só.
 */
export function memoryCampusNow() {
  const notices = new Map<string, Notice>();
  const answers = new Map<string, Answer>();
  const people = new Map<string, Contributor>();
  const days = new Map<string, DayCounts & { day: string }>();
  const copy = <T>(value: T): T => structuredClone(value);
  const live = (notice: Notice, now: Date) =>
    !notice.endedAt && !notice.removedAt && notice.expiresAt > now;
  const newest = (a: Notice, b: Notice) =>
    b.createdAt.getTime() - a.createdAt.getTime();
  const all = () => [...notices.values()];
  const update = (id: string, change: (notice: Notice) => void) => {
    const notice = notices.get(id);
    if (!notice) return null;
    change(notice);
    return copy(notice);
  };

  const noticeRepository: NoticeRepository = {
    async create(notice) {
      notices.set(notice.id, copy(notice));
    },
    async find(id) {
      const notice = notices.get(id);
      return notice ? copy(notice) : null;
    },
    async findMany(ids) {
      return all()
        .filter(notice => ids.includes(notice.id))
        .map(copy);
    },
    async listActive(now) {
      return all()
        .filter(notice => live(notice, now))
        .sort(newest)
        .map(copy);
    },
    async countActive(now) {
      return all().filter(notice => live(notice, now)).length;
    },
    async listActiveAt(kind, placeKey, now) {
      return all()
        .filter(
          notice =>
            live(notice, now) &&
            notice.kind === kind &&
            notice.placeKey === placeKey,
        )
        .map(copy);
    },
    async listByReporter(student, since) {
      return all()
        .filter(
          notice => notice.reporter === student && notice.createdAt >= since,
        )
        .sort(newest)
        .map(copy);
    },
    async listCreated(from, to) {
      return all()
        .filter(notice => notice.createdAt >= from && notice.createdAt < to)
        .map(copy);
    },
    async addConfirmation(id, expiresAt, now) {
      return update(id, notice => {
        notice.confirmations += 1;
        notice.lastConfirmedAt = now;
        if (expiresAt > notice.expiresAt) notice.expiresAt = expiresAt;
      });
    },
    async markFirstConfirmed(id, now) {
      const notice = notices.get(id);
      if (!notice || notice.firstConfirmedAt) return false;
      notice.firstConfirmedAt = now;
      return true;
    },
    async addEnd(id) {
      return update(id, notice => {
        notice.ends += 1;
      });
    },
    async addThanks(id) {
      return update(id, notice => {
        notice.thanks += 1;
      });
    },
    async addFlag(id) {
      return update(id, notice => {
        notice.flags += 1;
      });
    },
    async addViews(ids) {
      for (const id of ids)
        update(id, notice => {
          notice.views += 1;
        });
    },
    async end(id, now, by) {
      const notice = notices.get(id);
      if (!notice || notice.endedAt || notice.removedAt) return false;
      notice.endedAt = now;
      notice.endedBy = by;
      return true;
    },
    async remove(id, now, by) {
      const notice = notices.get(id);
      if (!notice || notice.removedAt) return false;
      notice.removedAt = now;
      notice.removedBy = by;
      return true;
    },
    async restore(id) {
      const notice = notices.get(id);
      if (!notice?.removedAt || notice.removedBy === 'ban') return false;
      notice.removedAt = null;
      notice.removedBy = null;
      return true;
    },
    async setPenalized(id, penalized) {
      const notice = notices.get(id);
      if (!notice || notice.penalized === penalized) return false;
      notice.penalized = penalized;
      return true;
    },
    async markReviewed(id, now) {
      update(id, notice => {
        notice.reviewedAt = now;
      });
    },
    async listActiveBy(student, now) {
      return all()
        .filter(notice => notice.reporter === student && live(notice, now))
        .map(copy);
    },
    async listFlagged(since, limit) {
      return all()
        .filter(notice => notice.flags > 0 && notice.createdAt >= since)
        .sort(newest)
        .slice(0, limit)
        .map(copy);
    },
    async countPendingFlags(since) {
      return all().filter(
        notice =>
          notice.flags > 0 && notice.createdAt >= since && !notice.reviewedAt,
      ).length;
    },
    async listRecent(limit) {
      return all().sort(newest).slice(0, limit).map(copy);
    },
    async listThanksPending(since, now) {
      return all()
        .filter(
          notice =>
            !notice.removedAt &&
            notice.thanks > 0 &&
            !notice.thanksToldAt &&
            (notice.endedAt
              ? notice.endedAt >= since && notice.endedAt <= now
              : notice.expiresAt > since && notice.expiresAt <= now),
        )
        .map(copy);
    },
    async markThanksTold(id, now) {
      const notice = notices.get(id);
      if (!notice || notice.thanksToldAt) return false;
      notice.thanksToldAt = now;
      return true;
    },
  };

  // o iPhone de cada aluno, como no MongoDB: um por aluno, um dono por token
  const pushDevices = new Map<string, CampusPushDevice>();
  const pushDeviceRepository: CampusPushDeviceRepository = {
    async find(student, now) {
      const found = pushDevices.get(student);
      return found && found.expiresAt > now ? copy(found) : null;
    },
    async put(entry) {
      for (const [student, other] of pushDevices)
        if (
          student !== entry.student &&
          other.device.token === entry.device.token
        )
          pushDevices.delete(student);
      const current = pushDevices.get(entry.student);
      pushDevices.set(entry.student, {
        ...copy(entry),
        wokenAt: current?.wokenAt ?? null,
      });
    },
    async remove(student) {
      pushDevices.delete(student);
    },
    async forget(student, token) {
      if (pushDevices.get(student)?.device.token === token)
        pushDevices.delete(student);
    },
    async listWakeable(now, since) {
      return [...pushDevices.values()]
        .filter(
          entry =>
            entry.expiresAt > now &&
            (entry.wokenAt === null || entry.wokenAt < since),
        )
        .map(copy);
    },
    async claimWake(student, now, since) {
      const entry = pushDevices.get(student);
      if (
        !entry ||
        entry.expiresAt <= now ||
        (entry.wokenAt !== null && entry.wokenAt >= since)
      )
        return false;
      entry.wokenAt = now;
      return true;
    },
  };

  const answerOf = (notice: string, student: string): Answer =>
    answers.get(answerId(notice, student)) ?? {
      notice,
      student,
      answer: null,
      thanked: false,
      flagged: false,
      seen: false,
    };
  const answerRepository: AnswerRepository = {
    async answer(notice, student, value) {
      const current = answerOf(notice, student);
      const allowed =
        value === 'confirm'
          ? current.answer === null
          : current.answer !== 'end';
      if (!allowed) return null;
      answers.set(answerId(notice, student), { ...current, answer: value });
      return { previous: current.answer };
    },
    async mark(notice, student, field) {
      const current = answerOf(notice, student);
      if (current[field]) return false;
      answers.set(answerId(notice, student), { ...current, [field]: true });
      return true;
    },
    async see(list, student) {
      const fresh: string[] = [];
      for (const { id } of list) {
        const current = answerOf(id, student);
        if (current.seen) continue;
        answers.set(answerId(id, student), { ...current, seen: true });
        fresh.push(id);
      }
      return fresh;
    },
    async forStudent(student, ids) {
      return ids.flatMap(id => {
        const found = answers.get(answerId(id, student));
        return found ? [copy(found)] : [];
      });
    },
  };

  const contributorRepository: ContributorRepository = {
    async find(student) {
      const found = people.get(student);
      return found ? copy(found) : null;
    },
    async add(student, change) {
      const current = people.get(student) ?? {
        student,
        points: 0,
        notices: 0,
        answers: 0,
        confirmedNotices: 0,
        thanksReceived: 0,
        viewsReceived: 0,
      };
      for (const [key, value] of Object.entries(change))
        current[key as keyof typeof change] += value ?? 0;
      current.points = Math.max(0, current.points);
      people.set(student, current);
      return copy(current);
    },
  };

  const dayRepository: DayRepository = {
    async add(student, day, field, amount) {
      const key = `${student}:${day}`;
      const current = days.get(key) ?? {
        day,
        notices: 0,
        answers: 0,
        thanks: 0,
      };
      current[field] += amount;
      days.set(key, current);
      return {
        notices: current.notices,
        answers: current.answers,
        thanks: current.thanks,
      };
    },
    async countDay(day) {
      return [...days.values()].filter(item => item.day === day).length;
    },
  };

  return {
    notices,
    answers,
    people,
    days,
    pushDevices,
    noticeRepository,
    answerRepository,
    contributorRepository,
    dayRepository,
    pushDeviceRepository,
  };
}

/** Os alunos e as sessões, como no MongoDB (o `lookup` é único). */
/**
 * Os avisos do portal no iPhone, como no MongoDB: um pedido e um aparelho por
 * aluno, um dono por token.
 */
export function memoryPortalAlerts() {
  const copy = <T>(value: T): T => structuredClone(value);
  const returnAlerts = new Map<string, ReturnAlert>();
  const returnAlertRepository: ReturnAlertRepository = {
    async find(student, now) {
      const found = returnAlerts.get(student);
      return found && found.expiresAt > now ? copy(found) : null;
    },
    async put(alert) {
      for (const [student, other] of returnAlerts)
        if (
          student !== alert.student &&
          other.device.token === alert.device.token
        )
          returnAlerts.delete(student);
      returnAlerts.set(alert.student, copy(alert));
    },
    async remove(student) {
      returnAlerts.delete(student);
    },
    async listRequestedBefore(now, before) {
      return [...returnAlerts.values()]
        .filter(alert => alert.expiresAt > now && alert.requestedAt < before)
        .map(copy);
    },
    async claim(alert) {
      const current = returnAlerts.get(alert.student);
      if (current?.requestedAt.getTime() !== alert.requestedAt.getTime())
        return false;
      returnAlerts.delete(alert.student);
      return true;
    },
    async restore(alert) {
      if (!returnAlerts.has(alert.student))
        returnAlerts.set(alert.student, copy(alert));
    },
  };

  const pushDevices = new Map<string, PortalPushDevice>();
  const pushDeviceRepository: PortalPushDeviceRepository = {
    async find(student, now) {
      const found = pushDevices.get(student);
      return found && found.expiresAt > now ? copy(found) : null;
    },
    async put(entry) {
      for (const [student, other] of pushDevices)
        if (
          student !== entry.student &&
          other.device.token === entry.device.token
        )
          pushDevices.delete(student);
      const current = pushDevices.get(entry.student);
      pushDevices.set(entry.student, {
        ...copy(entry),
        wokenAt: current?.wokenAt ?? null,
      });
    },
    async remove(student) {
      pushDevices.delete(student);
    },
    async forget(student, token) {
      if (pushDevices.get(student)?.device.token === token)
        pushDevices.delete(student);
    },
    async listWakeable(now, since) {
      return [...pushDevices.values()]
        .filter(
          entry =>
            entry.expiresAt > now &&
            (entry.wokenAt === null || entry.wokenAt < since),
        )
        .map(copy);
    },
    async claimWake(student, now, since) {
      const entry = pushDevices.get(student);
      if (
        !entry ||
        entry.expiresAt <= now ||
        (entry.wokenAt !== null && entry.wokenAt >= since)
      )
        return false;
      entry.wokenAt = now;
      return true;
    },
  };

  return {
    returnAlerts,
    pushDevices,
    returnAlertRepository,
    pushDeviceRepository,
  };
}

/**
 * O aviso de vaga, como no MongoDB: um aviso por aluno e turma, um dono por
 * token e a leitura de cada disciplina, sem dizer quem leu.
 */
export function memorySeatAlerts() {
  const copy = <T>(value: T): T => structuredClone(value);
  const alerts = new Map<string, SeatAlert>();
  const idOf = ({
    student,
    subject,
    classNumber,
  }: Pick<SeatAlert, 'student' | 'subject' | 'classNumber'>) =>
    `${student}:${subject}:${classNumber}`;
  const valid = (now: Date) =>
    [...alerts.values()].filter(alert => alert.expiresAt > now);
  const releaseToken = (student: string, token: string) => {
    for (const alert of alerts.values())
      if (alert.student !== student && alert.device?.token === token)
        alert.device = null;
  };
  const alertRepository: SeatAlertRepository = {
    async listOf(student, now) {
      return valid(now)
        .filter(alert => alert.student === student)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(copy);
    },
    async listSubjects(now) {
      return [...new Set(valid(now).map(alert => alert.subject))].sort();
    },
    async listReachable(now) {
      return valid(now)
        .filter(alert => alert.device)
        .map(copy);
    },
    async put(alert) {
      if (alert.device) releaseToken(alert.student, alert.device.token);
      const current = alerts.get(idOf(alert));
      alerts.set(idOf(alert), {
        ...copy(alert),
        toldAt: current?.toldAt ?? null,
        wokenAt: current?.wokenAt ?? null,
      });
    },
    async remove(alert) {
      alerts.delete(idOf(alert));
    },
    async removeAll(student) {
      for (const [id, alert] of alerts)
        if (alert.student === student) alerts.delete(id);
    },
    async setDevice(student, device) {
      releaseToken(student, device.token);
      for (const alert of alerts.values())
        if (alert.student === student) alert.device = copy(device);
    },
    async forgetDevice(student, token) {
      for (const alert of alerts.values())
        if (alert.student === student && alert.device?.token === token)
          alert.device = null;
    },
    async claimTell(alert, now) {
      const current = alerts.get(idOf(alert));
      if (!current || current.toldAt?.getTime() !== alert.toldAt?.getTime())
        return false;
      current.toldAt = now;
      return true;
    },
    async restoreTell(alert, now) {
      const current = alerts.get(idOf(alert));
      if (current?.toldAt?.getTime() === now.getTime())
        current.toldAt = alert.toldAt;
    },
    async markSeen(student, subject, classNumbers, now) {
      for (const alert of alerts.values())
        if (
          alert.student === student &&
          alert.subject === subject &&
          classNumbers.includes(alert.classNumber)
        )
          alert.toldAt = now;
    },
    async claimWake(student, now, since) {
      let claimed = false;
      for (const alert of alerts.values())
        if (
          alert.student === student &&
          (alert.wokenAt === null || alert.wokenAt <= since)
        ) {
          alert.wokenAt = now;
          claimed = true;
        }
      return claimed;
    },
  };

  const readings = new Map<string, SeatReading>();
  const turns = new Map<string, Date>();
  const readingRepository: SeatReadingRepository = {
    async list(subjects) {
      return new Map(
        [...readings]
          .filter(([subject]) => subjects.includes(subject))
          .map(([subject, reading]) => [subject, copy(reading)]),
      );
    },
    async save(reading) {
      readings.set(reading.subject, copy(reading));
      turns.delete(reading.subject);
    },
    async claimTurn(subject, { now, readBefore, until }) {
      const reading = readings.get(subject);
      const turn = turns.get(subject);
      if ((reading && reading.readAt > readBefore) || (turn && turn > now))
        return false;
      turns.set(subject, until);
      return true;
    },
  };

  return { alerts, readings, alertRepository, readingRepository };
}

export function memoryStudents() {
  const students = new Map<string, StoredStudent>();
  const sessions = new Map<string, StoredSession>();
  const copy = <T>(value: T): T => structuredClone(value);

  const studentRepository: StudentRepository = {
    async findByLookup(lookup) {
      const found = [...students.values()].find(item => item.lookup === lookup);
      return found ? copy(found) : null;
    },
    async create(student) {
      const existing = [...students.values()].find(
        item => item.lookup === student.lookup,
      );
      if (existing) return copy(existing);
      students.set(student.id, copy(student));
      return copy(student);
    },
    async seen(id, { name, device, now, keepDevices }) {
      const student = students.get(id);
      if (!student) return null;
      student.name = name;
      student.lastSeenAt = now;
      const known = student.devices.find(item => item.id === device);
      if (known) known.lastSeenAt = now;
      else
        student.devices = [
          ...student.devices,
          { id: device, firstSeenAt: now, lastSeenAt: now },
        ]
          .sort((a, b) => a.lastSeenAt.getTime() - b.lastSeenAt.getTime())
          .slice(-keepDevices);
      return copy(student);
    },
    async findById(id) {
      const found = students.get(id);
      return found ? copy(found) : null;
    },
    async findMany(ids) {
      return ids.flatMap(id => {
        const found = students.get(id);
        return found ? [copy(found)] : [];
      });
    },
    async setBan(id, ban) {
      const student = students.get(id);
      if (!student) return null;
      student.ban = ban ? copy(ban) : null;
      return copy(student);
    },
    async listRecent(limit) {
      return [...students.values()]
        .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime())
        .slice(0, limit)
        .map(copy);
    },
    async listBanned(now, limit) {
      return [...students.values()]
        .filter(item => item.ban && (!item.ban.until || item.ban.until > now))
        .sort((a, b) => (b.ban?.at.getTime() ?? 0) - (a.ban?.at.getTime() ?? 0))
        .slice(0, limit)
        .map(copy);
    },
  };

  const sessionRepository: StudentSessionRepository = {
    async create(session) {
      sessions.set(session.id, copy(session));
    },
    async find(id, now) {
      const found = sessions.get(id);
      return found && found.expiresAt > now ? copy(found) : null;
    },
    async touch(id, now, expiresAt) {
      const found = sessions.get(id);
      if (found) {
        found.lastUsedAt = now;
        found.expiresAt = expiresAt;
      }
    },
    async remove(id) {
      sessions.delete(id);
    },
  };

  return { students, sessions, studentRepository, sessionRepository };
}

/** O que só vale uma vez, como no MongoDB. */
export function memorySingleUse(store = new Map<string, Date>()): SingleUse {
  return {
    async spend(id, until) {
      if (store.has(id)) return false;
      store.set(id, until);
      return true;
    },
  };
}

/** Os lotes por instalação e dia, como no MongoDB. */
export function memoryCounter(
  store = new Map<string, { count: number; until: Date }>(),
): IssuanceCounter {
  return {
    async count(id, limit, until) {
      const current = store.get(id);
      if (current && current.count >= limit) return false;
      store.set(id, {
        count: (current?.count ?? 0) + 1,
        until: current?.until ?? until,
      });
      return true;
    },
  };
}

/** Anexos em memória, por página. */
export function memoryAttachments() {
  const files = new Map<string, string>();
  let sequence = 0;
  const store: AttachmentStore = {
    async save(page, documents) {
      return documents.map(document => {
        const fileId = `file-${++sequence}`;
        files.set(`${page}/${fileId}`, document);
        return fileId;
      });
    },
    async discard(page, ids) {
      ids.forEach(fileId => files.delete(`${page}/${fileId}`));
    },
    async read(page, fileId, { maxBytes } = {}) {
      const text = files.get(`${page}/${fileId}`);
      if (text === undefined) return null;
      const bytes = Buffer.byteLength(text);
      return {
        bytes,
        text: maxBytes === undefined ? text : text.slice(0, maxBytes),
      };
    },
  };
  return { files, store };
}

/** Um banco que o teste liga e desliga. */
export function switchableDatabase(ready = true) {
  const state = { ready };
  return {
    state,
    database: {
      isReady: () => state.ready,
      status: () => (state.ready ? 'connected' : 'disconnected'),
      connect: async () => state.ready,
      disconnect: async () => undefined,
    } satisfies Overrides['database'],
  };
}
