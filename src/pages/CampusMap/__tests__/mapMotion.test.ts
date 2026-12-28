import type { Camera } from '@root/modules/campus-map/domain/geometry';
import { NO_INSETS } from '@root/modules/campus-map/domain/geometry';
import {
  aim,
  between,
  covers,
  land,
  layerTransform,
  MAP_BUFFER_DP,
  openView,
  settle,
  travel,
  type MapRequest,
} from '../mapMotion';

const SIZE = { width: 400, height: 800 };
/** A câmera com `unit` metros por dp e o canto em (x, y). */
const camera = (x: number, y: number, unit = 1): Camera => ({
  x,
  y,
  width: SIZE.width * unit,
  height: SIZE.height * unit,
});
const request = (
  focusKey: string,
  frame: Camera,
  rest: Partial<MapRequest> = {},
): MapRequest => ({ focusKey, sceneKey: 'campus', frame, ...rest });
const WHOLE = camera(0, 0);
const opened = openView(request('0', WHOLE));

describe('the flight', () => {
  it('starts and ends exactly on the two cameras', () => {
    const to = camera(100, 200, 0.2);
    const start = between(WHOLE, to, 0);
    expect(start.width).toBeCloseTo(WHOLE.width);
    expect(start.x).toBeCloseTo(WHOLE.x);
    expect(between(WHOLE, to, 1)).toBe(to);
  });

  it('zooms by the same factor at each instant, always with the same shape', () => {
    const to = camera(100, 200, 0.25);
    const [a, b, c] = [0.25, 0.5, 0.75].map(t => between(WHOLE, to, t));
    expect(b.width / a.width).toBeCloseTo(c.width / b.width);
    for (const { width, height } of [a, b, c])
      expect(width / height).toBeCloseTo(SIZE.width / SIZE.height);
  });

  it('just slides between two places with the same zoom', () => {
    expect(between(WHOLE, camera(100, 60), 0.5)).toEqual(camera(50, 30));
  });
});

describe('a new choice', () => {
  it('flies to the frame, with its drawing ready from the start', () => {
    const room = camera(300, 300, 0.2);
    const next = aim(opened, request('1', room), SIZE, NO_INSETS);
    expect(next.settled).toBe(room);
    expect(next.flight).toBe(1);
    // o desenho de onde a câmera saiu fica até ela chegar
    expect(next.rasters.map(raster => raster.camera)).toEqual([WHOLE, room]);
    expect(land(next).rasters).toEqual([next.rasters[1]]);
    expect(land(opened)).toBe(opened);
  });

  it('stays where it is when the tap was on the map and all is in view', () => {
    const next = aim(
      opened,
      request('1', camera(300, 300, 0.2), { reveal: [[200, 400]] }),
      SIZE,
      NO_INSETS,
    );
    expect(next.settled).toEqual(WHOLE);
    expect(next.flight).toBe(0);
    expect(next.rasters).toBe(opened.rasters);
  });

  it('moves just enough for a tap near the edge', () => {
    const next = aim(
      opened,
      request('1', camera(300, 300, 0.2), { reveal: [[395, 400]] }),
      SIZE,
      NO_INSETS,
    );
    expect(next.settled).toEqual({ ...WHOLE, x: 35 });
  });

  it('changes floors without moving, and fades one plan into the other', () => {
    const next = aim(
      opened,
      request('1', camera(9, 9), { sceneKey: '7', reveal: [] }),
      SIZE,
      NO_INSETS,
    );
    expect(next.settled).toEqual(WHOLE);
    expect(next.rasters.map(({ entrance }) => entrance)).toEqual([
      'instant',
      'swap',
    ]);
  });

  it('brings the new scene in late when it comes from far', () => {
    const next = aim(
      opened,
      request('1', camera(300, 300, 0.2), { sceneKey: '6' }),
      SIZE,
      NO_INSETS,
    );
    expect(next.rasters[1]).toMatchObject({
      sceneKey: '6',
      entrance: 'arrive',
    });
  });
});

describe('a card that changes its height', () => {
  const smaller = camera(0, 40);

  it('takes the frame with it', () => {
    const next = aim(opened, request('0', smaller), SIZE, NO_INSETS);
    expect(next.settled).toBe(smaller);
  });

  it('leaves the map where the finger put it', () => {
    const dragged = settle(opened, camera(50, 50), SIZE.width);
    const next = aim(dragged, request('0', smaller), SIZE, NO_INSETS);
    expect(next.settled).toEqual(camera(50, 50));
  });

  it('starts over when the screen changes its shape', () => {
    const dragged = settle(opened, camera(50, 50), SIZE.width);
    const wide = { x: 0, y: 0, width: 800, height: 400 };
    const next = aim(
      dragged,
      request('0', wide),
      { width: 800, height: 400 },
      NO_INSETS,
    );
    expect(next.settled).toBe(wide);
  });
});

describe('letting go of the map', () => {
  it('keeps the drawing after a short drag', () => {
    const next = settle(opened, camera(30, 20), SIZE.width);
    expect(next.rasters).toBe(opened.rasters);
    expect(next).toMatchObject({ settled: camera(30, 20), moved: true });
  });

  it.each([
    ['far', camera(100, 0)],
    ['blurred', camera(50, 50, 0.7)],
  ])('redraws in place when it is %s', (_, to) => {
    const next = settle(opened, to, SIZE.width);
    expect(next.rasters).toEqual([{ ...opened.rasters[0], camera: to }]);
  });
});

it('covers the screen up to the margin, and a bit less with a reserve', () => {
  expect(covers(WHOLE, camera(MAP_BUFFER_DP, 0), SIZE.width)).toBe(true);
  expect(covers(WHOLE, camera(MAP_BUFFER_DP + 1, 0), SIZE.width)).toBe(false);
  expect(covers(WHOLE, camera(MAP_BUFFER_DP, 0), SIZE.width, 10)).toBe(false);
});

it('draws the same place on the same pixel, whatever drawing is on screen', () => {
  const now = camera(120, 80, 0.5);
  for (const [base, density] of [
    [WHOLE, 1],
    [WHOLE, 0.5],
    [camera(90, 70, 0.4), 1],
  ] as const) {
    const [{ translateX }, { translateY }, { scale }] = layerTransform(
      base,
      now,
      SIZE.width,
      density,
    ) as [{ translateX: number }, { translateY: number }, { scale: number }];
    const unit = base.width / SIZE.width;
    // onde o ponto (150, 100) está no desenho, com a margem em volta
    const x = ((150 - base.x) / unit + MAP_BUFFER_DP) * density;
    const y = ((100 - base.y) / unit + MAP_BUFFER_DP) * density;
    expect(translateX + x * scale).toBeCloseTo((150 - now.x) / 0.5);
    expect(translateY + y * scale).toBeCloseTo((100 - now.y) / 0.5);
  }
});

it('goes back to the drawing on screen when the trip is short', () => {
  const next = travel(opened, camera(10, 0), SIZE.width);
  expect(next.rasters).toEqual([
    { ...opened.rasters[0], camera: camera(10, 0) },
  ]);
  expect(next.flight).toBe(1);
});
