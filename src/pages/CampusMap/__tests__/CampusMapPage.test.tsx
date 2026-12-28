import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { CampusMap } from '@root/modules/campus-map/application/CampusMap';
import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import { CampusMapPage } from '../CampusMapPage';
import { measureMap } from './onScreen';

type Params = {
  location?: string;
  subjectId?: string;
  place?: string;
  sourceRoute?: string;
};
const mockService = new CampusMap(bundledCampusMap);
const mockRead = jest.fn();
let mockAccount: { scope: string } | null;
let mockParams: Params | undefined;
/** O que a página faz a cada volta à tela. */
let mockFocus: () => void;
const mockNavigate = jest.fn();
/** A seta do cabeçalho e o voltar do Android. */
let mockArrow: { onBack?: () => void; label: string };
let mockBack: { onBack: () => void; active: boolean };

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
  useNavigation: () => ({ navigate: mockNavigate }),
  useRoute: () => ({ params: mockParams }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@root/hooks/useBackHandler', () => ({
  useBackHandler: (onBack: () => void, active: boolean) => {
    mockBack = { onBack, active };
  },
}));
jest.mock('@templates/Header/headerStore', () => ({
  useHeaderBack: (onBack: (() => void) | undefined, label: string) => {
    mockArrow = { onBack, label };
  },
}));
// os avisos do Agora no campus têm testes próprios
jest.mock('@features/CampusNow/CampusContext', () => ({
  CampusContext: ({ children }: { children: React.ReactNode }) => children,
  useCurrentCampus: () => null,
}));

const FFP = 'FFP04-09760';

beforeEach(() => {
  mockAccount = { scope: 's' };
  mockRead.mockReset();
  mockNavigate.mockReset();
});

/** A tela de quem já tem o campus salvo. */
function open(campus: string, params?: Params) {
  mockParams = params;
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(['campus', 's'], { campus, declined: [] });
  return renderWithProviders(<CampusMapPage />, { queryClient });
}
const title = (name: string) => screen.getByRole('header', { name });
/** O chip diz o campus, e o mapa é o dele. */
function expectMapOf(name: 'Maracanã' | 'São Gonçalo') {
  expect(screen.getByRole('button', { name: `Campus: ${name}` })).toBeVisible();
  expect(
    screen.getByTestId(name === 'Maracanã' ? 'campus-map' : 'small-campus-map'),
  ).toBeVisible();
}

it.each([
  ['sao-goncalo', 'São Gonçalo'],
  ['maracana', 'Maracanã'],
  // sem mapa de lá, o do Maracanã
  ['resende', 'Maracanã'],
] as const)("opens on the student's campus: %s", async (campus, name) => {
  await open(campus);
  expectMapOf(name);
});

it('waits for the saved campus instead of flashing the other map', async () => {
  let answer = (_: unknown) => {};
  mockRead.mockReturnValue(new Promise(resolve => (answer = resolve)));
  mockParams = undefined;
  await renderWithProviders(<CampusMapPage />, {
    queryClient: createTestQueryClient(),
  });
  expect(screen.queryByRole('button', { name: /^Campus: / })).toBeNull();
  expect(screen.queryByTestId('campus-map')).toBeNull();
  await act(async () => answer({ campus: 'sao-goncalo', declined: [] }));
  await screen.findByRole('button', { name: /^Campus: / });
  expectMapOf('São Gonçalo');
});

it('opens at once on Maracanã for who has not signed in', async () => {
  mockAccount = null;
  await open('sao-goncalo');
  expectMapOf('Maracanã');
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

  it('honors new parameters after exploring another floor', async () => {
    const view = await open('maracana', { location: '6019 B' });
    await measureMap('campus-map');
    await fireEvent.press(screen.getByRole('button', { name: '8º andar' }));
    expect(title('Bloco B')).toBeVisible();

    mockParams = { location: '9023 D' };
    await view.rerender(<CampusMapPage />);
    await measureMap('campus-map');
    expect(title('Sala 9023 D')).toBeVisible();
    expect(screen.getByText('9º andar · Bloco D')).toBeVisible();
    expect(screen.getByRole('button', { name: '9º andar' })).toBeSelected();
  });
});

describe('the way back', () => {
  it.each([
    ['maracana', { location: '6019 B' }],
    ['sao-goncalo', { location: 'Sala 178', subjectId: FFP }],
  ])('goes back to the subject that opened it: %s', async (campus, params) => {
    await open(campus, { ...params, sourceRoute: 'Disciplina' });
    expect(mockArrow.label).toBe('Voltar para a disciplina');
    expect(mockBack.active).toBe(true);
    for (const back of [mockArrow.onBack!, mockBack.onBack]) {
      mockNavigate.mockClear();
      await act(async () => back());
      expect(mockNavigate).toHaveBeenCalledWith('Disciplina', undefined, {
        merge: true,
      });
    }
  });

  it('keeps the menu, and clears the choice first, when opened by itself', async () => {
    await open('maracana', { location: '6019 B' });
    expect(mockArrow.onBack).toBeUndefined();
    await act(async () => mockBack.onBack());
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.queryByRole('header', { name: 'Sala 6019 B' })).toBeNull();
    expect(mockBack.active).toBe(false);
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
    expectMapOf('Maracanã');
    await change('São Gonçalo');
    expectMapOf('São Gonçalo');
  });

  it('forgets the class and, at the next visit, the change', async () => {
    await open('maracana', { location: 'Sala 178', subjectId: FFP });
    // com um lugar aberto, os chips dão espaço ao desenho
    await fireEvent.press(screen.getByLabelText('Ver campus inteiro'));
    await change('Maracanã');
    expectMapOf('Maracanã');

    await act(async () => mockFocus());
    expect(title('Sala 178')).toBeVisible();
  });
});
