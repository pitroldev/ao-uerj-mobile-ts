import type { RoomsServerPort } from '@root/modules/rooms/application/ports';
import {
  classDayKey,
  segmentsKey,
  type RoomDay,
} from '@root/modules/rooms/domain/rooms';
import type { DemoClock } from '../clock';
import { DEMO_ROOMS } from '../data/rooms';

/**
 * As salas da turma na demo: a lista vem dos dados fictícios, e o que o aluno
 * responde fica na memória até o app fechar.
 */
export function createDemoRooms(clock: DemoClock): RoomsServerPort {
  const days = new Map<string, RoomDay>(
    DEMO_ROOMS.map(day => [classDayKey(day), day]),
  );
  return {
    list: () => clock.respond(() => [...days.values()]),
    answer: (_, answers) =>
      clock.respond(() => {
        for (const { segments, ...day } of answers) {
          const key = classDayKey(day);
          const mine = segmentsKey(segments);
          const others = (days.get(key)?.options ?? [])
            .filter(option => option.others > 0)
            .map(option => ({
              ...option,
              mine: segmentsKey(option.segments) === mine,
            }));
          const alone =
            segments.length > 0 && !others.some(option => option.mine);
          days.set(key, {
            ...day,
            options: [
              ...others,
              ...(alone ? [{ segments, others: 0, mine: true }] : []),
            ],
          });
        }
      }),
  };
}
