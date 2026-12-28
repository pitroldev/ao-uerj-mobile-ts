import { act, renderHook } from '@testing-library/react-native';
import { useSheetRequest } from '../useSheetRequest';

it('keeps the request while the sheet goes down, and starts over at each opening', async () => {
  const { result } = await renderHook(() => useSheetRequest<string>());
  expect(result.current).toMatchObject({ visible: false, request: null });

  await act(() => result.current.open('P1'));
  const first = result.current;
  expect(first).toMatchObject({ visible: true, request: 'P1' });

  await act(() => result.current.close());
  expect(result.current).toMatchObject({
    visible: false,
    request: 'P1',
    key: first.key,
  });

  await act(() => result.current.open('P1'));
  expect(result.current).toMatchObject({ visible: true, request: 'P1' });
  expect(result.current.key).not.toBe(first.key);
  // as ações são sempre as mesmas: servem de dependência de um efeito
  expect(result.current.open).toBe(first.open);
  expect(result.current.close).toBe(first.close);
});
