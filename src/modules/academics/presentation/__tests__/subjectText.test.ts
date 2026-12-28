import { creditsAndHours } from '../subjectText';

it('says the credits and the hours that are known', () => {
  expect(creditsAndHours(4, 60)).toBe('4 créditos · 60 horas');
  expect(creditsAndHours(1, null)).toBe('1 crédito');
  expect(creditsAndHours(undefined, undefined)).toBe('');
});
