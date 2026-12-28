import React from 'react';
import { Linking, Text } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderWithProviders } from '@root/test-utils/render';
import { CampusMap } from '@root/modules/campus-map/application/CampusMap';
import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import type { Floor } from '@root/modules/campus-map/domain/types';
import { roofPoint } from '@features/CampusMap/campusGeometry';
import { campusMarks } from '../campusMarks';
import { MapScreen } from '../CampusMap';
import { floorDrawing, floorPoint } from '../floorGeometry';
import { measureMap, onScreen, tapMap } from './onScreen';

const mockService = new CampusMap(bundledCampusMap);
let mockBack: { onBack: () => void; active: boolean };
let mockCampus: unknown = null;
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => ({ campusMap: mockService }),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@root/hooks/useBackHandler', () => ({
  useBackHandler: (onBack: () => void, active: boolean) => {
    mockBack = { onBack, active };
  },
}));
jest.mock('@features/CampusNow/CampusContext', () => ({
  useCurrentCampus: () => mockCampus,
}));
jest.mock('@features/CampusNow/WatchButton', () => ({
  WatchButton: () => null,
}));

const { atlas } = mockService;
type Props = React.ComponentProps<typeof MapScreen>;
/** A tela com a área do mapa já medida. */
async function open(props: Props = {}, theme?: 'light' | 'dark') {
  const view = await renderWithProviders(<MapScreen {...props} />, { theme });
  await measureMap('campus-map');
  return view;
}
const title = (name: string) => screen.getByRole('header', { name });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.press(button(name));
const plan = (floor: string) =>
  screen.getByLabelText(`Planta do Pavilhão João Lyra Filho, ${floor}`);
const CAMPUS = 'Mapa do campus Maracanã, com os prédios, os portões e as ruas';
const search = (text: string) =>
  fireEvent.changeText(screen.getByLabelText('Buscar sala ou lugar'), text);
const back = () => act(async () => mockBack.onBack());
const blockChip = (id: string) =>
  screen.getByRole('togglebutton', { name: `Selecionar Bloco ${id}` });
/** O número de uma sala, na planta de um andar. */
const roomAt = (code: string, block: string, floor: Floor) =>
  floorDrawing(atlas, floor).marks.find(
    mark => mark.code === code && mark.block === block,
  )!.label;

beforeEach(() => {
  mockCampus = null;
});

describe('the campus', () => {
  it.each(['light', 'dark'] as const)(
    'opens whole, with the gates, the stations and the search, in %s',
    async theme => {
      await open({ campusChip: <Text>chip do campus</Text> }, theme);
      expect(screen.getByLabelText(CAMPUS)).toBeVisible();
      expect(screen.getByText('chip do campus')).toBeVisible();
      for (const name of [
        'Portão 1',
        'Portão 5',
        'Metrô Maracanã',
        'Estação Maracanã · trens',
        'Bloco F',
      ])
        expect(button(`No mapa: ${name}`)).toBeVisible();
      expect(
        screen.getByText('IPP / Data.Rio · © OpenStreetMap'),
      ).toBeVisible();
      // nada escolhido: o Voltar sai do Mapa
      expect(screen.queryByRole('header')).toBeNull();
      expect(mockBack.active).toBe(false);
    },
  );

  it('opens a building by its mark and by its roof', async () => {
    await open();
    await press('No mapa: Teatro Odylo Costa Filho');
    expect(title('Teatro Odylo Costa Filho')).toBeVisible();
    // com um lugar aberto, os filtros dão espaço ao mapa
    expect(screen.queryByText('Bibliotecas')).toBeNull();

    const haroldinho = atlas.places.find(({ id }) => id === 'haroldinho')!;
    await tapMap(
      'campus-map',
      campusMarks(atlas, {}),
      roofPoint(atlas, haroldinho.point),
    );
    expect(title('Haroldinho')).toBeVisible();
    await press('Ver campus inteiro');
    expect(screen.queryByRole('header')).toBeNull();
  });

  it('gives the walking route from outside the pavilion', async () => {
    const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await open({ initialPlace: 'metro' });
    await press('Como chegar');
    expect(link).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/www\.google\.com\/maps\/dir\//),
    );
    link.mockRestore();
  });

  it('marks the places with a notice and tells it in the card', async () => {
    const notice = (
      id: string,
      kind: string,
      status: string,
      place: unknown,
    ) => ({
      id,
      campus: 'maracana',
      kind,
      status,
      place,
      confirmations: 1,
      createdAt: 0,
    });
    mockCampus = {
      now: 60_000,
      notices: [
        notice('1', 'ru', 'no_queue', { type: 'ru' }),
        notice('2', 'access', 'gate_closed', {
          type: 'gate',
          gate: 'portao-metro',
        }),
      ],
    };
    await open();
    expect(screen.getAllByLabelText(/, com aviso$/)).toHaveLength(2);
    expect(
      button('No mapa: Restaurante Universitário, com aviso'),
    ).toBeVisible();
    await press('No mapa: Portão 1, com aviso');
    expect(screen.getByText(/Confirmado/)).toBeVisible();
  });
});

describe('a room', () => {
  it('opens on its floor, with the way to it and a clean search', async () => {
    await open({ initialLocation: '6019 B' });
    expect(title('Sala 6019 B')).toBeVisible();
    expect(screen.getByText('6º andar · Bloco B')).toBeVisible();
    expect(
      screen.getByText('Posição pela numeração · confira a porta'),
    ).toBeVisible();
    expect(plan('6º andar')).toBeVisible();
    expect(button('6º andar')).toBeSelected();
    expect(button('Como chegar')).toBeVisible();
    expect(screen.getByLabelText('Buscar sala ou lugar')).toHaveProp(
      'value',
      '',
    );
  });

  it('asks for the missing block in the card and on the map', async () => {
    await open({ initialLocation: '6019' });
    expect(screen.getByText('6º andar · Escolha o bloco')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Como chegar' })).toBeNull();
    expect(blockChip('B')).toBeVisible();
    // no mapa, a placa em cada bloco que tem esse número
    await press('No mapa: Sala 6019 do Bloco D');
    expect(title('Sala 6019 D')).toBeVisible();
    // tocar na letra de outro bloco escolhe o bloco, e não a sala
    await press('No mapa: Bloco F');
    expect(title('Bloco F')).toBeVisible();
    expect(screen.getByText('6º andar')).toBeVisible();
  });

  it('takes the block from the card too', async () => {
    await open({ initialLocation: '6019' });
    await fireEvent.press(blockChip('B'));
    expect(title('Sala 6019 B')).toBeVisible();
    expect(button('Como chegar')).toBeVisible();
  });

  it('opens by a tap on the plan, moving the map only if it is hidden', async () => {
    await open({ initialLocation: '6019 B' });
    const marks = campusMarks(atlas, { floor: '6' });
    const before = onScreen(marks)([0, 0]);
    await tapMap('campus-map', marks, roomAt('6023', 'B', '6'));
    expect(title('Sala 6023 B')).toBeVisible();
    expect(onScreen(marks)([0, 0])).toEqual(before);
    // no corredor ou fora do prédio, a escolha fica
    await tapMap(
      'campus-map',
      marks,
      floorPoint(
        [atlas.blocks.find(({ id }) => id === 'B')!.point[0], 80],
        '6',
      ),
    );
    expect(title('Sala 6023 B')).toBeVisible();
    // atrás da coluna dos andares, a sala vem para a parte livre
    await tapMap('campus-map', marks, roomAt('6024', 'B', '6'));
    expect(title('Sala 6024 B')).toBeVisible();
    expect(onScreen(marks)([0, 0])[0]).toBeLessThan(before[0]);
    expect(onScreen(marks)([0, 0])[1]).toBeCloseTo(before[1]);
  });

  it('is found in the search before the places', async () => {
    await open();
    await search('9023 D');
    await fireEvent.press(screen.getByTestId('room-result'));
    expect(title('Sala 9023 D')).toBeVisible();
    expect(plan('9º andar')).toBeVisible();
  });
});

describe('the floors', () => {
  it('open from the campus and change without leaving the place', async () => {
    await open();
    await press('Andares');
    expect(title('Térreo')).toBeVisible();
    expect(
      screen.getByText(
        'Toque numa sala do Bloco F para ver o caminho até ela.',
      ),
    ).toBeVisible();
    const marks = campusMarks(atlas, { floor: 'T' });
    const before = onScreen(marks)([100, 0]);
    await press('8º andar');
    expect(title('8º andar')).toBeVisible();
    expect(plan('8º andar')).toBeVisible();
    const [x] = onScreen(campusMarks(atlas, { floor: '8' }))([100, 0]);
    expect(x).toBeCloseTo(before[0]);
    // sem sala nem bloco, não há aonde ir
    expect(screen.queryByRole('button', { name: 'Como chegar' })).toBeNull();
  });

  it('drop the room but keep the block it is in', async () => {
    await open({ initialLocation: '9023 D' });
    await press('8º andar');
    expect(screen.queryByText('Sala 9023 D')).toBeNull();
    expect(title('Bloco D')).toBeVisible();
    expect(screen.getByText('8º andar')).toBeVisible();
  });

  it('open from the pavilion, still closed', async () => {
    await open({ initialPlace: 'pjlf' });
    expect(
      screen.getByText('Escolha um andar para ver as salas.'),
    ).toBeVisible();
    expect(screen.getByLabelText(CAMPUS)).toBeVisible();
    await press('Semienterrado');
    expect(plan('Semienterrado')).toBeVisible();
  });
});

describe('the way to a room', () => {
  it('goes step by step, with the map following it', async () => {
    await open({ initialLocation: '6019 B' });
    await press('Como chegar');
    expect(
      screen.getByText('Entre pelo Portão 1, na Av. Rei Pelé.'),
    ).toBeVisible();
    // o primeiro passo é do lado de fora: o Pavilhão aparece fechado
    expect(screen.getByLabelText(CAMPUS)).toBeVisible();
    expect(screen.queryByLabelText('Buscar sala ou lugar')).toBeNull();
    const total = mockService.orientation(
      { kind: 'room', building: 'pjlf', code: '6019', block: 'B', floor: '6' },
      'metro',
    )!.steps.length;
    for (let step = 2; step <= total; step += 1) {
      await press('Próximo');
      expect(screen.getByLabelText(`Passo ${step} de ${total}`)).toBeVisible();
    }
    // no voo, o desenho de onde a câmera saiu ainda está ali
    await waitFor(() => expect(plan('6º andar')).toBeVisible());
    expect(screen.queryByRole('button', { name: 'Próximo' })).toBeNull();
    await press('Passo anterior');
    await press('Próximo');
    await press('Pronto');
    expect(title('Sala 6019 B')).toBeVisible();
    expect(button('Como chegar')).toBeVisible();
  });

  it('starts at the gate the student picks', async () => {
    await open({ initialLocation: '6019 B' });
    await press('Como chegar');
    await fireEvent.press(screen.getByRole('tab', { name: 'Portão 5' }));
    expect(
      screen.getByText('Entre pelo Portão 5, na São Francisco Xavier, 524.'),
    ).toBeVisible();
    expect(
      screen.queryByText('Entre pelo Portão 1, na Av. Rei Pelé.'),
    ).toBeNull();
  });

  it('goes back one thing at a time: the way, the search, the choice', async () => {
    await open({ initialLocation: '6019 B' });
    await press('Como chegar');
    await press('Próximo');
    await back();
    expect(button('Como chegar')).toBeVisible();
    await search('capela');
    await back();
    expect(title('Sala 6019 B')).toBeVisible();
    await back();
    expect(screen.queryByRole('header')).toBeNull();
    expect(mockBack.active).toBe(false);
  });
});

describe('the search', () => {
  it('finds a library and keeps its name on the way', async () => {
    await open();
    await search('CTC/A');
    await fireEvent.press(screen.getByText('Biblioteca CTC/A'));
    expect(title('Biblioteca CTC/A')).toBeVisible();
    expect(screen.getByText('6º andar · Bloco C · Sala 6002')).toBeVisible();
    await press('Como chegar');
    expect(screen.getByText('Até Biblioteca CTC/A')).toBeVisible();
  });

  it('covers the map with the places of a filter', async () => {
    await open();
    await fireEvent.press(screen.getByText('Transporte'));
    expect(screen.getByText('Ponto Felipe Camarão · BRS 5, 6')).toBeVisible();
    expect(screen.getByText('Metrô Maracanã')).toBeVisible();
    await press('Voltar ao mapa');
    expect(screen.queryByText('Ponto Felipe Camarão · BRS 5, 6')).toBeNull();
  });

  it.each(['light', 'dark'] as const)(
    'explains the virtual and missing locations, in %s',
    async theme => {
      await open({ initialLocation: 'AVA' }, theme);
      expect(
        screen.getByText('Aula virtual · não há local físico.'),
      ).toBeVisible();
      await search('Não informado');
      expect(
        screen.getByText('O local da aula não foi informado.'),
      ).toBeVisible();
    },
  );
});

describe('a class with more than one place', () => {
  // como o portal escreve na grade em curso (17/11/2026)
  const circuits =
    'Sala 5.098/F         (Pav. João Lira Filho) / LEE 09               (Pav. João Lira Filho)';

  it('opens the first place and switches to the others', async () => {
    await open({ initialLocation: circuits });
    expect(title('Sala 5098 F')).toBeVisible();
    expect(screen.getByText('5º andar · Bloco F')).toBeVisible();
    expect(
      screen.getByRole('togglebutton', { name: 'Sala 5098 F' }),
    ).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ checked: true }),
    );
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'LEE 09' }));
    // cada LEE é uma sala: a posição sai da ordem dos laboratórios
    expect(title('LEE 09')).toBeVisible();
    expect(screen.getByText('5º andar · Bloco F')).toBeVisible();
    expect(
      screen.getByText('Pela ordem dos LEE (o 1 é a 5116) · confira a porta.'),
    ).toBeVisible();
  });

  it('finds a lab typed in the search', async () => {
    await open();
    await search('LEE 13');
    expect(
      screen.getByText(
        'Laboratórios de Engenharia Elétrica (LEE) · 5º andar · Bloco F · Sala 5116',
      ),
    ).toBeVisible();
    await fireEvent.press(screen.getByTestId('room-result'));
    expect(title('LEE 13')).toBeVisible();
  });
});

describe('a class place without the exact room', () => {
  it('takes a Law room to the 7th floor and asks to check the signs', async () => {
    await open({
      initialLocation:
        'DIR01 (Pav. João Lira Filho) / DIR02 (Pav. João Lira Filho)',
    });
    expect(title('DIR01')).toBeVisible();
    expect(screen.getByText('7º andar · Bloco F')).toBeVisible();
    expect(
      screen.getByText('A sala exata não vem no portal: confira no andar.'),
    ).toBeVisible();
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'DIR02' }));
    expect(title('DIR02')).toBeVisible();
  });

  it('opens a place outside the pavilion by its name', async () => {
    await open({ initialLocation: 'COART 3 (Prédio não definido)' });
    expect(title('Coordenadoria de Artes (COART)')).toBeVisible();
    expect(screen.getByText('2º andar · Centro Cultural')).toBeVisible();
    // fora do Pavilhão não há andares para abrir
    expect(screen.queryByLabelText('Andares')).toBeNull();
  });
});

describe('bus stops (issue #26)', () => {
  it('shows the lines of a stop and where each one goes', async () => {
    await open();
    await press('No mapa: Ponto UERJ');
    expect(title('Ponto UERJ')).toBeVisible();
    expect(
      screen.getByText('R. São Francisco Xavier · perto do Portão 5'),
    ).toBeVisible();
    expect(screen.getByLabelText(/^Linhas: 239, 363, /)).toBeVisible();
    expect(screen.getByText('+7')).toBeVisible();
    await press('Linhas e destinos');
    expect(
      screen.getByLabelText('Linha 363, para Vila Valqueire'),
    ).toBeVisible();
    expect(
      screen.getByText(/^Linhas da Prefeitura do Rio \(SMTR\) de 03\/06\/2026/),
    ).toBeVisible();
    expect(button('Como chegar a pé')).toBeVisible();
  });
});

it('says where the map came from and what it does not promise', async () => {
  const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await open();
  await press('Fontes e precisão do mapa');
  expect(
    screen.getByText(/^Mapa salvo no app · \d\d\/\d\d\/\d{4}$/),
  ).toBeVisible();
  expect(screen.getByText(/O número em cinza é de uma sala/)).toBeVisible();
  await fireEvent.press(
    screen.getByText('© contribuidores do OpenStreetMap · ODbL'),
  );
  expect(link).toHaveBeenCalledWith('https://www.openstreetmap.org/copyright');
  link.mockRestore();
});
