import { mealToday, type Restaurant } from '../restaurants';

const LUNCH = { name: 'Almoço', from: '11:00', until: '14:00' } as const;
const DINNER = { name: 'Jantar', from: '17:00', until: '19:30' } as const;
const zonaOeste: Pick<Restaurant, 'days' | 'meals'> = {
  days: [1, 2, 3, 4, 5],
  meals: [LUNCH, DINNER],
};
/** Segunda, 14/12/2026. */
const at = (hour: number, minute: number, day = 14) =>
  mealToday(zonaOeste, new Date(2026, 11, day, hour, minute));

it('shows the meal of now or the next one, until the last closes', () => {
  expect(at(8, 0)).toBe(LUNCH);
  expect(at(13, 59)).toBe(LUNCH);
  expect(at(14, 0)).toBe(DINNER);
  expect(at(19, 29)).toBe(DINNER);
  expect(at(19, 30)).toBeNull();
});

it('shows nothing on a day it does not open', () => {
  expect(at(12, 0, 18)).toBe(LUNCH);
  expect(at(12, 0, 19)).toBeNull();
  expect(at(12, 0, 20)).toBeNull();
});
