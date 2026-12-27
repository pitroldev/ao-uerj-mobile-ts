import { frameCamera, isInside, zoomCamera } from '../geometry';
import type { Point } from '../types';

it('frames the points with the padding around the tighter side', () => {
  const points: Point[] = [
    [0, 0],
    [100, 40],
  ];
  // mais larga que os pontos: sobra dos lados
  expect(frameCamera(points, 400, 100, 10)).toEqual({
    x: -70,
    y: -10,
    width: 240,
    height: 60,
  });
  // mais alta: a largura manda
  expect(frameCamera(points, 100, 100, 10)).toEqual({
    x: -10,
    y: -40,
    width: 120,
    height: 120,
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

it('zooms around the centre and stops at the limits', () => {
  const camera = { x: 0, y: 0, width: 100, height: 200 };
  expect(zoomCamera(camera, 2)).toEqual({
    x: 25,
    y: 50,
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
