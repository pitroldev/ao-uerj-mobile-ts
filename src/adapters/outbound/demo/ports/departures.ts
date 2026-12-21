import type { DepartureServerPort } from '@root/modules/companion/application/ports';
import { CompanionError } from '@root/modules/companion/domain/companion';
import {
  closesAt,
  feedbackAt,
  forgetAt,
  type Departure,
  type DepartureStatus,
} from '@root/modules/companion/domain/departure';

const DEMO_SIGNALS = [
  'Lua cheia',
  'Vento sul',
  'Pipa no céu',
  'Chuva de estrelas',
];

/** A conta de demonstração mostra a espera antes de um colega fictício topar. */
export function createDemoDepartures(now: () => number): DepartureServerPort {
  let current: Departure | null = null;
  let joinsAt = 0;
  let serial = 0;
  let blocked = false;
  function status(): DepartureStatus {
    if (current && now() >= forgetAt(current.at, current.phase)) current = null;
    if (current?.phase === 'waiting') {
      if (!blocked && now() >= joinsAt && joinsAt < closesAt(current.at)) {
        current = {
          ...current,
          phase: 'formed',
          signal: DEMO_SIGNALS[(serial - 1) % DEMO_SIGNALS.length],
          notifying: false,
          members: [
            {
              ref: current.request,
              name: current.name,
              you: true,
              phrase: null,
            },
            { ref: 'demo-2', name: 'Caio', you: false, phrase: 'on_my_way' },
          ],
        };
      } else if (now() >= closesAt(current.at))
        current = { ...current, phase: 'expired', notifying: false };
    }
    if (current?.phase === 'formed' && now() >= feedbackAt(current.at))
      current = {
        ...current,
        phase: current.reply ? 'done' : 'feedback',
        members: [],
        signal: null,
      };
    return { pushAvailable: true, departure: current };
  }
  return {
    status: async () => status(),
    record: async () => undefined,
    async act(action) {
      status();
      if (action.action === 'accept') {
        if (
          current &&
          (current.phase === 'waiting' || current.phase === 'formed')
        ) {
          if (
            current.route === action.route &&
            current.at === action.at &&
            current.name === action.name
          )
            return status();
          if (current.phase === 'formed' || action.replace !== current.request)
            throw new CompanionError('ended');
        }
        if (now() >= closesAt(action.at)) throw new CompanionError('closed');
        joinsAt = now() + 7000;
        current = {
          request: `demo-own-${++serial}`,
          route: action.route,
          at: action.at,
          name: action.name,
          phase: 'waiting',
          members: [],
          reply: null,
          signal: null,
          notifying: false,
        };
      } else {
        if (!current || current.request !== action.request)
          throw new CompanionError('ended');
        switch (action.action) {
          case 'notify':
            current = { ...current, notifying: !!action.token };
            break;
          case 'say': {
            const phrase = action.phrase;
            current = {
              ...current,
              members: current.members.map(m =>
                m.you || phrase === 'at_spot' ? { ...m, phrase } : m,
              ),
            };
            break;
          }
          case 'answer':
            current = {
              ...current,
              reply: action.reply,
              phase: current.phase === 'feedback' ? 'done' : current.phase,
            };
            break;
          case 'cancel':
            if (current.phase !== 'waiting') throw new CompanionError('ended');
            current = null;
            break;
          case 'block':
            blocked = true;
            current = null;
            break;
          default:
            current = null;
        }
      }
      return status();
    },
  };
}
