import { needsAccount, targetSubject, toLaunchTarget } from '../launchTarget';

it.each([
  ['home', 'home'],
  ['grades', 'grades'],
  ['map', 'map'],
  ['documents', 'documents'],
  ['companion', 'companion'],
  ['subject:1388', 'subject:1388'],
  // o código inteiro vira o que o app usa
  ['subject:IME01-01388', 'subject:1388'],
  ['subject:', null],
  ['subject:0', null],
  ['subject:../notas', null],
  ['outra', null],
  [null, null],
  [undefined, null],
])('reads %p as %p', (value, target) => {
  expect(toLaunchTarget(value)).toBe(target);
});

it('finds the subject only in its own target', () => {
  expect(targetSubject('subject:1388')).toBe('1388');
  expect(targetSubject('grades')).toBeNull();
});

it('opens only the map without an account', () => {
  expect(needsAccount('map')).toBe(false);
  expect(needsAccount('home')).toBe(true);
  expect(needsAccount('grades')).toBe(true);
  expect(needsAccount('documents')).toBe(true);
  expect(needsAccount('companion')).toBe(true);
  expect(needsAccount('subject:1388')).toBe(true);
});
