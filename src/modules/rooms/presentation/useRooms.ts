import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { snackbar } from '@components/ui';
import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { useOnlineStatus } from '@root/modules/academics/presentation/useOnlineStatus';
import {
  classDayKey,
  classDayOf,
  NO_ROOMS,
  roomsOf,
  withRooms,
  type ClassRooms,
  type RoomOption,
  type RoomsMemory,
} from '../domain/rooms';
import { NOT_SAVED, type RoomTask } from './roomText';

type Schedule = AttendedClassesSchedule[];

/** A folha das salas: o que ela veio fazer e em qual disciplina. */
export type RoomRequest = { task: RoomTask; subjectId: string };

/** O que o card da aula pode fazer com a sala dela. */
export type RoomControls = {
  /** `null` onde não há o que anotar, ou enquanto o aparelho lê as salas. */
  roomsFor: (item: AttendedClassesSchedule) => ClassRooms | null;
  /** Abre a folha das salas. */
  edit: (request: RoomRequest) => void;
  /** "É isso", as opções da turma dividida e "Usar 6029 F" (`switched`). */
  agree: (
    rooms: ClassRooms,
    option: Pick<RoomOption, 'segments'>,
    origin?: 'confirmed' | 'switched',
  ) => void;
  /** "Manter a minha". */
  keep: (rooms: ClassRooms) => void;
  /** "Certo": vale a do Aluno Online. */
  accept: (rooms: ClassRooms) => void;
};

/** As salas da conta ativa; enquanto o aparelho lê, nenhuma. */
function useAccountRooms(): {
  ready: boolean;
  memory: RoomsMemory;
  canShare: boolean;
} {
  const { rooms } = useAppServices();
  const { account } = useIdentity();
  const { scope, memory, canShare } = useSyncExternalStore(
    rooms.subscribe,
    rooms.getSnapshot,
  );
  const ready = scope !== null && scope === account?.scope;
  return ready
    ? { ready, memory, canShare }
    : { ready, memory: NO_ROOMS, canShare: false };
}

/** A grade com as salas anotadas: a que as telas mostram. */
export function useRoomSchedule(
  portal: Schedule | undefined,
): Schedule | undefined {
  const { memory } = useAccountRooms();
  return useMemo(() => portal && withRooms(portal, memory), [portal, memory]);
}

/**
 * As salas de cada aula e o que o aluno pode fazer com elas. `portal` é a
 * grade como o Aluno Online a mandou; `schedule`, a mesma com as salas.
 */
export function useClassRooms(
  portal: Schedule | undefined,
  edit: (request: RoomRequest) => void,
) {
  const { rooms } = useAppServices();
  const { ready, memory, canShare } = useAccountRooms();
  const schedule = useMemo(
    () => portal && withRooms(portal, memory),
    [portal, memory],
  );
  const controls = useMemo<RoomControls>(() => {
    const found = new Map(
      (ready ? (portal ?? []) : []).flatMap(item => {
        const known = roomsOf(item, memory);
        return known ? [[classDayKey(known.day), known] as const] : [];
      }),
    );
    // a sala muda na hora, sem esperar a turma receber
    const run = (task: Promise<unknown>, done?: string) => {
      if (done) snackbar.success(done);
      task.catch(() => snackbar.error(...NOT_SAVED));
    };
    return {
      roomsFor: item => {
        const day = classDayOf(item);
        return (day && found.get(classDayKey(day))) ?? null;
      },
      edit,
      agree: (known, option, origin = 'confirmed') =>
        run(
          rooms.agree(known, option, origin),
          origin === 'switched' ? 'Sala trocada.' : undefined,
        ),
      keep: known => run(rooms.keep(known), 'Ficou a sua.'),
      accept: known => run(rooms.accept(known)),
    };
  }, [edit, memory, portal, ready, rooms]);
  return { schedule, controls, memory, canShare };
}

/**
 * Manda o que ficou sem internet e relê as salas da turma: ao abrir a tela, ao
 * voltar para ela ou para o app, e quando a conexão volta. Devolve a leitura
 * na hora, para quem puxa a tela.
 */
export function useRoomsRefresh(portal: Schedule | undefined): () => void {
  const { rooms } = useAppServices();
  const online = useOnlineStatus();
  const refresh = useCallback(
    (force: boolean) => {
      if (portal && online)
        void rooms.refresh(portal, { force }).catch(() => undefined);
    },
    [online, portal, rooms],
  );
  useFocusEffect(
    useCallback(() => {
      refresh(false);
      const listener = AppState.addEventListener('change', state => {
        if (state === 'active') refresh(false);
      });
      return () => listener.remove();
    }, [refresh]),
  );
  return useCallback(() => refresh(true), [refresh]);
}
