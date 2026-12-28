import type { PlanSubject } from '@root/modules/graduation/domain/plan';
import {
  blocksText,
  blocksTone,
  chainText,
  postponeText,
  reasonText,
  slackTag,
  subjectMeta,
} from '../planText';

const subject = (fields: Partial<PlanSubject> = {}): PlanSubject => ({
  key: '401',
  id: 'FEN04-10401',
  name: 'Circuitos IV',
  credits: 4,
  workload: 60,
  kind: 'MANDATORY',
  recommendedPeriod: 5,
  minimumCredits: 0,
  prerequisites: [],
  placeholder: false,
  ...fields,
});

it('describes a subject and what it locks', () => {
  expect(subjectMeta(subject())).toBe('FEN04-10401 · 4 créditos · 60 h');
  expect(subjectMeta(subject({ placeholder: true, id: '', credits: 1 }))).toBe(
    'a escolher · 1 crédito',
  );
  expect(blocksText(7)).toBe('Trava 7 disciplinas');
  expect(blocksText(1)).toBe('Trava 1 disciplina');
  expect(blocksText(0)).toBe('Não trava outras disciplinas');
  expect(blocksTone(5)).toBe('bad');
  expect(blocksTone(3)).toBe('warn');
});

it('says how much is left until the deadline', () => {
  expect(slackTag(9)).toMatchObject({
    tone: 'good',
    label: '9 períodos de folga',
  });
  expect(slackTag(1).label).toBe('1 período de folga');
  expect(slackTag(0)).toMatchObject({
    tone: 'warn',
    label: 'No limite do prazo',
  });
  expect(slackTag(-1)).toMatchObject({
    tone: 'bad',
    label: '1 período além do prazo',
  });
});

it('says why there is no earlier graduation', () => {
  expect(chainText(['A', 'B', 'C'])).toBe(
    'Mais cedo não dá: A → B → C, uma depois da outra.',
  );
});

it('explains why a subject is in its period', () => {
  const base = {
    subject: subject({ minimumCredits: 180 }),
    postponed: false,
    waitedForCredits: false,
    lastPrerequisite: null,
    bottleneck: false,
  };
  expect(reasonText({ ...base, postponed: true })).toMatch(/adiou/);
  expect(reasonText({ ...base, waitedForCredits: true })).toBe(
    'Entra quando você chega a 180 créditos obrigatórios aprovados.',
  );
  expect(
    reasonText({
      ...base,
      lastPrerequisite: { name: 'Circuitos III', period: '2026.2' },
    }),
  ).toBe('Entra depois de Circuitos III, planejada para 2026.2.');
  expect(reasonText({ ...base, bottleneck: true })).toMatch(/trava outras/);
});

it('says what postponing does to the graduation', () => {
  expect(postponeText('2027.1', 1, '2028.2')).toEqual({
    tone: 'warn',
    text: 'Adiar para 2027.1 leva a formatura para 2028.2 (+1 período).',
  });
  expect(postponeText('2027.2', 0, '2028.1')).toEqual({
    tone: 'good',
    text: 'Adiar para 2027.2 não muda a formatura (2028.1).',
  });
});
