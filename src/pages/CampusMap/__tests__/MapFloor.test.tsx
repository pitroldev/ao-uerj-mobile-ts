import React from 'react';
import { processColor } from 'react-native';
import Svg from 'react-native-svg';
import { screen } from '@testing-library/react-native';
import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import type {
  Bounds,
  Floor,
  Point,
} from '@root/modules/campus-map/domain/types';
import { MapRegion, MapUnit } from '@features/CampusMap/mapRaster';
import { renderWithProviders } from '@root/test-utils/render';
import { darkTheme } from '@root/themes/dark';
import { lightTheme } from '@root/themes/light';
import { floorDrawing, roomsNumbered } from '../floorGeometry';
import { FloorPlan, RouteLine, type FloorRooms } from '../MapFloor';
import { drawn } from './onScreen';

const atlas = bundledCampusMap.read();
const labelOf = (code: string, block: string, floor: Floor) =>
  floorDrawing(atlas, floor).marks.find(
    mark => mark.code === code && mark.block === block,
  )!.label;
const around = ([x, y]: Point, reach: number): Bounds => [
  x - reach,
  y - reach,
  x + reach,
  y + reach,
];

const draw = (
  children: React.ReactNode,
  {
    unit = 0.12,
    region,
    theme,
  }: { unit?: number; region: Bounds | null; theme?: 'light' | 'dark' },
) =>
  renderWithProviders(
    <Svg testID="plan">
      <MapUnit.Provider value={unit}>
        <MapRegion.Provider value={region}>{children}</MapRegion.Provider>
      </MapUnit.Provider>
    </Svg>,
    { theme },
  );
const plan = (floor: Floor, rooms?: FloorRooms) => (
  <FloorPlan drawing={floorDrawing(atlas, floor)} rooms={rooms} />
);
const texts = (type = 'RNSVGTSpan') =>
  drawn(screen.getByTestId('plan'), type).flatMap(({ props }) =>
    typeof props.content === 'string' ? [props.content] : [],
  );

it('writes only the numbers around what is on the screen', async () => {
  await draw(plan('6'), { region: around(labelOf('6019', 'B', '6'), 14) });
  expect(texts()).toEqual(expect.arrayContaining(['6015', '6019', '6023']));
  expect(texts()).not.toContain('6001');
  // o mesmo número existe nos outros blocos: aqui, só o do B
  expect(texts().filter(text => text === '6019')).toHaveLength(1);
});

it('leaves the numbers out when they would not be readable', async () => {
  await draw(plan('6'), {
    unit: 0.9,
    region: around(labelOf('6019', 'B', '6'), 400),
  });
  expect(texts()).toEqual([]);
});

it('has no text in the low resolution drawing', async () => {
  await draw(plan('6'), { region: null });
  expect(texts()).toEqual([]);
});

it.each([
  ['light', lightTheme],
  ['dark', darkTheme],
] as const)(
  'highlights the room in place of its number, in %s',
  async (name, theme) => {
    const chosen = roomsNumbered(atlas, '6019', '6').find(
      ({ block }) => block === 'B',
    )!;
    await draw(plan('6', { chosen }), {
      region: around(labelOf('6019', 'B', '6'), 14),
      theme: name,
    });
    // a placa por cima do mapa já diz o número
    expect(texts()).not.toContain('6019');
    expect(texts()).toContain('6023');
    expect(
      drawn(screen.getByTestId('plan'), 'RNSVGPath').map(
        ({ props }) => props.fill,
      ),
    ).toContainEqual({ type: 0, payload: processColor(theme.colors.fill) });
  },
);

it('shows every room the number can be while the block is missing', async () => {
  const candidates = roomsNumbered(atlas, '6019', '6');
  expect(candidates.length).toBeGreaterThan(3);
  await draw(plan('6', { candidates }), {
    region: around(labelOf('6019', 'B', '6'), 400),
  });
  expect(texts()).not.toContain('6019');
  expect(texts()).toContain('6023');
});

it('marks a place to look for when the step has no way to follow', async () => {
  await draw(<RouteLine points={[[10, 10]]} />, { region: null });
  const root = screen.getByTestId('plan');
  expect(drawn(root, 'RNSVGCircle')).toHaveLength(1);
  expect(drawn(root, 'RNSVGPath')).toHaveLength(0);
});
