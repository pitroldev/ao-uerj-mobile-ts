import { attendanceSummary } from '@root/modules/attendance/domain/attendance';
import {
  absencesText,
  attendanceTone,
  remainingText,
  usedText,
} from '../attendanceText';

it('counts used slots against the limit', () => {
  expect(usedText(attendanceSummary(8, 15))).toBe('8 de 15 tempos');
  expect(usedText(attendanceSummary(1, null))).toBe('1 tempo');
});

it('says how much room is left, in slots and whole classes', () => {
  expect(remainingText(attendanceSummary(8, 15), 2)).toBe(
    'Ainda pode faltar 7 tempos (3 aulas)',
  );
  expect(remainingText(attendanceSummary(13, 15), 2)).toBe(
    'Ainda pode faltar 2 tempos (1 aula)',
  );
  expect(remainingText(attendanceSummary(14, 15), 2)).toBe(
    'Ainda pode faltar 1 tempo',
  );
  expect(remainingText(attendanceSummary(15, 15), 2)).toBe(
    'No limite: a próxima falta reprova',
  );
  expect(remainingText(attendanceSummary(17, 15), 2)).toBe(
    'Passou do limite em 2 tempos',
  );
});

it('covers no absences and an unknown limit', () => {
  expect(remainingText(attendanceSummary(0, 15), 2)).toBe(
    'Nenhuma falta marcada',
  );
  expect(remainingText(attendanceSummary(3, null), 2)).toBe(
    'Sem a carga horária, não há como saber o limite',
  );
});

it('puts the count and the room left in one line', () => {
  const line = (used: number, limit: number | null, loading = false) =>
    absencesText(attendanceSummary(used, limit), 2, loading);
  expect(line(0, 15)).toBe('0 de 15 tempos');
  // "tempos" só uma vez
  expect(line(2, 15)).toBe('2 de 15 tempos. Ainda pode faltar 13 (6 aulas)');
  expect(line(15, 15)).toBe(
    '15 de 15 tempos. No limite: a próxima falta reprova',
  );
  expect(line(17, 15)).toBe('17 de 15 tempos. Passou do limite em 2 tempos');
});

it('counts the absences even without a limit', () => {
  const line = (used: number, loading = false) =>
    absencesText(attendanceSummary(used, null), 2, loading);
  expect(line(0)).toBe('Nenhuma falta marcada');
  expect(line(2)).toBe(
    '2 tempos. Sem a carga horária, não há como saber o limite',
  );
  expect(line(2, true)).toBe('2 tempos. Buscando a carga horária…');
});

it('maps the level to a tone', () => {
  expect(attendanceTone(attendanceSummary(0, 15))).toBe('neutral');
  expect(attendanceTone(attendanceSummary(2, 15))).toBe('good');
  expect(attendanceTone(attendanceSummary(8, 15))).toBe('warn');
  expect(attendanceTone(attendanceSummary(16, 15))).toBe('bad');
  expect(attendanceTone(attendanceSummary(3, null))).toBe('neutral');
});
