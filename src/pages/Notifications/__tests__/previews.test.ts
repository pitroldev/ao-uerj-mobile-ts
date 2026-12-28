import type { EvaluationDefaults } from '@root/modules/notifications/domain/preferences';

import {
  campusPreview,
  classPreview,
  companionPreview,
  defaultsLabel,
  documentPreview,
  evaluationPreview,
} from '../previews';

const defaults = (over: Partial<EvaluationDefaults>): EvaluationDefaults => ({
  reminders: ['eve', 'day'],
  earlyTime: 20 * 60,
  dayTime: 7 * 60,
  ...over,
});
/** Quinta, 17/12/2026. */
const NOW = new Date(2026, 11, 17, 10, 0);

it('moves the hour of the class example with the lead time', () => {
  expect(classPreview(null, 10).time).toBe('8:40');
  expect(classPreview(null, 30).time).toBe('8:20');
});

it('writes the first reminder a new exam brings', () => {
  expect(evaluationPreview(defaults({}), NOW)).toEqual({
    title: 'Amanhã: P2 de Cálculo I',
    body: 'Quinta, 24 de dezembro, 8:50 · Sala 6113 D',
    time: '20:00',
  });
  expect(evaluationPreview(defaults({ reminders: ['week'] }), NOW)).toEqual({
    title: 'Em 1 semana: P2 de Cálculo I',
    body: 'Quinta, 24 de dezembro, 8:50 · Sala 6113 D',
    time: '20:00',
  });
  expect(evaluationPreview(defaults({ reminders: ['day'] }), NOW)).toEqual({
    title: 'Hoje, 8:50: P2 de Cálculo I',
    body: 'Sala 6113 D',
    time: '7:00',
  });
  expect(evaluationPreview(defaults({ reminders: ['m30'] }), NOW)).toEqual({
    title: 'Em 30 minutos: P2 de Cálculo I',
    body: '8:50 · Sala 6113 D',
    time: '8:20',
  });
  // sem nenhum padrão, o exemplo é o da véspera
  expect(evaluationPreview(defaults({ reminders: [] }), NOW).title).toBe(
    'Amanhã: P2 de Cálculo I',
  );
});

it('keeps the validity of the document three days ahead', () => {
  expect(documentPreview(new Date(2026, 11, 30)).body).toBe(
    'Histórico Escolar: válido até 02/01/2027.',
  );
});

it('uses the words of the notices of the group and of the campus', () => {
  expect(companionPreview).toEqual({
    title: 'Companhia agora',
    body: 'Sua saída está próxima. Confira o grupo antes de sair.',
    time: '21:50',
  });
  expect(campusPreview).toEqual({
    title: 'Ainda está sem luz?',
    body: 'É o andar da sua aula das 14:20, na Sala 6037 F. 3 colegas avisaram: F, 6º andar. Toque para responder.',
    time: '14:05',
  });
});

it('says the default reminders in a few words', () => {
  expect(defaultsLabel([])).toBe('Sem lembrete');
  expect(defaultsLabel(['week'])).toBe('1 semana antes');
  expect(defaultsLabel(['eve', 'day'])).toBe('Na véspera e no dia');
  expect(defaultsLabel(['week', 'eve', 'h1'])).toBe('3 lembretes');
});
