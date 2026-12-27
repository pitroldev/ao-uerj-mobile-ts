import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { CampusMap } from '@root/modules/campus-map/application/CampusMap';
import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import { CampusMapPage } from '../CampusMapPage';

type Params = { location?: string; subjectId?: string; place?: string };
const mockService = new CampusMap(bundledCampusMap);
const mockRead = jest.fn();
let mockAccount: { scope: string } | null;
let mockParams: Params | undefined;
/** O que a página faz a cada volta à tela. */
let mockFocus: () => void;

jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => ({
    campusMap: mockService,
    preferences: { read: mockRead },
  }),
  useIdentity: () => ({ account: mockAccount }),
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect: () => void) => {
    mockFocus = effect;
  },
  useRoute: () => ({ params: mockParams }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@root/hooks/useBackHandler', () => ({ useBackHandler: jest.fn() }));
// os avisos do Agora no campus têm testes próprios
jest.mock('@features/CampusNow/CampusContext', () => ({
  CampusContext: ({ children }: { children: React.ReactNode }) => children,
  useCurrentCampus: () => null,
}));

const FFP = 'FFP04-09760';

beforeEach(() => {
  mockAccount = { scope: 's' };
  mockRead.mockReset();
});

/** A tela de quem já tem o campus salvo. */
function open(campus: string, params?: Params) {
  mockParams = params;
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(['campus', 's'], { campus, declined: [] });
  return renderWithProviders(<CampusMapPage />, { queryClient });
}
const title = (name: string) => screen.getByRole('header', { name });

it.each([
  ['sao-goncalo', 'Campus São Gonçalo'],
  ['maracana', 'Campus Maracanã'],
  // sem mapa de lá, o do Maracanã
  ['resende', 'Campus Maracanã'],
])("opens on the student's campus: %s", async (campus, name) => {
  await open(campus);
  expect(title(name)).toBeVisible();
});

it('waits for the saved campus instead of flashing the other map', async () => {
  let answer = (_: unknown) => {};
  mockRead.mockReturnValue(new Promise(resolve => (answer = resolve)));
  mockParams = undefined;
  await renderWithProviders(<CampusMapPage />, {
    queryClient: createTestQueryClient(),
  });
  expect(screen.queryByRole('header')).toBeNull();
  await act(async () => answer({ campus: 'sao-goncalo', declined: [] }));
  expect(
    await screen.findByRole('header', { name: 'Campus São Gonçalo' }),
  ).toBeVisible();
});

it('opens at once on Maracanã for who has not signed in', async () => {
  mockAccount = null;
  await open('sao-goncalo');
  expect(title('Campus Maracanã')).toBeVisible();
  expect(mockRead).not.toHaveBeenCalled();
});

describe('a class or a place asked for', () => {
  it('opens on the campus of the class, not of the student', async () => {
    await open('maracana', { location: 'Sala 178', subjectId: FFP });
    expect(title('Sala 178')).toBeVisible();
    expect(screen.getByText('Térreo · Bloco A')).toBeVisible();
  });

  it('opens the class at Maracanã of who studies at São Gonçalo', async () => {
    await open('sao-goncalo', {
      location: 'Sala 6019 B (Pav. João Lira Filho)',
      subjectId: FFP,
    });
    expect(title('Sala 6019 B')).toBeVisible();
  });

  it('opens a meeting point, always at Maracanã', async () => {
    await open('sao-goncalo', { place: 'portao-metro' });
    expect(title('Portão 1')).toBeVisible();
  });

  it('honors new parameters after exploring a library floor', async () => {
    const view = await open('maracana', { location: '6019 B' });
    await fireEvent.changeText(
      screen.getByLabelText('Buscar sala ou lugar'),
      'CTC/A',
    );
    await fireEvent.press(screen.getByText('Biblioteca CTC/A'));
    await fireEvent.press(screen.getByRole('tab', { name: 'Andar' }));
    expect(screen.getByText('6º andar · Bloco C · Sala 6002')).toBeVisible();

    mockParams = { location: '9023 D' };
    await view.rerender(<CampusMapPage />);
    expect(screen.getByText('Sala 9023 D')).toBeVisible();
    expect(screen.getByText('9º andar · Bloco D')).toBeVisible();
    expect(screen.queryByText('Biblioteca CTC/A')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Campus' })).toBeSelected();
  });
});

describe('the campus chip', () => {
  const change = async (name: string) => {
    await fireEvent.press(screen.getByRole('button', { name: /^Campus: / }));
    await fireEvent.press(screen.getByRole('radio', { name }));
  };

  it('goes to the other campus and back', async () => {
    await open('sao-goncalo');
    await change('Maracanã');
    expect(title('Campus Maracanã')).toBeVisible();
    await change('São Gonçalo');
    expect(title('Campus São Gonçalo')).toBeVisible();
  });

  it('forgets the class and, at the next visit, the change', async () => {
    await open('maracana', { location: 'Sala 178', subjectId: FFP });
    // com um lugar aberto, os chips dão espaço ao desenho
    await fireEvent.press(screen.getByLabelText('Ver campus inteiro'));
    await change('Maracanã');
    expect(title('Campus Maracanã')).toBeVisible();

    await act(async () => mockFocus());
    expect(title('Sala 178')).toBeVisible();
  });
});
