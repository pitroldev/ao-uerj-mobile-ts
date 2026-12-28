import { act, renderHook } from '@testing-library/react-native';
import { scheduleOnRN } from 'react-native-worklets';
import {
  NO_INSETS,
  type Camera,
} from '@root/modules/campus-map/domain/geometry';
import type { Bounds } from '@root/modules/campus-map/domain/types';
import { useMapCamera } from '../useMapCamera';
import { gestureCallbacks, panSession } from './mapGestures';

type Options = Parameters<typeof useMapCamera>[0];
type Handle = ReturnType<typeof useMapCamera>;

/** 1 m por dp, numa tela de 100 × 200. */
const START: Camera = { x: 10, y: 20, width: 100, height: 200 };
const FAR: Camera = { x: 1000, y: 1000, width: 50, height: 100 };
const ANYWHERE: Bounds = [-9999, -9999, 9999, 9999];
const options = (rest: Partial<Options> = {}): Options => ({
  request: { focusKey: '0', sceneKey: 'campus', frame: START },
  width: 100,
  height: 200,
  insets: NO_INSETS,
  minWidth: 12,
  maxWidth: 160,
  centreWithin: ANYWHERE,
  still: false,
  ...rest,
});
const mount = (rest?: Partial<Options>) => {
  let renders = 0;
  return renderHook(
    (props: Options) => {
      renders += 1;
      return Object.assign(useMapCamera(props), { renders });
    },
    { initialProps: options(rest) },
  );
};
/** Onde um ponto do mundo aparece na tela, em dp. */
const onScreen = ({ live }: Handle, [x, y]: readonly [number, number]) => {
  const now = live.get();
  return [((x - now.x) * 100) / now.width, ((y - now.y) * 200) / now.height];
};
const expectAt = (
  handle: Handle,
  point: readonly [number, number],
  pixel: readonly [number, number],
) => {
  const [x, y] = onScreen(handle, point);
  expect(x).toBeCloseTo(pixel[0]);
  expect(y).toBeCloseTo(pixel[1]);
};
const drag = (handle: Handle, changeX: number, changeY: number) =>
  act(() => {
    const pan = panSession(handle.gesture);
    pan.start();
    pan.move({ changeX, changeY, numberOfPointers: 1 });
    pan.finish();
  });

afterEach(() => {
  jest
    .mocked(scheduleOnRN)
    .mockImplementation((callback, ...args) => callback(...args));
});

describe('dragging', () => {
  it('moves on the UI thread, and React hears about it only at the end', async () => {
    const { result } = await mount();
    const before = result.current.renders;
    const pan = panSession(result.current.gesture);
    await act(() => {
      pan.start();
      for (let frame = 0; frame < 40; frame += 1)
        pan.move({ changeX: 0.25, changeY: 0.5, numberOfPointers: 1 });
    });
    expect(result.current.renders).toBe(before);
    expect(result.current.live.get()).toEqual({ ...START, x: 0, y: 0 });
    expect(result.current.view.settled).toEqual(START);

    await act(() => pan.finish());
    expect(result.current.renders).toBe(before + 1);
    expect(result.current.view.settled).toEqual({ ...START, x: 0, y: 0 });
    // um arraste curto não refaz o desenho
    expect(result.current.view.rasters[0].camera).toEqual(START);
  });

  it('redraws once on the way when the drawing runs out', async () => {
    const queued: (() => void)[] = [];
    jest.mocked(scheduleOnRN).mockImplementation((callback, ...args) => {
      queued.push(() => callback(...args));
    });
    const { result } = await mount();
    const pan = panSession(result.current.gesture);
    await act(() => {
      pan.start();
      pan.move({ changeX: 130, changeY: 0, numberOfPointers: 1 });
      for (let frame = 0; frame < 5; frame += 1)
        pan.move({ changeX: 2, changeY: 0, numberOfPointers: 1 });
    });
    expect(queued).toHaveLength(1);
    expectAt(result.current, [10, 20], [140, 0]);
    await act(() => queued[0]());
    // o desenho novo entra no lugar, e o mapa continua debaixo do dedo
    expect(result.current.view.rasters[0].camera.x).toBe(-120);
    expectAt(result.current, [10, 20], [140, 0]);
    await act(() => pan.move({ changeX: 2, changeY: 0, numberOfPointers: 1 }));
    expectAt(result.current, [10, 20], [142, 0]);
  });

  it('returns to the same spot after opposite drags, with late activation and no last move', async () => {
    const { result } = await mount();
    const forward = panSession(result.current.gesture);
    await act(() => {
      forward.begin({ absoluteX: 100, absoluteY: 200 });
      forward.start({
        absoluteX: 120,
        absoluteY: 208,
        translationX: 5,
        translationY: 2,
      });
      forward.move({ changeX: 30, changeY: 12, numberOfPointers: 1 });
      forward.finish({ translationX: 45, translationY: 18 });
    });
    expectAt(result.current, [10, 20], [60, 24]);
    const backward = panSession(result.current.gesture);
    await act(() => {
      backward.begin({ absoluteX: 160, absoluteY: 224 });
      backward.start({
        absoluteX: 120,
        absoluteY: 208,
        translationX: -3,
        translationY: -1,
      });
      backward.move({ changeX: -10, changeY: -4, numberOfPointers: 1 });
      backward.finish({ translationX: -23, translationY: -9 });
    });
    expectAt(result.current, [10, 20], [0, 0]);
  });

  it('does not consume the end of a cancelled drag', async () => {
    const { result } = await mount();
    const pan = panSession(result.current.gesture);
    await act(() => {
      pan.start();
      pan.move({ changeX: 10, changeY: 0, numberOfPointers: 1 });
      pan.finish({ translationX: 100 }, false);
    });
    expect(result.current.live.get()).toEqual({ ...START, x: 0 });
  });

  it('stops with the middle of the screen at the edge of the campus', async () => {
    const { result } = await mount({ centreWithin: [40, 100, 90, 160] });
    await drag(result.current, 500, 500);
    expect(result.current.live.get()).toEqual({ ...START, x: -10, y: 0 });
    await drag(result.current, -500, -500);
    expect(result.current.live.get()).toEqual({ ...START, x: 40, y: 60 });
  });

  it('never shows past the streets that were drawn', async () => {
    const { result } = await mount({ extent: [0, 0, 130, 150] });
    await drag(result.current, 500, 0);
    expect(result.current.live.get().x).toBe(0);
    await drag(result.current, -500, 0);
    expect(result.current.live.get().x).toBe(30);
    // mais baixo que a tela: fica no meio
    await drag(result.current, 0, 500);
    expect(result.current.live.get().y).toBe(-25);
  });

  it('glides a little when let go in motion, unless asked to keep still', async () => {
    for (const [still, slides] of [
      [false, true],
      [true, false],
    ]) {
      const { result, unmount } = await mount({ still });
      const pan = panSession(result.current.gesture);
      await act(() => {
        pan.start();
        pan.move({ changeX: 10, changeY: 0, numberOfPointers: 1 });
        pan.finish({ velocityX: 800, velocityY: 0 });
      });
      expect(result.current.view.settled.x).toBe(slides ? -80 : 0);
      await unmount();
    }
  });
});

describe('pinching', () => {
  it('keeps the place under the fingers and stops at the limits', async () => {
    const { result } = await mount();
    const pinch = gestureCallbacks(result.current.gesture, 'Pinch');
    await act(() => {
      pinch.onStart({ focalX: 20, focalY: 60 });
      pinch.onChange({ scaleChange: 1.25, focalX: 20, focalY: 60 });
      pinch.onChange({ scaleChange: 1, focalX: 25, focalY: 80 });
    });
    expect(result.current.live.get()).toEqual({
      x: 10,
      y: 16,
      width: 80,
      height: 160,
    });
    expectAt(result.current, [30, 80], [25, 80]);
    await act(() =>
      pinch.onChange({ scaleChange: 100, focalX: 25, focalY: 80 }),
    );
    expect(result.current.live.get().width).toBe(12);
    expectAt(result.current, [30, 80], [25, 80]);
    await act(() =>
      pinch.onChange({ scaleChange: 0.01, focalX: 25, focalY: 80 }),
    );
    expect(result.current.live.get().width).toBe(160);
    expectAt(result.current, [30, 80], [25, 80]);
    for (const scaleChange of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      await act(() => pinch.onChange({ scaleChange, focalX: 25, focalY: 80 }));
      expect(result.current.live.get().width).toBe(160);
    }
    await act(() => pinch.onFinalize());
    expect(result.current.view.settled.width).toBe(160);
    // borrado, o desenho é refeito no lugar
    expect(result.current.view.rasters[0].camera.width).toBe(160);
  });

  it('takes over from a finger and gives back, without a jump', async () => {
    const { result } = await mount();
    const pan = panSession(result.current.gesture);
    const pinch = gestureCallbacks(result.current.gesture, 'Pinch');
    await act(() => {
      pan.start();
      pan.move({ changeX: 10, changeY: 0, numberOfPointers: 1 });
      pinch.onStart({ focalX: 20, focalY: 60 });
      pan.move({ changeX: 100, changeY: 100, numberOfPointers: 2 });
      pinch.onChange({ scaleChange: 1.25, focalX: 20, focalY: 60 });
      pinch.onFinalize();
    });
    expect(result.current.live.get()).toEqual({
      x: 4,
      y: 32,
      width: 80,
      height: 160,
    });
    await act(() => {
      pan.move({ changeX: 2, changeY: 4, numberOfPointers: 1 });
      pan.finish();
    });
    expect(result.current.live.get().x).toBeCloseTo(2.4);
    expect(result.current.live.get().y).toBeCloseTo(28.8);
  });
});

describe('a choice on the screen', () => {
  it('flies there, and only then drops the drawing it left', async () => {
    jest.useFakeTimers();
    const { result, rerender } = await mount();
    await rerender(
      options({ request: { focusKey: '1', sceneKey: 'campus', frame: FAR } }),
    );
    expect(result.current.live.get()).toEqual(FAR);
    expect(result.current.view.rasters.map(({ camera }) => camera)).toEqual([
      START,
      FAR,
    ]);
    await act(() => jest.advanceTimersByTime(600));
    expect(result.current.view.rasters.map(({ camera }) => camera)).toEqual([
      FAR,
    ]);
    jest.useRealTimers();
  });

  it('wins over the gesture that was in progress', async () => {
    const { result, rerender } = await mount();
    const pan = panSession(result.current.gesture);
    const pinch = gestureCallbacks(result.current.gesture, 'Pinch');
    await act(() => {
      pan.start();
      pan.move({ changeX: 20, changeY: 10, numberOfPointers: 1 });
    });
    await rerender(
      options({ request: { focusKey: '1', sceneKey: 'campus', frame: FAR } }),
    );
    await act(() => {
      pan.move({ changeX: 200, changeY: 200, numberOfPointers: 1 });
      pinch.onChange({ scaleChange: 1.25, focalX: 30, focalY: 80 });
      pan.finish();
      pinch.onFinalize();
    });
    expect(result.current.live.get()).toEqual(FAR);
    expect(result.current.view).toMatchObject({ settled: FAR, moved: false });
  });

  it('ignores the end of a drag that arrives late', async () => {
    let late: (() => void) | undefined;
    jest.mocked(scheduleOnRN).mockImplementation((callback, ...args) => {
      late = () => callback(...args);
    });
    const { result, rerender } = await mount();
    await drag(result.current, 20, 20);
    expect(late).toBeDefined();
    await rerender(
      options({ request: { focusKey: '1', sceneKey: 'campus', frame: FAR } }),
    );
    await act(() => late!());
    expect(result.current.view.settled).toEqual(FAR);
    expect(result.current.live.get()).toEqual(FAR);
  });
});

describe('the buttons', () => {
  it('zoom around the free part of the screen, one press after the other', async () => {
    const { result } = await mount({
      insets: { top: 20, right: 0, bottom: 100, left: 0 },
    });
    // o meio da parte livre: (50, 60) na tela
    await act(() => {
      result.current.zoomBy(1.5);
      result.current.zoomBy(1.5);
    });
    expect(result.current.live.get().width).toBeCloseTo(100 / 2.25);
    expectAt(result.current, [60, 80], [50, 60]);
    for (let press = 0; press < 12; press += 1)
      await act(() => result.current.zoomBy(1.5));
    expect(result.current.live.get().width).toBe(12);
  });

  it('go back to the frame of the choice', async () => {
    const { result } = await mount();
    await drag(result.current, 90, 40);
    expect(result.current.view.moved).toBe(true);
    await act(() => result.current.recentre());
    expect(result.current.live.get()).toEqual(START);
    expect(result.current.view.moved).toBe(false);
  });
});
