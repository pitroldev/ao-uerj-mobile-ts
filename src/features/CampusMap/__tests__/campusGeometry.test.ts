import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import { isInside, mapPoint } from '@root/modules/campus-map/domain/geometry';
import type { Point } from '@root/modules/campus-map/domain/types';
import {
  campusGeometry,
  floorHeight,
  pavilionCut,
  roofPoint,
} from '../campusGeometry';
import { buildingAt } from '../scenery';

const atlas = bundledCampusMap.read();
const geometry = campusGeometry(atlas);
const placeOf = (id: string) => atlas.places.find(place => place.id === id)!;

it('builds the campus and each cut floor once per atlas', () => {
  expect(campusGeometry(atlas)).toBe(geometry);
  expect(pavilionCut(atlas, '6')).toBe(pavilionCut(atlas, '6'));
  expect(pavilionCut(atlas, '6')).not.toBe(pavilionCut(atlas, '7'));
});

it('raises every measured building and leaves the others on the ground', () => {
  const buildings = atlas.shapes.filter(
    ({ kind }) => kind !== 'patio' && kind !== 'lago',
  );
  const drawn = [...geometry.solids, ...geometry.flats].map(({ id }) => id);
  expect(drawn).toEqual(
    expect.arrayContaining([...buildings.map(({ id }) => id), 'trem']),
  );
  expect(drawn).toHaveLength(buildings.length + 1);
  for (const { height } of geometry.solids) expect(height).toBeGreaterThan(2);
  expect(geometry.parts.map(({ id }) => id)).toEqual(
    expect.arrayContaining(atlas.blocks.map(({ id }) => `bloco-${id}`)),
  );
});

it('opens a floor at its real height: the arms half a floor below the F', () => {
  expect(floorHeight('F', 'SE')).toBe(0);
  expect(floorHeight('F', 'T')).toBe(3.5);
  for (const floor of ['1', '6', '12'] as const)
    for (const block of ['A', 'B', 'C', 'D', 'E'] as const)
      expect(floorHeight('F', floor) - floorHeight(block, floor)).toBe(1.75);
  const tallest = Math.max(...geometry.parts.map(({ height }) => height));
  expect(floorHeight('F', '12')).toBeLessThan(tallest);
});

it('puts the mark of a place on its roof, and a tap there finds the place', () => {
  for (const { id } of atlas.blocks) {
    const place = placeOf(`bloco-${id.toLowerCase()}`);
    const at = roofPoint(atlas, place.point);
    expect(at[1]).toBeLessThan(mapPoint(place.point)[1] - 15);
    expect([id, buildingAt(geometry, at)]).toEqual([id, `bloco-${id}`]);
  }
  for (const id of ['haroldinho', 'capela', 'teatro-odylo', 'trem'])
    expect([
      id,
      buildingAt(geometry, roofPoint(atlas, placeOf(id).point)),
    ]).toEqual([id, id]);
  // um portão fica no chão
  const gate = placeOf('portao-sfx');
  expect(roofPoint(atlas, gate.point)).toEqual(mapPoint(gate.point));
});

it('keeps the paths inside the campus apart from the footbridges', () => {
  const starts = (d: string) =>
    [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]): Point => [
      Number(x),
      Number(y),
    ]);
  const campus = atlas.campus.map(mapPoint);
  const { paths, footbridges } = geometry.ground;
  expect(starts(paths).length).toBeGreaterThan(0);
  expect(starts(footbridges).length).toBeGreaterThan(0);
  expect(starts(paths).every(point => isInside(point, campus))).toBe(true);
  expect(starts(footbridges).some(point => isInside(point, campus))).toBe(
    false,
  );
});
