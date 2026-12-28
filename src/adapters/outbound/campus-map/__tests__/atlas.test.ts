import source from '../../../../../scripts/campus-map/data/esquema-pavilhao.json';
import rooms from '../../../../../scripts/campus-map/data/salas-pavilhao.json';
import { CampusMap } from '@root/modules/campus-map/application/CampusMap';
import {
  frameCamera,
  isInside,
  mapPoint,
  zoomCamera,
} from '@root/modules/campus-map/domain/geometry';
import type { Point } from '@root/modules/campus-map/domain/types';
import { bundledCampusMap } from '../index';

const service = new CampusMap(bundledCampusMap);
const atlas = service.atlas;

it('retains the measured building dimensions and handedness', () => {
  expect(atlas.blocks.find(b => b.id === 'F')?.bounds).toEqual([
    0, 0, 228.62, 28.68,
  ]);
  const a = atlas.blocks.find(b => b.id === 'A')!;
  const e = atlas.blocks.find(b => b.id === 'E')!;
  expect(mapPoint(a.point)[0]).toBeGreaterThan(mapPoint(e.point)[0]);
  expect(mapPoint([0, 0])[1]).toBeGreaterThan(mapPoint(a.point)[1]);
  expect(atlas.north).toBe(26.04);
});

it('preserves all block outlines from the source, within the 1 mm rounding', () => {
  for (const block of source.blocos) {
    const shape = atlas.shapes.find(s => s.id === block.id)!;
    expect(shape).toBeDefined();
    for (const [x, y] of block.poligono.externo) {
      expect(
        shape.rings[0].some(p => Math.hypot(p[0] - x, p[1] - y) < 0.02),
      ).toBe(true);
    }
  }
});

it('uses an original schematic lake symbol inside the known courtyard', () => {
  const lake = source.agua.find(item => item.id === 'lago-dos-peixinhos')!;
  expect(lake.representacao).toBe('simbolo-esquematico');
  expect(lake).not.toHaveProperty('poligono');
  expect(lake).not.toHaveProperty('dimensoes');
  expect(lake.confianca).toContain('aproximada');

  const courtyard = source.patios.find(item => item.id === lake.patio)!;
  const ring = atlas.shapes.find(item => item.id === lake.id)!.rings[0];
  expect(ring).toHaveLength(8);
  const xs = courtyard.poligono.externo.map(point => point[0]);
  const ys = courtyard.poligono.externo.map(point => point[1]);
  const center = [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2,
  ];
  const radii = ring.map(point =>
    Math.hypot(point[0] - center[0], point[1] - center[1]),
  );
  // Equal radii and a convex octagon characterize a generic symbol, not the
  // removed shoreline. Keep it away from the courtyard's surrounding blocks.
  expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(0.002);
  for (const [x, y] of ring) {
    expect(x).toBeGreaterThan(39.8);
    expect(x).toBeLessThan(62.69);
    expect(y).toBeGreaterThan(28.68);
    expect(y).toBeLessThan(54.8);
  }
});

it('uses exactly the published rooms and door extents', () => {
  expect(atlas.officialRooms).toHaveLength(5);
  for (const room of atlas.officialRooms) {
    expect(room.bounds).toEqual(
      rooms.oficial_D9.salas.find(r => r.numero === room.code)?.r,
    );
    expect(room.door).toEqual(
      rooms.oficial_D9.portas.find(r => r.rotulo === room.code + 'D')?.r,
    );
    expect(
      service.roomPlan({
        kind: 'room',
        building: 'pjlf',
        code: room.code,
        floor: '9',
        block: 'D',
      }),
    ).toEqual(room);
  }
});

it('never invents a precise room for inferred or conflicting locations', () => {
  for (const input of [
    '6019 B',
    '6113 D',
    '6009 B',
    '7011 D',
    '2014 E',
    '11033 E',
    '9023 B',
  ]) {
    const location = service.locate(input);
    expect(location.kind).toBe('room');
    if (location.kind !== 'room') throw new Error('Expected a room location');
    expect(service.roomPlan(location)).toBeUndefined();
  }
});

it('finds libraries, aliases and categories offline', () => {
  expect(service.search('CTC/A')[0].room).toBe('6002');
  expect(service.search('restaurante')[0].id).toBe('ru');
  expect(service.search('joao lyra')[0].id).toBe('pjlf');
  expect(service.search('', 'portoes').map(p => p.name)).not.toContain(
    'Portão 2',
  );
  expect(service.search('sem-resultado')).toEqual([]);
  expect(
    atlas.places.every(p => p.sources.length && p.point.every(Number.isFinite)),
  ).toBe(true);
});

it('fits geometry at phone sizes without stretching it, and bounds zoom', () => {
  const outline = atlas.campus.map(mapPoint);
  for (const width of [320, 360, 390]) {
    const camera = frameCamera(outline, { width, height: 300 });
    expect(camera.width / camera.height).toBeCloseTo(width / 300);
    for (const point of outline) {
      expect(point[0]).toBeGreaterThanOrEqual(camera.x);
      expect(point[0]).toBeLessThanOrEqual(camera.x + camera.width);
      expect(point[1]).toBeGreaterThanOrEqual(camera.y);
      expect(point[1]).toBeLessThanOrEqual(camera.y + camera.height);
    }
    expect(zoomCamera(camera, 1000).width).toBe(18);
    expect(zoomCamera(camera, 0.001).width).toBe(1400);
  }
});

describe('the surroundings, from OpenStreetMap', () => {
  const lines = atlas.streets.flatMap(street => street.lines);
  /** Do ponto ao trecho mais perto de uma linha. */
  const away = ([x, y]: Point, line: readonly Point[]) =>
    Math.min(
      ...line.slice(1).map(([bx, by], i) => {
        const [ax, ay] = line[i];
        const t =
          ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) /
          ((bx - ax) ** 2 + (by - ay) ** 2 || 1);
        const at = Math.max(0, Math.min(1, t));
        return Math.hypot(ax + (bx - ax) * at - x, ay + (by - ay) * at - y);
      }),
    );

  it('goes well past the campus, the stations and the stops', () => {
    const [left, bottom, right, top] = atlas.extent;
    for (const [x, y] of [
      ...atlas.campus,
      ...atlas.places.map(place => place.point),
    ]) {
      expect(Math.min(x - left, right - x)).toBeGreaterThan(100);
      expect(Math.min(y - bottom, top - y)).toBeGreaterThan(100);
    }
  });

  it('draws nothing outside its window, within the 10 cm rounding', () => {
    const [left, bottom, right, top] = atlas.extent;
    for (const [x, y] of [...lines, ...atlas.rails].flat()) {
      expect(x).toBeGreaterThanOrEqual(left - 0.1);
      expect(x).toBeLessThanOrEqual(right + 0.1);
      expect(y).toBeGreaterThanOrEqual(bottom - 0.1);
      expect(y).toBeLessThanOrEqual(top + 0.1);
    }
  });

  it('writes each street name on a street', () => {
    expect(atlas.streetLabels.map(({ text }) => text)).toEqual(
      expect.arrayContaining([
        'R. São Francisco Xavier',
        'Av. Rei Pelé',
        'Radial Oeste',
        'Boulevard 28 de Setembro',
      ]),
    );
    for (const { text, point } of atlas.streetLabels)
      expect([
        text,
        Math.min(...lines.map(line => away(point, line))) < 12,
      ]).toEqual([text, true]);
  });

  it('has the station over the tracks, with its mark inside', () => {
    const train = atlas.places.find(({ id }) => id === 'trem')!;
    expect(isInside(train.point, atlas.station)).toBe(true);
    expect(
      atlas.rails.some(line => line.some(at => isInside(at, atlas.station))) ||
        atlas.rails.some(line => away(train.point, line) < 30),
    ).toBe(true);
  });
});

describe('bus stops near the gates (issue #26)', () => {
  const stops = atlas.places.filter(p => p.busStop);
  const gates = atlas.places.filter(p => p.category === 'portoes');
  const metres = (
    [lat1, lon1]: readonly number[],
    [lat2, lon2]: readonly number[],
  ) =>
    Math.hypot(
      (lat2 - lat1) * 111320,
      (lon2 - lon1) * 111320 * Math.cos((lat1 * Math.PI) / 180),
    );

  it('keeps the official stops by their SMTR code, near a gate, with the street', () => {
    expect(stops).toHaveLength(12);
    expect(new Set(stops.map(p => p.busStop!.code)).size).toBe(12);
    for (const stop of stops) {
      expect(stop.category).toBe('transporte');
      expect(stop.name).toMatch(/^Ponto /);
      const nearest = Math.min(
        ...gates.map(g => metres(stop.coordinate, g.coordinate)),
      );
      expect(nearest).toBeLessThan(250);
      expect(stop.subtitle).toMatch(
        /^(R\. São Francisco Xavier|Av\. Prof\. Manoel de Abreu|Boulevard 28 de Setembro) · perto do Portão \d$/,
      );
      expect(stop.sources.map(s => s.title).join(' ')).toContain('SMTR');
    }
    expect(stops.find(p => p.busStop!.code === '2035O00015C0')).toMatchObject({
      name: 'Ponto UERJ',
      subtitle: 'R. São Francisco Xavier · perto do Portão 5',
    });
    expect(stops.find(p => p.busStop!.code === '2036O00049S0')?.name).toBe(
      'Ponto Luiz de Matos · BRS 5, 6',
    );
  });

  it('lists each line once, with where it goes from there', () => {
    for (const stop of stops) {
      const codes = stop.busStop!.lines.map(l => l.code);
      expect(codes.length).toBeGreaterThan(0);
      expect(new Set(codes).size).toBe(codes.length);
      for (const line of stop.busStop!.lines)
        expect(line.to.length).toBeGreaterThan(0);
    }
    expect(atlas.transit.lines).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(atlas.transit.stops).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('finds the stops of a line by its number', () => {
    const found = service.search('711', 'transporte');
    expect(found.length).toBeGreaterThan(0);
    for (const stop of found)
      expect(stop.busStop?.lines.map(l => l.code)).toContain('711');
    expect(service.search('ponto onibus', 'transporte')).toHaveLength(12);
  });
});
