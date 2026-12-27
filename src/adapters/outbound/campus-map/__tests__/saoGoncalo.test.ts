import { CampusMap } from '@root/modules/campus-map/application/CampusMap';
import { isInside } from '@root/modules/campus-map/domain/geometry';
import { SAO_GONCALO_ROOMS } from '@root/modules/campus-map/domain/saoGoncalo';
import { bundledCampusMap } from '../index';

const service = new CampusMap(bundledCampusMap);
const atlas = service.small('sao-goncalo');
const placeOf = (id: string) => atlas.places.find(place => place.id === id);

it('reads the atlas once, apart from the one of Maracanã', () => {
  expect(service.small('sao-goncalo')).toBe(atlas);
  expect(atlas.campus).toBe('sao-goncalo');
  expect(atlas.version).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

it('puts each building mark inside its own building', () => {
  const buildings = atlas.places.filter(({ category }) =>
    ['predios', 'bibliotecas'].includes(category),
  );
  expect(buildings.map(({ name }) => name)).toEqual([
    'Bloco A',
    'Bloco B',
    'Bloco C',
    'Biblioteca',
    'Auditório',
    'NUPEC',
  ]);
  for (const { id, point } of buildings) {
    const inside = atlas.buildings.filter(({ ring }) => isInside(point, ring));
    expect(inside.map(building => building.id)).toEqual([id]);
    expect(isInside(point, atlas.outline)).toBe(true);
  }
});

it('keeps the bus stops out of the campus, on a street', () => {
  const stops = atlas.places.filter(
    ({ category }) => category === 'transporte',
  );
  expect(stops).toHaveLength(2);
  for (const { point, name } of stops) {
    expect(isInside(point, atlas.outline)).toBe(false);
    expect(name).toMatch(/^Ponto da Rua /);
  }
});

it('tells the two gates apart by what is next to them', () => {
  const gates = atlas.places.filter(({ category }) => category === 'portoes');
  expect(gates.map(({ subtitle }) => subtitle)).toEqual([
    'Rua Doutor Francisco Portela · perto do Auditório',
    'Rua Doutor Francisco Portela · perto do estacionamento',
  ]);
});

it('opens the route at the same spot the drawing shows', () => {
  // metros a partir da origem do atlas, com x para leste e y para o sul
  const origin = [-22.8328, -43.0726];
  for (const { point, coordinate } of atlas.places) {
    const east =
      (coordinate[1] - origin[1]) *
      111195 *
      Math.cos((origin[0] * Math.PI) / 180);
    const south = (origin[0] - coordinate[0]) * 111195;
    expect(Math.hypot(point[0] - east, point[1] - south)).toBeLessThan(1);
  }
});

it('shows every room with a known building', () => {
  for (const { place, label } of SAO_GONCALO_ROOMS)
    expect(label.endsWith(placeOf(place)!.name)).toBe(true);
});
