import type { PartialRID, PartialRidResult } from '../../models';
import {
  groupRid,
  isCurrentPartialRid,
  isPastPartialRid,
  isRidRefusal,
  ridStanding,
  ridUpdatedAt,
} from '../partialRid';

const NOW = new Date(2026, 9, 24, 18, 0);
const rid = (updatedAt: string, count = 1): PartialRidResult => ({
  updatedAt,
  subjects: Array.from({ length: count }, (_item, index) => ({
    id: `ABC01-0000${index}`,
    name: 'Disciplina',
    classNumber: 1,
    available: 40,
    requested: 10,
    position: 1,
    status: 'Deferida',
  })),
});

it('reads the date as the portal writes it', () => {
  expect(ridUpdatedAt(' 03/03/2026 ')).toEqual(new Date(2026, 2, 3));
  expect(ridUpdatedAt(' 12/10/2026 14:32 ')).toEqual(new Date(2026, 9, 12));
  expect(ridUpdatedAt('31/02/2026')).toBeNull();
  expect(ridUpdatedAt('')).toBeNull();
});

it('takes a RID updated in the last 30 days as the enrollment in progress', () => {
  expect(isCurrentPartialRid(rid(' 20/10/2026 '), NOW)).toBe(true);
  expect(isCurrentPartialRid(rid(' 25/09/2026 '), NOW)).toBe(true);
  expect(isCurrentPartialRid(rid(' 23/09/2026 '), NOW)).toBe(false);
  // a inscrição do começo do período, que o portal mantém no menu
  expect(isCurrentPartialRid(rid(' 03/03/2026 '), NOW)).toBe(false);
  expect(isPastPartialRid(rid(' 03/03/2026 '), NOW)).toBe(true);
});

it('keeps a RID without a readable date and ignores an empty one', () => {
  expect(isCurrentPartialRid(rid(''), NOW)).toBe(true);
  expect(isCurrentPartialRid(rid(' 03/03/2026 ', 0), NOW)).toBe(false);
  expect(isPastPartialRid(rid(' 03/03/2026 ', 0), NOW)).toBe(false);
  expect(isCurrentPartialRid(undefined, NOW)).toBe(false);
});

describe('the place of a request in the queue', () => {
  const request = (
    position: number,
    available: number,
    status: string,
    id = 'ABC01-00001',
  ): PartialRID => ({
    id,
    name: 'Disciplina',
    classNumber: '1',
    available,
    requested: 50,
    position,
    status,
  });

  it('counts the seats left before the last one, or the ones missing', () => {
    expect(ridStanding(request(38, 40, 'Classificado'))).toEqual({
      kind: 'in',
      slack: 2,
    });
    expect(ridStanding(request(40, 40, 'Classificado'))).toEqual({
      kind: 'in',
      slack: 0,
    });
    expect(ridStanding(request(41, 35, 'Excedente'))).toEqual({
      kind: 'out',
      missing: 6,
    });
  });

  it('follows the numbers when the status says nothing about it', () => {
    expect(ridStanding(request(12, 40, '')).kind).toBe('in');
    expect(ridStanding(request(12, 40, 'Aguardando')).kind).toBe('in');
    expect(ridStanding(request(41, 40, 'Aguardando')).kind).toBe('out');
  });

  it('trusts the status over the numbers, and then gives no count', () => {
    expect(ridStanding(request(12, 40, 'Excedente'))).toEqual({
      kind: 'out',
      missing: null,
    });
    expect(ridStanding(request(12, 40, 'Desclassificado')).kind).toBe('out');
    expect(ridStanding(request(12, 40, 'Não classificado')).kind).toBe('out');
    expect(ridStanding(request(44, 40, ' Classificada '))).toEqual({
      kind: 'in',
      slack: null,
    });
  });

  it('has no place without a position', () => {
    expect(ridStanding(request(0, 40, 'Classificado'))).toEqual({
      kind: 'none',
    });
    expect(isRidRefusal('Indeferida: choque de horário')).toBe(true);
    expect(isRidRefusal('Aguardando')).toBe(false);
    expect(isRidRefusal('Classificado')).toBe(false);
  });

  it('puts first who is out, and the tightest place inside', () => {
    const groups = groupRid([
      request(3, 30, 'Classificado', 'loose'),
      request(50, 35, 'Excedente', 'far'),
      request(38, 40, 'Classificado', 'tight'),
      request(0, 30, 'Aguardando', 'waiting'),
      request(12, 40, 'Excedente', 'odd'),
      request(41, 35, 'Excedente', 'near'),
    ]);
    const ids = (entries: { subject: PartialRID }[]) =>
      entries.map(({ subject }) => subject.id);
    expect(ids(groups.outside)).toEqual(['near', 'far', 'odd']);
    expect(ids(groups.unplaced)).toEqual(['waiting']);
    expect(ids(groups.inside)).toEqual(['tight', 'loose']);
  });
});
