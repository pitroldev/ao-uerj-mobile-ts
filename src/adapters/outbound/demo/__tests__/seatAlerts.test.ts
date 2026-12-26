import {
  classSeats,
  isFull,
} from '@root/modules/seat-alerts/domain/seatAlerts';
import { createDemoClock } from '../clock';
import { createDemoRecords } from '../ports/records';
import { createDemoSeatAlerts, createDemoSeats } from '../ports/seatAlerts';

const MINUTE = 60 * 1000;
const START = new Date(2026, 11, 26, 14, 0).getTime();
/** As disciplinas da demo com uma turma lotada, e o número dela. */
const FULL = [
  ['IME02-11031', 1],
  ['IME02-11032', 2],
  ['IFC02-10507', 1],
] as const;
const [[FULL_ID, FULL_NUMBER]] = FULL;
const TARGET = {
  // o código como o app o manda
  subjectId: '11031',
  classNumber: FULL_NUMBER,
};
const REQUEST = { ...TARGET, subjectName: 'Segurança', token: null };

function demo() {
  const time = { now: START };
  const clock = createDemoClock(() => time.now, 0);
  const seats = createDemoSeats(() => time.now);
  const records = createDemoRecords(clock, seats);
  return {
    time,
    server: createDemoSeatAlerts(clock, seats),
    /** As vagas da turma lotada na página da disciplina. */
    page: async () =>
      classSeats(await records.getSubjectDetails(FULL_ID)).find(
        item => item.classNumber === FULL_NUMBER,
      ),
  };
}

it.each(FULL)('has one full class to wait for in %s', async (id, number) => {
  const records = createDemoRecords(createDemoClock(() => START, 0));
  const classes = classSeats(await records.getSubjectDetails(id));
  expect(classes.filter(isFull).map(item => item.classNumber)).toEqual([
    number,
  ]);
});

it('opens a seat ten minutes after the request, on the page and in the alert', async () => {
  const { time, server, page } = demo();
  const asked = await server.ask(REQUEST);
  expect(asked.watched).toEqual([TARGET.subjectId]);
  expect(asked.alerts).toEqual([
    expect.objectContaining({ ...TARGET, subjectName: 'Segurança' }),
  ]);
  expect(asked.alerts[0].seats?.openedAt).toBeNull();
  const full = (await page())!;
  expect(isFull(full)).toBe(true);

  time.now += 10 * MINUTE;
  const [alert] = (await server.takeTurn(true)).alerts;
  const open = { available: full.available, taken: full.taken - 1 };
  expect(alert.seats).toEqual({
    ...open,
    readAt: time.now,
    openedAt: time.now,
  });
  await expect(page()).resolves.toMatchObject(open);

  // a mesma vaga, não outra: o app não avisa de novo
  time.now += 15 * MINUTE;
  const [later] = (await server.list()).alerts;
  expect(later.seats?.openedAt).toBe(START + 10 * MINUTE);
});

it('never sends the phone to a portal that does not exist', async () => {
  const { server } = demo();
  await server.ask(REQUEST);
  await expect(server.takeTurn(true)).resolves.toMatchObject({ read: [] });
});

it('turns the alerts off', async () => {
  const { server } = demo();
  await server.ask(REQUEST);
  await expect(server.cancel(TARGET)).resolves.toEqual({
    alerts: [],
    watched: [],
  });
  await server.ask(REQUEST);
  await server.leave();
  await expect(server.list()).resolves.toEqual({ alerts: [], watched: [] });
});
