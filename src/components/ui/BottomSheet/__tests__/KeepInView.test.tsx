import type { LayoutChangeEvent } from 'react-native';
import { renderHook } from '@testing-library/react-native';

import { useKeepInView } from '../KeepInView';

/** Um pedaço que vai de 300 a 380 na folha. */
const PIECE = {
  measureLayout: (
    _content: unknown,
    done: (x: number, y: number, width: number, height: number) => void,
  ) => done(0, 300, 320, 80),
};

async function openSheet(covered: number) {
  const scrollTo = jest.fn();
  const { result } = await renderHook(() => useKeepInView(false, covered));
  const { scrollRef, contentRef, keep, onLayout } = result.current;
  scrollRef.current = { scrollTo } as never;
  contentRef.current = {} as never;
  const resize = (height: number) =>
    onLayout({ nativeEvent: { layout: { height } } } as LayoutChangeEvent);
  return { scrollTo, resize, use: () => keep(PIECE as never) };
}

it('follows the piece in use when the keyboard shrinks the sheet', async () => {
  const { scrollTo, resize, use } = await openSheet(0);
  resize(500);
  use();
  expect(scrollTo).not.toHaveBeenCalled();
  resize(300);
  expect(scrollTo).toHaveBeenCalledWith({ y: 88, animated: false });
});

it('stays where the student left it when the sheet grows', async () => {
  const { scrollTo, resize, use } = await openSheet(0);
  resize(300);
  use();
  scrollTo.mockClear();
  resize(350);
  expect(scrollTo).not.toHaveBeenCalled();
});

it('does not count the strip under the keyboard as visible', async () => {
  const { scrollTo, resize, use } = await openSheet(16);
  resize(300);
  use();
  expect(scrollTo).toHaveBeenCalledWith({ y: 104, animated: false });
});
