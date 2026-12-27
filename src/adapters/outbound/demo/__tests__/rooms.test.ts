import {
  classDayKey,
  classDayOf,
  type RoomDay,
} from '@root/modules/rooms/domain/rooms';
import { createDemoClock } from '../clock';
import { schedule } from '../data/schedule';
import { createDemoRooms } from '../ports/rooms';

const setup = () => createDemoRooms(createDemoClock(Date.now, 0));
const TERM = { period: '2026.2', until: null };
const TUESDAY = { subject: '10933', classNumber: 1, day: 2, start: 740 };
const FRIDAY = { subject: '10950', classNumber: 1, day: 5, start: 860 };

const optionsOf = (days: RoomDay[], day: typeof TUESDAY) =>
  days.find(item => classDayKey(item) === classDayKey(day))?.options;

it('has answers only for classes of the demo student without a room', async () => {
  const missing = schedule()
    .filter(item => !item.class.uerjLocation)
    .map(item => classDayKey(classDayOf(item)!));
  const days = await setup().list('2026.2');
  expect(days.length).toBeGreaterThan(0);
  days.forEach(day => expect(missing).toContain(classDayKey(day)));
  // e uma aula fica sem ninguém, para o aluno anotar
  expect(missing.length).toBeGreaterThan(days.length);
});

it('counts the confirmation, the new room and the withdrawal', async () => {
  const rooms = setup();
  const answer = (day: typeof TUESDAY, text: string | null) =>
    rooms.answer(TERM, [
      { ...day, segments: text ? [{ from: day.start, rooms: [text] }] : [] },
    ]);
  await answer(TUESDAY, '6019-b');
  expect(optionsOf(await rooms.list('2026.2'), TUESDAY)).toEqual([
    expect.objectContaining({ others: 1, mine: true }),
  ]);
  await answer(TUESDAY, '6020 B');
  expect(optionsOf(await rooms.list('2026.2'), TUESDAY)).toEqual([
    expect.objectContaining({ others: 1, mine: false }),
    expect.objectContaining({ others: 0, mine: true }),
  ]);
  await answer(FRIDAY, '6037 F');
  await answer(FRIDAY, null);
  expect(optionsOf(await rooms.list('2026.2'), FRIDAY)).toEqual([]);
});
