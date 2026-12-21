import type { PhraseId, ReportReason } from './companion';
import type { FreeWindow } from './window';

export const DEPARTURE_ROUTES = ['station', 'bus'] as const;
export type DepartureRoute = (typeof DEPARTURE_ROUTES)[number];
export const DEPARTURE_PHASES = [
  'waiting',
  'formed',
  'expired',
  'ended',
  'feedback',
  'done',
] as const;
export const DEPARTURE_REPLIES = ['yes', 'no', 'skip'] as const;
export type DepartureReply = (typeof DEPARTURE_REPLIES)[number];
export type DeclineReason =
  'company' | 'time' | 'route' | 'alone' | 'known' | 'other';
export type DepartureEvent =
  'seen' | 'adjusted' | 'declined' | 'failed' | DeclineReason;

export type DepartureMember = {
  ref: string;
  name: string;
  you: boolean;
  phrase: PhraseId | null;
};
export type DepartureChoice = {
  route: DepartureRoute;
  at: number;
  name: string;
};
export type Departure = DepartureChoice & {
  request: string;
  phase: (typeof DEPARTURE_PHASES)[number];
  signal: string | null;
  members: DepartureMember[];
  reply: DepartureReply | null;
  notifying: boolean;
};
/** O suficiente para reabrir o pedido e agendar lembretes. Sem nomes, sinal ou trajeto. */
export type DepartureHint = Pick<Departure, 'request' | 'phase' | 'at'> & {
  answered: boolean;
};
export type DepartureStatus = {
  departure: Departure | null;
  pushAvailable: boolean;
};
export type DepartureAction =
  | ({ action: 'accept'; replace?: string } & DepartureChoice)
  | { action: 'cancel' | 'leave'; request: string }
  | { action: 'say'; request: string; phrase: PhraseId }
  | { action: 'answer'; request: string; reply: DepartureReply }
  | { action: 'report'; request: string; reason: ReportReason }
  | { action: 'block'; request: string; ref: string }
  | { action: 'notify'; request: string; token: string | null };

const MINUTE = 60_000;
export const closesAt = (at: number) => at - 5 * MINUTE;
export const feedbackAt = (at: number) => at + 10 * MINUTE;
export const forgetAt = (at: number, phase?: Departure['phase']) =>
  at + (phase === 'expired' || phase === 'waiting' ? 40 : 120) * MINUTE;

/** A grade nunca sai do aparelho. A mesma última aula dá os mesmos horários. */
export function departureOptions(window: FreeWindow, now: Date) {
  const minute = now.getHours() * 60 + now.getMinutes();
  const end = window.kind === 'none' ? null : window.last.end;
  const near = end !== null && minute >= end - 30 && minute < end + 40;
  // Sem grade ou longe da última aula, o menu oferece :05, :20, :35 e :50.
  const anchor = near ? Math.ceil((end + 10) / 5) * 5 : 5;
  const first =
    anchor + 15 * Math.max(0, Math.floor((minute + 5 - anchor) / 15) + 1);
  const slots = [first, first + 15]
    .filter(t => t < 24 * 60)
    .map(t =>
      new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        0,
        t,
      ).getTime(),
    );
  return { invite: near && end >= 17 * 60 && slots.length > 0, slots };
}

export function canAnswer(departure: Departure) {
  if (departure.reply) return false;
  if (departure.phase === 'feedback') return true;
  const arrived = departure.members.filter(r => r.phrase === 'at_spot');
  return (
    departure.phase === 'formed' &&
    arrived.length >= 2 &&
    arrived.some(r => r.you)
  );
}

/** Uma leitura guardada ou sem rede não prolonga a exposição de nomes e sinal. */
export function visibleDeparture(
  departure: Departure | null,
  now: number,
): Departure | null {
  if (!departure || now >= forgetAt(departure.at, departure.phase)) return null;
  if (departure.phase === 'formed' && now >= feedbackAt(departure.at))
    return {
      ...departure,
      phase: departure.reply ? 'done' : 'feedback',
      members: [],
      signal: null,
    };
  return departure;
}
