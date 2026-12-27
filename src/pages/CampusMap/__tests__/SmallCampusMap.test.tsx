import React from 'react';
import { Linking, StyleSheet, Text } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderWithProviders } from '@root/test-utils/render';
import { CampusMap } from '@root/modules/campus-map/application/CampusMap';
import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import { SmallCampusMap } from '../SmallCampusMap';
import { panSession } from './mapGestures';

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

const DRAWING = 'Campus São Gonçalo, norte para cima, ruas, prédios e portões';
const FFP = 'FFP04-09760';
type Options = { location?: string; theme?: 'light' | 'dark'; size?: number };

/** A tela com a área do desenho já medida. */
async function open({ location, theme, size = 390 }: Options = {}) {
  const view = await renderWithProviders(
    <SmallCampusMap
      campus="sao-goncalo"
      location={location}
      subjectId={FFP}
      campusChip={<Text>chip do campus</Text>}
    />,
    { theme },
  );
  await fireEvent(screen.getByTestId('small-campus-plot'), 'layout', {
    nativeEvent: { layout: { width: size, height: 430 } },
  });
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
/** Onde está o alvo de um lugar na área do desenho, em dp. */
const boxOf = (label: string) =>
  StyleSheet.flatten(screen.getByLabelText(label).props.style) as {
    left: number;
    top: number;
    width: number;
    height: number;
  };
const search = (text: string) =>
  fireEvent.changeText(screen.getByLabelText('Buscar sala ou lugar'), text);

it.each(['light', 'dark'] as const)(
  'shows the whole campus first, in %s',
  async theme => {
    await open({ theme });
    expect(title('Campus São Gonçalo')).toBeVisible();
    expect(
      screen.getByText('Rua Doutor Francisco Portela, 1470'),
    ).toBeVisible();
    expect(screen.getByLabelText(DRAWING)).toBeVisible();
    expect(screen.getByText('chip do campus')).toBeVisible();
    expect(screen.getByText('© OpenStreetMap')).toBeVisible();
    for (const name of PLACES)
      expect(
        screen.getByRole('button', { name: `No mapa: ${name}` }),
      ).toBeVisible();
    // nada escolhido, nenhum trajeto
    expect(screen.queryByRole('button', { name: 'Como chegar' })).toBeNull();
  },
);

it('opens the block of the class and the way to it', async () => {
  const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await open({ location: 'Sala 178' });
  expect(title('Sala 178')).toBeVisible();
  expect(screen.getByText('Térreo · Bloco A')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Como chegar' }));
  expect(link).toHaveBeenCalledWith(
    'https://www.google.com/maps/dir/?api=1&destination=-22.83247,-43.07262&travelmode=walking',
  );
  await fireEvent.press(screen.getByLabelText('Ver campus inteiro'));
  expect(title('Campus São Gonçalo')).toBeVisible();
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
  expect(title('Campus São Gonçalo')).toBeVisible();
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
    expect(title('Campus São Gonçalo')).toBeVisible();
  });
});

describe('the drawing', () => {
  it('opens a place by its mark and by its roof', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('No mapa: Biblioteca'));
    expect(title('Biblioteca')).toBeVisible();
    // os chips dão espaço ao desenho
    expect(screen.queryByText('chip do campus')).toBeNull();

    // o Bloco A é comprido e sobe para a direita: ainda no telhado, já fora
    // da letra
    const { left, top, width, height } = boxOf('No mapa: Bloco A');
    await fireEvent(screen.getByTestId('small-campus-buildings'), 'press', {
      nativeEvent: {
        locationX: left + width / 2 + 30,
        locationY: top + height / 2 - 9,
      },
    });
    expect(title('Bloco A')).toBeVisible();
  });

  it('keeps the choice when the tap falls on the ground', async () => {
    await open({ location: 'Sala 178' });
    await fireEvent(screen.getByTestId('small-campus-buildings'), 'press', {
      nativeEvent: { locationX: 1, locationY: 1 },
    });
    expect(title('Sala 178')).toBeVisible();
  });

  it('is not remounted by a choice, by the zoom or by dragging', async () => {
    await open();
    const drawing = screen.getByLabelText(DRAWING);
    await fireEvent.press(screen.getByLabelText('No mapa: Bloco C'));
    await fireEvent.press(screen.getByLabelText('Ampliar mapa'));
    await act(() => {
      const pan = panSession(
        screen.getByTestId('mock-gesture-detector').props.gesture,
      );
      pan.start();
      pan.move({ changeX: 30, changeY: 20, numberOfPointers: 1 });
      pan.finish();
    });
    await fireEvent.press(screen.getByLabelText('Reenquadrar mapa'));
    expect(screen.getByLabelText(DRAWING)).toBe(drawing);
  });

  it('never loses the campus, however far it is dragged', async () => {
    await open();
    for (const step of [2000, -2000]) {
      await act(() => {
        const pan = panSession(
          screen.getByTestId('mock-gesture-detector').props.gesture,
        );
        pan.start();
        pan.move({ changeX: step, changeY: step, numberOfPointers: 1 });
        pan.finish();
      });
      const seen = PLACES.filter(name => {
        const { left, top } = boxOf(`No mapa: ${name}`);
        return left > 0 && left < 390 && top > 0 && top < 430;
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
  expect(title('Campus São Gonçalo')).toBeVisible();
  // sem nada aberto, o Voltar sai do Mapa
  expect(mockBack.active).toBe(false);
});

it('says where the drawing and the rooms came from', async () => {
  const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await open();
  await fireEvent.press(screen.getByLabelText('Fontes do mapa'));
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
