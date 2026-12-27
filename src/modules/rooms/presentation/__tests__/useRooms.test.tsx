import { AppState } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

import { snackbar } from '@components/ui';
import {
  answers,
  option,
  room,
  roomsFixture,
  THURSDAY,
  TUESDAY,
} from '@root/test-utils/rooms';
import type { RoomDay } from '../../domain/rooms';
import { useClassRooms, useRoomSchedule, useRoomsRefresh } from '../useRooms';

let mockRooms: ReturnType<typeof roomsFixture>;
let mockAccount: { scope: string; period: string } | null;
let mockOnline: boolean;
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => ({ rooms: mockRooms }),
  useIdentity: () => ({ account: mockAccount }),
}));
jest.mock('@root/modules/academics/presentation/useOnlineStatus', () => ({
  useOnlineStatus: () => mockOnline,
}));
jest.mock('@react-navigation/native', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (effect: () => void | (() => void)) =>
      ReactModule.useEffect(effect, [effect]),
  };
});

const PORTAL = [TUESDAY, THURSDAY];
let days: RoomDay[];
const list = jest.fn(async () => days);
const answer = jest.fn(async () => undefined);

beforeEach(() => {
  jest.clearAllMocks();
  days = [];
  mockAccount = { scope: 'account-1', period: '2026.2' };
  mockOnline = true;
  mockRooms = roomsFixture({ server: { list, answer } });
});
afterEach(() => snackbar.hide());

it('adds the rooms of the account to the schedule', async () => {
  days = [answers([option([room('5098 F')], 3)])];
  await mockRooms.load();
  const { result, rerender } = await renderHook(() => useRoomSchedule(PORTAL));
  expect(result.current).toBe(PORTAL);
  await act(() => mockRooms.refresh(PORTAL));
  expect(result.current?.[1].rooms).toEqual([room('5098 F')]);

  // outra conta entrou: as salas de antes não aparecem
  mockAccount = { scope: 'account-2', period: '2026.2' };
  await rerender(undefined);
  expect(result.current).toBe(PORTAL);
});

it('tells what can be done with the room of each class', async () => {
  days = [answers([option([room('5098 F')], 1)])];
  const edit = jest.fn();
  const { result } = await renderHook(() => useClassRooms(PORTAL, edit));
  // enquanto o aparelho lê, nenhum botão aparece para sumir depois
  expect(result.current.controls.roomsFor(THURSDAY)).toBeNull();
  await act(() => mockRooms.load());
  expect(result.current.controls.roomsFor(THURSDAY)?.from).toBe('nobody');
  await act(() => mockRooms.refresh(PORTAL));

  const known = result.current.controls.roomsFor(result.current.schedule![1])!;
  expect(known).toMatchObject({ from: 'class', others: 1 });
  await act(async () => result.current.controls.agree(known, known));
  expect(result.current.controls.roomsFor(THURSDAY)).toMatchObject({
    from: 'mine',
    note: { origin: 'confirmed' },
  });
  expect(answer).toHaveBeenCalledTimes(1);
});

it('sends what is waiting when the screen, the app or the connection comes back', async () => {
  const add = jest.spyOn(AppState, 'addEventListener');
  await mockRooms.load();
  const refresh = jest.spyOn(mockRooms, 'refresh');
  mockOnline = false;
  const { result, rerender } = await renderHook(() => useRoomsRefresh(PORTAL));
  expect(refresh).not.toHaveBeenCalled();

  mockOnline = true;
  await rerender(undefined);
  expect(refresh).toHaveBeenLastCalledWith(PORTAL, { force: false });
  refresh.mockClear();
  const [, change] = add.mock.lastCall!;
  await act(async () => change('active'));
  expect(refresh).toHaveBeenCalledTimes(1);
  // quem puxa a tela quer a resposta de agora
  await act(async () => result.current());
  expect(refresh).toHaveBeenLastCalledWith(PORTAL, { force: true });
});
