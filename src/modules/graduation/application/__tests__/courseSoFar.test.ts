import type { SubjectsTaken } from '@root/modules/academics/domain/models';
import { courseSoFar } from '../courseSoFar';

const taken = (
  id: string,
  period: string,
  status: SubjectsTaken['status'] = 'APPROVED',
): SubjectsTaken => ({
  id: `IME01-${id}`,
  name: id,
  period,
  credits: 4,
  workload: 60,
  type: 'Obrigatória',
  frequency: null,
  grade: null,
  status,
});

it('counts what was passed in each period, up to the one before the current', () => {
  expect(
    courseSoFar(
      [
        taken('10001', '2024.2'),
        taken('10002', '2024.2'),
        taken('10003', '2024.2', 'FAILED_BY_GRADE'),
        // um período trancado continua no lugar dele
        taken('10004', '2025.1', 'CANCELED'),
        taken('10003', '2025.2'),
        taken('10005', '2026.1', 'IN_PROGRESS'),
      ],
      new Set(['10005', '10006']),
      '2026.1',
    ),
  ).toEqual({ past: [2, 0, 1], now: 2 });
});

it('keeps the subjects already closed in the current period with the others', () => {
  expect(
    courseSoFar(
      [taken('10001', '2025.2'), taken('10002', '2026.1')],
      new Set(['10003']),
      '2026.1',
    ),
  ).toEqual({ past: [1], now: 2 });
});

it('leaves out the exempt ones, which have no period', () => {
  expect(
    courseSoFar([taken('10001', 'Isento', 'EXEMPT')], new Set(), '2026.1'),
  ).toEqual({ past: [], now: 0 });
});

it('has nowhere to put the past without the current period', () => {
  expect(
    courseSoFar([taken('10001', '2025.2')], new Set(['10002']), null),
  ).toEqual({ past: [], now: 1 });
});
