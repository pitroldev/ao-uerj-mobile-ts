import { finalExamOutlook } from '@root/modules/academics/domain/rules/finalExam';
import { gradeStrip } from '../gradeStrip';

const strip = (grades: Parameters<typeof gradeStrip>[0]) =>
  gradeStrip(grades, finalExamOutlook(grades));
const have = (label: string, value: number) => ({
  label,
  value,
  needed: false,
});
const need = (label: string, value: number) => ({ label, value, needed: true });

it('says nothing before the first grade', () => {
  expect(strip({})).toBeNull();
  expect(strip({ p1: null, p2: null, pf: null, result: null })).toBeNull();
});

it('puts the exam that is missing in its place, after or before the other', () => {
  expect(strip({ p1: 6 })).toEqual({
    columns: [have('P1', 6), need('P2', 8)],
    ruler: { have: 6, need: 8, goal: 7 },
  });
  expect(strip({ p2: 7.5 })).toEqual({
    columns: [need('P1', 6.5), have('P2', 7.5)],
    ruler: { have: 7.5, need: 6.5, goal: 7 },
  });
});

it('aims at the final exam when the exemption is out of reach', () => {
  expect(strip({ p1: 3.5 })).toEqual({
    columns: [have('P1', 3.5), need('P2', 4.5)],
    ruler: { have: 3.5, need: 4.5, goal: 4 },
  });
});

it('compares the average with what the final exam needs', () => {
  expect(strip({ p1: 5, p2: 6 })).toEqual({
    columns: [have('P1', 5), have('P2', 6), need('PF', 4.5)],
    ruler: { have: 5.5, need: 4.5, goal: 5 },
  });
});

it('only lists the grades when there is nothing left to take', () => {
  // dispensado, sem direito à PF e com a média lançada
  expect(strip({ p1: 8, p2: 9 })).toEqual({
    columns: [have('P1', 8), have('P2', 9)],
    ruler: null,
  });
  expect(strip({ p1: 2, p2: 3 })).toEqual({
    columns: [have('P1', 2), have('P2', 3)],
    ruler: null,
  });
  expect(strip({ p1: 5, p2: 5, pf: 6, result: 5.5 })).toEqual({
    columns: [have('P1', 5), have('P2', 5), have('PF', 6), have('Média', 5.5)],
    ruler: null,
  });
});
