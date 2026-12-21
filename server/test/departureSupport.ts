import type {
  DepartureBoard,
  DepartureRepository,
} from '../src/modules/companion/departures.ts';

export function memoryDepartures(): DepartureRepository {
  let current: DepartureBoard | null = null;
  const excluded = new Map<string, Set<string>>();
  function add(student: string, other: string) {
    const set = excluded.get(student) ?? new Set<string>();
    set.add(other);
    excluded.set(student, set);
  }
  return {
    async read() {
      return structuredClone(current);
    },
    async mine(student) {
      return structuredClone(
        current?.groups.find(g => g.riders.some(r => r.student === student)),
      );
    },
    async replace(expected, next) {
      if (expected !== (current?.revision ?? null)) return false;
      current = structuredClone(next);
      return true;
    },
    async excluded(student) {
      return new Set(excluded.get(student));
    },
    async block(student, other) {
      add(student, other);
      add(other, student);
    },
  };
}
