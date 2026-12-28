import { groupSchedule } from '../classSchedule';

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
  expect(groups[0].accessibilityLabel).toBe('Segunda e Quarta, 8:50 às 10:30');
});

it('joins three days in Portuguese', () => {
  expect(
    groupSchedule([
      { Sexta: [['T1', 'T2']] },
      { Terça: [['T1', 'T2']] },
      { Quinta: [['T1', 'T2']] },
    ])[0].text,
  ).toBe('Terça, Quinta e Sexta · 12:20–14:10');
});

it('ignores empty blocks and unknown times without crashing', () => {
  expect(groupSchedule(undefined)).toEqual([]);
  expect(groupSchedule([{ Terça: [[]] }])).toEqual([]);
  expect(groupSchedule([{ Terça: [['X9' as never]] }])[0].text).toBe(
    'Terça · X9',
  );
});
