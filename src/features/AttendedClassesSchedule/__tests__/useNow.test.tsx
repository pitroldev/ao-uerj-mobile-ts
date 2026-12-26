import { AppState, type AppStateStatus } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

import { useNow } from '../useNow';

/** Terça, 13/10/2026. */
const at = (h: number, m: number, s: number) => new Date(2026, 9, 13, h, m, s);
const clock = (date: Date) => date.toTimeString().slice(0, 5);

beforeEach(() => {
  jest.useFakeTimers({ now: at(10, 28, 40) });
});
afterEach(() => {
  jest.useRealTimers();
});

it('turns with each minute of the clock', async () => {
  const { result } = await renderHook(() => useNow());
  await act(() => jest.advanceTimersByTimeAsync(19_000));
  expect(clock(result.current)).toBe('10:28');
  await act(() => jest.advanceTimersByTimeAsync(1_000));
  expect(clock(result.current)).toBe('10:29');
  await act(() => jest.advanceTimersByTimeAsync(60_000));
  expect(clock(result.current)).toBe('10:30');
});

it('stays on time after the phone sleeps, when the clock runs and timers do not', async () => {
  const listeners = new Set<(state: AppStateStatus) => void>();
  const subscription = jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_event, listener) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    });
  jest.setSystemTime(at(9, 55, 5));
  const { result, unmount } = await renderHook(() => useNow());

  // o timer ainda tem 55 s pela frente, mas o relógio já está a 10 s da virada
  jest.setSystemTime(at(10, 29, 50));
  await act(() => listeners.forEach(listener => listener('active')));
  expect(clock(result.current)).toBe('10:29');
  await act(() => jest.advanceTimersByTimeAsync(10_000));
  expect(clock(result.current)).toBe('10:30');

  await unmount();
  expect(listeners.size).toBe(0);
  subscription.mockRestore();
});
