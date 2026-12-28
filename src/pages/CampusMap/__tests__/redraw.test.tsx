import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderWithProviders } from '@root/test-utils/render';
import { CampusMap } from '@root/modules/campus-map/application/CampusMap';
import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import { MapScreen } from '../CampusMap';
import { panSession } from './mapGestures';
import { drawn, measureMap } from './onScreen';

// O que o mapa deixa de refazer. Cada view do SVG é uma view nativa, e
// qualquer mudança nela rasteriza o desenho inteiro de novo: o que conta é
// não desmontar e não tocar no que não mudou.

const mockService = new CampusMap(bundledCampusMap);
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => ({ campusMap: mockService }),
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: jest.fn(),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@features/CampusNow/CampusContext', () => ({
  useCurrentCampus: () => null,
}));

const CAMPUS = 'Mapa do campus Maracanã, com os prédios, os portões e as ruas';
const drawing = (label: string | RegExp = CAMPUS) =>
  screen.getByLabelText(label, { includeHiddenElements: true });
/** As props de cada caminho do desenho: as mesmas, por identidade. */
const pathsOf = (label?: string | RegExp) =>
  drawn(drawing(label), 'RNSVGPath').map(({ props }) => props);
function expectSame(before: unknown[], after: unknown[]) {
  expect(after).toHaveLength(before.length);
  after.forEach((props, index) => expect(props).toBe(before[index]));
}
/** O grupo que põe o campus inteiro no lugar. */
const world = () =>
  drawn(drawing(), 'RNSVGGroup').find(
    group => group.props.matrix && drawn(group, 'RNSVGPath').length > 40,
  )!;
/** Um arraste de tantos dp, em 20 quadros. */
const drag = (x: number, y: number) =>
  act(() => {
    const pan = panSession(
      screen.getByTestId('mock-gesture-detector').props.gesture,
    );
    pan.start();
    for (let frame = 0; frame < 20; frame += 1)
      pan.move({ changeX: x / 20, changeY: y / 20, numberOfPointers: 1 });
    pan.finish();
  });

it('draws the campus once, after its area is measured', async () => {
  await renderWithProviders(<MapScreen />);
  // antes da medida, só a busca (um palpite de tamanho montava e rasterizava
  // o mapa duas vezes)
  expect(screen.queryByLabelText(CAMPUS)).toBeNull();
  expect(screen.getByLabelText('Buscar sala ou lugar')).toBeVisible();
  await measureMap('campus-map', 412, 700);
  const first = drawing(),
    paths = pathsOf();
  // a mesma medida de novo não refaz nada
  await measureMap('campus-map', 412, 700.2);
  expectSame(paths, pathsOf());
  // outra medida atualiza o desenho no lugar
  await measureMap('campus-map', 412, 560);
  expect(drawing()).toBe(first);
});

it('keeps the drawing mounted when a place on it is chosen', async () => {
  await renderWithProviders(<MapScreen />);
  await measureMap('campus-map');
  const first = drawing(),
    before = world().props.matrix;
  await fireEvent.press(screen.getByLabelText('No mapa: Ponto UERJ'));
  expect(screen.getByRole('header', { name: 'Ponto UERJ' })).toBeVisible();
  // o que se tocou já estava à vista: nem a câmera sai do lugar
  expect(drawing()).toBe(first);
  expect(world().props.matrix).toEqual(before);
  await fireEvent.press(screen.getByLabelText('Ver campus inteiro'));
  expect(drawing()).toBe(first);
});

it('does not redraw the map to open a sheet', async () => {
  await renderWithProviders(<MapScreen initialPlace="onibus-2035o00015c0" />);
  await measureMap('campus-map');
  const before = pathsOf();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Linhas e destinos' }),
  );
  expect(screen.getByLabelText('Linha 363, para Vila Valqueire')).toBeVisible();
  expectSame(before, pathsOf());
});

it('does not redraw the floor at each letter typed', async () => {
  const FLOOR = /^Planta do Pavilhão João Lyra Filho, 5º andar$/;
  await renderWithProviders(<MapScreen initialLocation="5116 F" />);
  await measureMap('campus-map');
  const before = pathsOf(FLOOR);
  for (const text of ['c', 'ca', 'cap'])
    await fireEvent.changeText(
      screen.getByLabelText('Buscar sala ou lugar'),
      text,
    );
  expect(screen.getByText('Capela Ecumênica')).toBeVisible();
  expectSame(before, pathsOf(FLOOR));
});

it('moves the campus by one transform, leaving the geometry as it is', async () => {
  await renderWithProviders(<MapScreen />);
  await measureMap('campus-map');
  const paths = pathsOf(),
    group = world(),
    matrix = group.props.matrix;

  // perto, o desenho tem margem: a GPU o leva, e nada nele muda
  await drag(40, 30);
  expect(world().props.matrix).toBe(matrix);
  expectSame(paths, pathsOf());

  // longe, ele é refeito mudando só a transformação do grupo
  await drag(-160, -90);
  expect(world()).toBe(group);
  expect(group.props.matrix).not.toEqual(matrix);
  expectSame(paths, pathsOf());
});
