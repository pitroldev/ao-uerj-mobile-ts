import React from 'react';
import { Linking, Text } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderWithProviders } from '@root/test-utils/render';
import { CampusMap } from '@root/modules/campus-map/application/CampusMap';
import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import type { Point } from '@root/modules/campus-map/domain/types';
import { lift } from '@features/CampusMap/relief';
import { smallCampusGeometry, smallCampusMarks } from '../smallCampusGeometry';
import { SmallCampusMap } from '../SmallCampusMap';
import { panSession } from './mapGestures';
import { measureMap, spotOf, tapMap } from './onScreen';

const mockService = new CampusMap(bundledCampusMap);
let mockBack: { onBack: () => void; active: boolean };
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => ({ campusMap: mockService }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@root/hooks/useBackHandler', () => ({
  useBackHandler: (onBack: () => void, active: boolean) => {
    mockBack = { onBack, active };
  },
}));

const atlas = mockService.small('sao-goncalo');
const MAP = 'small-campus-map';
const DRAWING = 'Mapa do campus São Gonçalo, com o norte para cima';
const FFP = 'FFP04-09760';
const SIZE = { width: 390, height: 700 };

/** A tela com a área do mapa já medida. */
async function open({
  location,
  theme,
}: { location?: string; theme?: 'light' | 'dark' } = {}) {
  const view = await renderWithProviders(
    <SmallCampusMap
      campus="sao-goncalo"
      location={location}
      subjectId={FFP}
      campusChip={<Text>chip do campus</Text>}
    />,
    { theme },
  );
  await measureMap(MAP, SIZE.width, SIZE.height);
  return view;
}
const PLACES = [
  'Bloco A',
  'Bloco B',
  'Bloco C',
  'Biblioteca',
  'Auditório',
  'NUPEC',
];
const title = (name: string) => screen.getByRole('header', { name });
/** O campus inteiro, sem nada escolhido. */
const expectWhole = () => {
  expect(screen.queryByRole('header')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Como chegar' })).toBeNull();
  expect(screen.getByText('chip do campus')).toBeVisible();
};
const search = (text: string) =>
  fireEvent.changeText(screen.getByLabelText('Buscar sala ou lugar'), text);
const drag = (x: number, y: number) =>
  act(() => {
    const pan = panSession(
      screen.getByTestId('mock-gesture-detector').props.gesture,
    );
    pan.start();
    pan.move({ changeX: x, changeY: y, numberOfPointers: 1 });
    pan.finish();
  });

it.each(['light', 'dark'] as const)(
  'shows the whole campus first, in %s',
  async theme => {
    await open({ theme });
    expectWhole();
    expect(screen.getByLabelText(DRAWING)).toBeVisible();
    expect(screen.getByText('© OpenStreetMap')).toBeVisible();
    for (const name of PLACES)
      expect(
        screen.getByRole('button', { name: `No mapa: ${name}` }),
      ).toBeVisible();
  },
);

it('opens the block of the class and the way to it', async () => {
  const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await open({ location: 'Sala 178' });
  expect(title('Sala 178')).toBeVisible();
  expect(screen.getByText('Térreo · Bloco A')).toBeVisible();
  expect(screen.getByLabelText('No mapa: Bloco A')).toBeSelected();
  await fireEvent.press(screen.getByRole('button', { name: 'Como chegar' }));
  expect(link).toHaveBeenCalledWith(
    'https://www.google.com/maps/dir/?api=1&destination=-22.83247,-43.07262&travelmode=walking',
  );
  await fireEvent.press(screen.getByLabelText('Ver campus inteiro'));
  expectWhole();
  link.mockRestore();
});

it('shows a place by its own name when the class is there', async () => {
  await open({ location: 'Auditório' });
  expect(title('Auditório')).toBeVisible();
  expect(screen.getByText('2 andares')).toBeVisible();
});

it('switches between the rooms of a class', async () => {
  await open({ location: 'Sala 178 (FFP) / Sala 12 (FFP) / Sala 509 (FFP)' });
  // a 12 fica de fora: ninguém disse o bloco dela
  expect(screen.queryByText('Sala 12')).toBeNull();
  expect(title('Sala 178')).toBeVisible();
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Sala 509' }));
  expect(title('Sala 509')).toBeVisible();
  expect(screen.getByText('Bloco C')).toBeVisible();
});

it('stays on the whole campus for a room with no known block', async () => {
  await open({ location: 'Sala 12' });
  expectWhole();
});

describe('searching', () => {
  it('finds a room before the places', async () => {
    await open();
    await search('178');
    expect(screen.getByText('Térreo · Bloco A')).toBeVisible();
    await fireEvent.press(screen.getByText('Sala 178'));
    expect(title('Sala 178')).toBeVisible();
    expect(screen.getByLabelText('Buscar sala ou lugar')).toHaveProp(
      'value',
      '',
    );
  });

  it('opens the only result with the search key', async () => {
    await open();
    await search('nupec');
    await fireEvent(
      screen.getByLabelText('Buscar sala ou lugar'),
      'submitEditing',
    );
    expect(title('NUPEC')).toBeVisible();
  });

  it('says why a room is missing', async () => {
    await open();
    await search('412');
    expect(
      screen.getByText('O mapa ainda não tem esta sala. Procure pelo bloco.'),
    ).toBeVisible();
    await search('piscina');
    expect(
      screen.getByText('Nenhum lugar encontrado. Tente o nome ou a sala.'),
    ).toBeVisible();
  });

  it('lists a kind of place by its chip', async () => {
    await open();
    await fireEvent.press(
      screen.getByRole('togglebutton', { name: 'Portões' }),
    );
    // dois portões com o mesmo nome: o vizinho diz qual é qual
    expect(screen.getAllByText('Portão')).toHaveLength(2);
    expect(
      screen.getByText('Rua Doutor Francisco Portela · perto do Auditório'),
    ).toBeVisible();
    await fireEvent.press(
      screen.getByRole('togglebutton', { name: 'Transporte' }),
    );
    expect(screen.queryByText('Portão')).toBeNull();
    expect(screen.getByText('Ponto da Rua Jaime Figueiredo')).toBeVisible();
    await fireEvent.press(screen.getByLabelText('Voltar ao mapa'));
    expectWhole();
  });
});

describe('the drawing', () => {
  it('opens a place by its mark and by its roof', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('No mapa: Biblioteca'));
    expect(title('Biblioteca')).toBeVisible();
    // os chips dão espaço ao desenho
    expect(screen.queryByText('chip do campus')).toBeNull();

    // perto de um canto do telhado, longe da letra
    const { ring, height } = smallCampusGeometry(atlas).solids.find(
      ({ id }) => id === 'ffp-bloco-a',
    )!;
    const mean = (axis: 0 | 1) =>
      ring.reduce((sum, corner) => sum + corner[axis], 0) / ring.length;
    const near: Point = [
      ring[0][0] * 0.8 + mean(0) * 0.2,
      ring[0][1] * 0.8 + mean(1) * 0.2,
    ];
    await tapMap(MAP, smallCampusMarks(atlas), lift(near, height));
    expect(title('Bloco A')).toBeVisible();
  });

  it('keeps the choice when the tap falls on the ground', async () => {
    await open({ location: 'Sala 178' });
    await fireEvent(screen.getByTestId(`${MAP}-ground`), 'press', {
      nativeEvent: { locationX: 1, locationY: 1 },
    });
    expect(title('Sala 178')).toBeVisible();
  });

  it('is not remounted by a choice on it or by dragging', async () => {
    await open();
    const drawing = screen.getByLabelText(DRAWING);
    await fireEvent.press(screen.getByLabelText('No mapa: Bloco C'));
    await drag(30, 20);
    expect(screen.getByLabelText(DRAWING)).toBe(drawing);
    await drag(-200, 90);
    expect(screen.getByLabelText(DRAWING)).toBe(drawing);
  });

  it('never loses the campus, however far it is dragged', async () => {
    await open();
    for (const step of [2000, -2000]) {
      await drag(step, step);
      const seen = smallCampusMarks(atlas).filter(mark => {
        const [x, y] = spotOf(mark) ?? [-1, -1];
        return x > 0 && x < SIZE.width && y > 0 && y < SIZE.height;
      });
      expect(seen).not.toEqual([]);
    }
  });
});

it('goes back from the search to the map, and then to the whole campus', async () => {
  await open({ location: 'Sala 178' });
  await search('aud');
  expect(mockBack.active).toBe(true);
  await act(async () => mockBack.onBack());
  expect(title('Sala 178')).toBeVisible();
  await act(async () => mockBack.onBack());
  expectWhole();
  // sem nada aberto, o Voltar sai do Mapa
  expect(mockBack.active).toBe(false);
});

it('says where the drawing and the rooms came from', async () => {
  const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await open();
  await fireEvent.press(screen.getByLabelText('Fontes e precisão do mapa'));
  expect(
    screen.getByText(/^Mapa salvo no app · \d\d\/\d\d\/\d{4}$/),
  ).toBeVisible();
  await fireEvent.press(
    screen.getByText('© contribuidores do OpenStreetMap · ODbL'),
  );
  expect(link).toHaveBeenCalledWith(
    'https://www.openstreetmap.org/relation/3519795',
  );
  expect(screen.getByText('FFP · salas 178, 180 e 181')).toBeVisible();
  link.mockRestore();
});
