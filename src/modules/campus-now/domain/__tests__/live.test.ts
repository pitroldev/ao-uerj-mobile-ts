import type { CampusNotice } from '../campusNow';
import { canFollow, mealWindow, situation, statusesFor } from '../live';

const now = new Date(2026, 10, 23, 12, 5).getTime();
const minute = 60_000;
const restaurant: CampusNotice = {
  id: 'ru',
  campus: 'maracana',
  kind: 'ru',
  place: { type: 'ru' },
  status: 'long_queue',
  state: 'active',
  createdAt: now - 18 * minute,
  lastConfirmedAt: now - 2 * minute,
  confirmed: true,
  confirmations: 2,
  ends: 0,
  expiresAt: now + 12 * minute,
  mine: false,
  level: null,
  answer: null,
  thanked: false,
  flagged: false,
  views: null,
  thanks: null,
};

it('dá destaque ao bandejão somente nas janelas das refeições', () => {
  const at = (hour: number, minutes: number) =>
    mealWindow(new Date(2026, 10, 23, hour, minutes));
  expect([at(10, 44), at(10, 45), at(14, 29), at(14, 30)]).toEqual([
    false,
    true,
    true,
    false,
  ]);
  expect([at(16, 44), at(16, 45), at(19, 59), at(20, 0)]).toEqual([
    false,
    true,
    true,
    false,
  ]);
});

it('só esconde "Sem fila" no servidor antigo do Maracanã, que a recusa', () => {
  const all = ['no_queue', 'short_queue', 'long_queue', 'closed'];
  expect(statusesFor('ru', { campus: 'maracana', live: true })).toEqual(all);
  expect(statusesFor('ru', { campus: 'maracana', live: false })).toEqual(
    all.slice(1),
  );
  expect(statusesFor('ru', { campus: 'sao-goncalo', live: false })).toEqual(
    all,
  );
});

it('mantém o último estado confirmado durante uma mudança e usa a confirmação para a janela de dez minutos', () => {
  const change: CampusNotice = {
    ...restaurant,
    id: 'novo',
    status: 'no_queue',
    createdAt: now,
    confirmed: false,
    confirmations: 0,
    lastConfirmedAt: null,
  };
  const notices = [restaurant, change];
  expect(situation(notices, 'ru', now)).toEqual({
    pending: change,
    confirmed: restaurant,
    canRequest: false,
  });
  expect(situation(notices, 'ru', now + 8 * minute).canRequest).toBe(true);
  expect(
    situation(notices, 'ru', restaurant.expiresAt).confirmed,
  ).toBeUndefined();
  expect(
    situation(
      [{ ...restaurant, confirmations: 0, lastConfirmedAt: null }],
      'ru',
      now,
    ).canRequest,
  ).toBe(true);
});

it('só oferece avisos de melhora quando há algo confirmado e vigente para acompanhar', () => {
  expect(canFollow(restaurant, now)).toBe(true);
  expect(canFollow({ ...restaurant, status: 'no_queue' }, now)).toBe(false);
  expect(canFollow({ ...restaurant, confirmed: false }, now)).toBe(false);
  expect(canFollow(restaurant, restaurant.expiresAt)).toBe(false);
  expect(
    canFollow(
      {
        ...restaurant,
        kind: 'access',
        status: 'gate_closed',
        place: { type: 'gate', gate: 'portao-sfx' },
      },
      now,
    ),
  ).toBe(true);
});
