import {
  groupSchedule,
  isCreditLock,
  joinPt,
  plural,
  requestsText,
  requirementMet,
  seatInfo,
  syllabusUrl,
} from '../subjectFormat';
import type {
  SubjectClassesSchedule,
  SubjectsTaken,
} from '@root/modules/academics/domain/models';

const classWith = (
  uerj: SubjectClassesSchedule['vacancies']['uerj'],
): SubjectClassesSchedule => ({ vacancies: { uerj, freshman: {} } });

describe('subject details formatting', () => {
  it('groups days that share the same time range', () => {
    const groups = groupSchedule([
      { Quarta: [['M3', 'M4']] },
      { Segunda: [['M3', 'M4']] },
      { Sexta: [['T1']] },
    ]);
    expect(groups.map(g => g.text)).toEqual([
      'Segunda e Quarta · 8:50–10:30',
      'Sexta · 12:20–13:20',
    ]);
    expect(groups[0].accessibilityLabel).toBe(
      'Segunda e Quarta, 8:50 às 10:30',
    );
  });

  it('ignores empty blocks and unknown times without crashing', () => {
    expect(groupSchedule(undefined)).toEqual([]);
    expect(groupSchedule([{ Terça: [[]] }])).toEqual([]);
    expect(groupSchedule([{ Terça: [['X9' as never]] }])[0].text).toBe(
      'Terça · X9',
    );
  });

  it('says how many seats are left, and out of how many', () => {
    expect(seatInfo(classWith({ taken: 12, available: 40 }))).toEqual({
      headline: '28 vagas',
      detail: 'de 40',
      full: false,
      seats: { taken: 12, total: 40 },
      accessibilityLabel: '28 vagas de 40',
    });
    expect(seatInfo(classWith({ taken: 39, available: 40 }))).toMatchObject({
      headline: '1 vaga',
      accessibilityLabel: '1 vaga de 40',
    });
  });

  it('says a class is full, even with more students than seats', () => {
    expect(seatInfo(classWith({ taken: 30, available: 30 }))).toEqual({
      headline: 'Lotada',
      detail: '30 de 30',
      full: true,
      seats: { taken: 30, total: 30 },
      accessibilityLabel: 'Lotada, 30 de 30',
    });
    expect(seatInfo(classWith({ taken: 32, available: 30 }))).toMatchObject({
      detail: '32 de 30',
      seats: { taken: 30, total: 30 },
    });
  });

  it('draws nothing where there are no seats, or too many', () => {
    expect(seatInfo(classWith({ taken: 0, available: 0 }))).toMatchObject({
      headline: 'Sem vagas',
      detail: null,
      full: true,
      seats: null,
    });
    expect(seatInfo(classWith({ taken: 100, available: 300 }))).toMatchObject({
      headline: '200 vagas',
      detail: 'de 300',
      seats: null,
    });
    expect(seatInfo(classWith({ available: 40 }))).toBeNull();
    expect(seatInfo(classWith({ taken: 4 }))).toBeNull();
  });

  it('counts who asked for the class at the enrollment', () => {
    expect(requestsText(classWith({ requestedTaken: 36 }))).toBe(
      '36 pediram na inscrição',
    );
    expect(requestsText(classWith({ requestedTaken: 1 }))).toBe(
      '1 pediu na inscrição',
    );
    expect(requestsText(classWith({ requestedTaken: 0 }))).toBe(
      'Ninguém pediu na inscrição',
    );
    expect(requestsText(classWith({}))).toBeNull();
  });

  it('marks requirements already met from the saved history', () => {
    const history = [
      { id: 'IME02-10860', period: '2025.1', status: 'FAILED_BY_GRADE' },
      { id: 'IME02-10860', period: '2025.2', status: 'APPROVED' },
      { id: 'IME02-10862', period: 'Isento', status: 'EXEMPT' },
    ] as SubjectsTaken[];
    expect(requirementMet('IME02-10860', history)).toBe('Aprovado em 2025.2');
    expect(requirementMet('IME02-10862', history)).toBe('Isento');
    expect(requirementMet('IME02-99999', history)).toBeNull();
    expect(requirementMet('IME02-10860', undefined)).toBeNull();
  });

  it('keeps the small text helpers in Portuguese', () => {
    expect(plural(1, 'turma', 'turmas')).toBe('1 turma');
    expect(plural(3, 'turma', 'turmas')).toBe('3 turmas');
    expect(joinPt(['Terça', 'Quinta', 'Sexta'])).toBe('Terça, Quinta e Sexta');
    expect(isCreditLock('Trava de Créditos')).toBe(true);
    expect(isCreditLock('IME02-10860')).toBe(false);
    expect(syllabusUrl('IME02-10892')).toBe(
      'https://www.ementario.uerj.br/ementa.php?cdg_disciplina=10892',
    );
    expect(syllabusUrl(10892)).toBe(
      'https://www.ementario.uerj.br/ementa.php?cdg_disciplina=10892',
    );
  });
});
