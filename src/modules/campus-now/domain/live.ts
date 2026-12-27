import {
  isLive,
  STATUSES_BY_KIND,
  type CampusInterest,
  type CampusNotice,
  type NoticeCampus,
  type NoticeKind,
  type NoticeStatus,
} from './campusNow';

const MINUTE = 60_000;

/** Horários de destaque do cartão, não uma previsão de que o RU abriu. */
export function mealWindow(now: Date) {
  const minutes = now.getHours() * 60 + now.getMinutes();
  return (
    (minutes >= 645 && minutes < 870) || (minutes >= 1005 && minutes < 1200)
  );
}

/**
 * As situações que o servidor aceita: o do Maracanã sem `live` é antigo e
 * recusa "Sem fila"; o de São Gonçalo já nasceu com ela.
 */
export function statusesFor(
  kind: NoticeKind,
  { campus, live }: { campus: NoticeCampus; live: boolean },
): readonly NoticeStatus[] {
  return live || campus !== 'maracana'
    ? STATUSES_BY_KIND[kind]
    : STATUSES_BY_KIND[kind].filter(status => status !== 'no_queue');
}

export function pendingInterest(item: CampusInterest, now: number) {
  return item.answeredAt === null && item.expiresAt > now;
}

export function canFollow(notice: CampusNotice, now: number) {
  if (!notice.confirmed || !isLive(notice, now)) return false;
  return (
    (notice.kind === 'ru' &&
      (notice.status === 'long_queue' || notice.status === 'short_queue')) ||
    notice.status === 'gate_closed' ||
    notice.status === 'no_power' ||
    notice.status === 'stopped'
  );
}

/** Um relato divergente fica em análise. A última situação confirmada continua visível. */
export function situation(
  notices: readonly CampusNotice[],
  kind: 'ru' | 'elevators',
  now: number,
) {
  const active = notices.filter(n => n.kind === kind && isLive(n, now));
  const confirmed = active
    .filter(n => n.confirmed)
    .sort(
      (a, b) =>
        (b.lastConfirmedAt ?? b.createdAt) - (a.lastConfirmedAt ?? a.createdAt),
    )[0];
  const pending = active
    .filter(n => !n.confirmed)
    .sort((a, b) => b.createdAt - a.createdAt)[0];
  const canRequest =
    !confirmed ||
    !confirmed.confirmations ||
    (confirmed.lastConfirmedAt ?? confirmed.createdAt) <= now - 10 * MINUTE;
  return { confirmed, pending, canRequest };
}
