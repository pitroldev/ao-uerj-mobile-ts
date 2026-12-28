import {
  frameCamera,
  isInside,
  mapPoint,
  revealCamera,
  zoomCamera,
  type Camera,
} from '../geometry';
import type { Point } from '../types';

const NARROW = { width: 400, height: 100 };
const points: Point[] = [
  [0, 0],
  [100, 40],
];

it('turns the plan without mirroring it: F at the bottom, A on the right', () => {
  const [f, a, e] = (
    [
      [114, 0],
      [31, 90],
      [197, 90],
    ] as Point[]
  ).map(mapPoint);
  expect(f[1]).toBeGreaterThan(a[1]);
  expect(a[0]).toBeGreaterThan(e[0]);
  // duas voltas de 180° trazem o ponto de volta
  const [x, y] = mapPoint(mapPoint([12.5, 34.5]));
  expect(x).toBeCloseTo(12.5);
  expect(y).toBeCloseTo(34.5);
});

describe('framing the points', () => {
  it('leaves the padding, in dp, around the tighter side', () => {
    // mais larga que os pontos: sobra dos lados
    expect(frameCamera(points, NARROW, { padding: 10 })).toEqual({
      x: -50,
      y: -5,
      width: 200,
      height: 50,
    });
    // mais alta: a largura manda
    expect(
      frameCamera(points, { width: 100, height: 100 }, { padding: 10 }),
    ).toEqual({ x: -12.5, y: -42.5, width: 125, height: 125 });
  });

  it('centres them in the part that nothing covers', () => {
    const size = { width: 400, height: 800 };
    const insets = { top: 200, right: 64, bottom: 300, left: 0 };
    const camera = frameCamera(points, size, { insets, padding: 0 });
    const unit = camera.width / size.width;
    const middle = [(50 - camera.x) / unit, (20 - camera.y) / unit];
    expect(middle[0]).toBeCloseTo((400 - 64) / 2);
    expect(middle[1]).toBeCloseTo((200 + 500) / 2);
    expect(100 / unit).toBeLessThanOrEqual(400 - 64);
  });

  it('keeps the zoom between the limits', () => {
    const near = frameCamera(points, NARROW, { closest: 2 });
    expect(near.width).toBe(800);
    const far = frameCamera([[5, 5]], NARROW, { closest: 0.3 });
    expect(far).toEqual({ x: -55, y: -10, width: 120, height: 30 });
    expect(frameCamera(points, NARROW, { farthest: 0.1 }).width).toBe(40);
  });

  it('still answers when the controls cover everything', () => {
    const camera = frameCamera(
      points,
      { width: 320, height: 300 },
      { insets: { top: 180, right: 64, bottom: 260, left: 0 } },
    );
    expect(Object.values(camera).every(Number.isFinite)).toBe(true);
    expect(camera.width).toBeGreaterThan(0);
  });
});

describe('bringing something into view', () => {
  const camera: Camera = { x: 0, y: 0, width: 100, height: 100 };
  const size = { width: 100, height: 100 };
  const insets = { top: 10, right: 0, bottom: 30, left: 0 };

  it('does not move for what is already visible', () => {
    expect(revealCamera(camera, [[50, 40]], size, insets, 5)).toEqual(camera);
  });

  it('moves only as much as needed, without zooming', () => {
    // debaixo do cartão: sobe até a beira livre
    expect(revealCamera(camera, [[50, 80]], size, insets, 5)).toEqual({
      ...camera,
      y: 15,
    });
    expect(revealCamera(camera, [[-20, 40]], size, insets, 5)).toEqual({
      ...camera,
      x: -25,
    });
  });

  it('centres what does not fit', () => {
    const wide: Point[] = [
      [-100, 30],
      [140, 30],
    ];
    expect(revealCamera(camera, wide, size, insets, 5).x).toBe(-30);
  });
});

it('tells what is inside a building with a corner missing', () => {
  // em L: o canto de cima à direita fica de fora
  const ring: Point[] = [
    [0, 0],
    [10, 0],
    [10, 10],
    [20, 10],
    [20, 20],
    [0, 20],
    [0, 0],
  ];
  expect(isInside([5, 5], ring)).toBe(true);
  expect(isInside([15, 15], ring)).toBe(true);
  expect(isInside([15, 5], ring)).toBe(false);
  expect(isInside([-1, 15], ring)).toBe(false);
});

it('zooms around a point of the screen and stops at the limits', () => {
  const camera = { x: 0, y: 0, width: 100, height: 200 };
  expect(zoomCamera(camera, 2)).toEqual({
    x: 25,
    y: 50,
    width: 50,
    height: 100,
  });
  // com o cartão embaixo, o meio da parte livre é mais em cima
  expect(zoomCamera(camera, 2, 40, 160, [0.5, 0.25])).toEqual({
    x: 25,
    y: 25,
    width: 50,
    height: 100,
  });
  expect(zoomCamera(camera, 10, 40, 160).width).toBe(40);
  expect(zoomCamera(camera, 0.1, 40, 160)).toEqual({
    x: -30,
    y: -60,
    width: 160,
    height: 320,
  });
});
