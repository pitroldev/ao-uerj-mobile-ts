import { MAX_SEAT_ALERTS } from '../../domain/seatAlerts';
import { normalizeSeatState, withAlerts } from '../seatState';
import { NOW, openSeat, seatAlert } from './fakes';

const EMPTY = { alerts: [], told: {}, readAt: null, pausedUntil: null };

it.each([
  ['nothing saved', null],
  ['a list', [seatAlert()]],
  ['another format', { alerts: 'x', told: 3, readAt: '1', pausedUntil: {} }],
  ['broken alerts', { alerts: [null, 3, { subjectId: '1388' }] }],
])('starts empty with %s', (_, raw) => {
  expect(normalizeSeatState(raw, NOW)).toEqual(EMPTY);
});

it('keeps what was saved', () => {
  const state = {
    alerts: [seatAlert({ seats: openSeat(NOW) }), seatAlert({ seats: null })],
    told: { '1388:2': NOW },
    readAt: NOW - 1,
    pausedUntil: NOW + 1,
  };
  expect(normalizeSeatState(JSON.parse(JSON.stringify(state)), NOW)).toEqual(
    state,
  );
});

it('drops the seats it cannot trust, not the alert', () => {
  const { alerts } = normalizeSeatState(
    { alerts: [{ ...seatAlert(), seats: { available: 40, taken: 'x' } }] },
    NOW,
  );
  expect(alerts).toEqual([seatAlert({ seats: null })]);
});

it('forgets the alerts that ended and what the student knew about them', () => {
  const ended = seatAlert({ classNumber: 1, expiresAt: NOW });
  expect(
    normalizeSeatState(
      { alerts: [ended, seatAlert()], told: { '1388:1': 1, '1388:2': 2 } },
      NOW,
    ),
  ).toEqual({ ...EMPTY, alerts: [seatAlert()], told: { '1388:2': 2 } });
});

it('never keeps more alerts than a student can have', () => {
  const alerts = Array.from({ length: MAX_SEAT_ALERTS + 3 }, (_, index) =>
    seatAlert({ classNumber: index + 1 }),
  );
  expect(normalizeSeatState({ alerts }, NOW).alerts).toHaveLength(
    MAX_SEAT_ALERTS,
  );
});

it('replaces the alerts, keeping what the student knows about the ones that stay', () => {
  const state = {
    ...EMPTY,
    alerts: [seatAlert(), seatAlert({ classNumber: 3 })],
    told: { '1388:2': 2, '1388:3': 3 },
    readAt: 7,
  };
  expect(withAlerts(state, [seatAlert({ classNumber: 3 })])).toEqual({
    ...state,
    alerts: [seatAlert({ classNumber: 3 })],
    told: { '1388:3': 3 },
  });
});
