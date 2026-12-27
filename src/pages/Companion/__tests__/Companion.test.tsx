import React from 'react';
import { Platform } from 'react-native';
import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import { CampusMap } from '@root/modules/campus-map/application/CampusMap';
import { CompanionWatch } from '@root/modules/companion/application/CompanionWatch';
import { CompanionError } from '@root/modules/companion/domain/companion';
import { AppError } from '@root/shared/errors/AppError';
import {
  at,
  departureFixture,
  formed,
  lastClass as mockLastClass,
  waiting,
} from '@root/test-utils/departures';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { roomsFixture } from '@root/test-utils/rooms';
import { CompanionPage } from '../Companion';

let mockNow = new Date(at(21, 45));
let mockData: ReturnType<typeof departureFixture>;
let mockCanInvite = false;
let mockWatch: CompanionWatch | null = null;
const mockNavigate = jest.fn();
const mockAtlas = new CampusMap(bundledCampusMap);
const mockRooms = roomsFixture();
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => ({
    ...mockData.services,
    campusMap: mockAtlas,
    rooms: mockRooms,
    notifications: { companionWatch: mockWatch },
  }),
  useIdentity: () => ({ status: 'signedIn', account: mockData.account }),
}));
jest.mock('@react-navigation/native', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate, setParams: jest.fn() }),
    useRoute: () => ({ params: undefined }),
    useIsFocused: () => true,
    useFocusEffect: (effect: () => void | (() => void)) =>
      ReactModule.useEffect(effect, [effect]),
  };
});
jest.mock('@features/AttendedClassesSchedule/useNow', () => ({
  useNow: () => mockNow,
}));
jest.mock('@root/modules/academics/presentation/queries', () => ({
  useSchedule: () => ({ data: mockSchedule }),
}));
let mockSchedule = [mockLastClass];
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@root/modules/delivery/presentation/DeliveryProvider', () => ({
  ...jest.requireActual('@root/modules/delivery/presentation/DeliveryProvider'),
  useCanInvite: () => mockCanInvite,
}));

const renderPage = (dark = false) =>
  renderWithProviders(<CompanionPage />, {
    queryClient: createTestQueryClient(),
    theme: dark ? 'dark' : 'light',
  });
beforeEach(() => {
  mockNow = new Date(at(21, 45));
  mockSchedule = [mockLastClass];
  mockCanInvite = false;
  mockWatch = null;
  mockData = departureFixture(() => mockNow.getTime());
  mockNavigate.mockClear();
});

it('the menu offers a walk at any time without a lunch tab and explains the private wait', async () => {
  mockNow = new Date(at(12, 5));
  mockCanInvite = true;
  const user = userEvent.setup();
  await renderPage();
  expect(await screen.findByText('Topo ir junto')).toBeOnTheScreen();
  expect(screen.queryByText(/Almoço|Mesa no|Abrir um grupo/i)).toBeNull();
  await user.press(screen.getByText('Como funciona'));
  expect(
    await screen.findByText(/Só o grupo vê seu primeiro nome/),
  ).toBeOnTheScreen();
  await user.press(screen.getByText('Entendi'));
  await user.press(await screen.findByText('Convidar a turma'));
  expect(
    await screen.findByText(/combinar a volta em grupo/),
  ).toBeOnTheScreen();
});

it('the first acceptance shows the private state, the gate and the deadline, with a direct undo', async () => {
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByText('Topo ir junto'));
  expect(await screen.findByText('Esperando companhia')).toBeOnTheScreen();
  expect(screen.getByText('Até 22:15')).toBeOnTheScreen();
  expect(screen.getByText('Portão 1 · 22:20')).toBeOnTheScreen();
  expect(screen.queryByText('Quem vai')).toBeNull();
  expect(screen.queryByText('Grupo formado')).toBeNull();
  await user.press(screen.getByText('Ver ponto'));
  expect(mockNavigate).toHaveBeenCalledWith('Mapa', { place: 'portao-metro' });
  await user.press(screen.getByText('Desfazer pedido'));
  await waitFor(() =>
    expect(mockData.server.act).toHaveBeenLastCalledWith({
      action: 'cancel',
      request: 'request-001',
    }),
  );
  expect(await screen.findByText('Topo ir junto')).toBeOnTheScreen();
});

it('suggests the times by the last class only when it is at Maracanã', async () => {
  // a aula é na FFP: o app não sugere a saída dela para o Portão 1 do Maracanã
  mockSchedule = [
    {
      ...mockLastClass,
      subject_id: 'FFP04-09757',
      class: {
        ...mockLastClass.class,
        id: 'FFP04-09757',
        uerjLocation: 'Sala 12',
      },
    },
  ];
  await mockData.services.preferences.write('account-1', 'campus', {
    campus: 'sao-goncalo',
    declined: [],
  });
  const away = await renderPage();
  expect(await screen.findByText('22:05')).toBeOnTheScreen();
  await away.unmount();
  // com a última aula aqui, 10 minutos depois dela
  mockSchedule = [mockLastClass];
  await renderPage();
  expect(await screen.findByText('22:20')).toBeOnTheScreen();
  expect(screen.queryByText('22:05')).toBeNull();
});

it('changing the time keeps the old request until saving and transmits its reference', async () => {
  mockData.set(waiting());
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByText('Trocar horário'));
  await user.press(await screen.findByText('22:35'));
  expect(mockData.server.act).not.toHaveBeenCalled();
  await user.press(screen.getByText('Salvar alteração'));
  expect(mockData.server.act).toHaveBeenCalledWith({
    action: 'accept',
    replace: 'request-001',
    name: 'Bia',
    route: 'station',
    at: at(22, 35),
  });
  expect(await screen.findByText('Até 22:30')).toBeOnTheScreen();
});

it('reacts to the race with another person, never leaves an already formed group on cancel', async () => {
  mockData.set(waiting());
  mockData.server.act.mockImplementationOnce(async () => {
    mockData.set(formed());
    throw new CompanionError('ended');
  });
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByText('Desfazer pedido'));
  expect(await screen.findByText('Grupo formado')).toBeOnTheScreen();
  expect(mockData.server.act).toHaveBeenCalledTimes(1);
});

it('a match shows first names and a shared signal. Two arrivals allow a private answer', async () => {
  const group = formed();
  group.members[1].phrase = 'at_spot';
  mockData.set(group);
  const user = userEvent.setup();
  await renderPage(true);
  expect(await screen.findByText('Grupo formado')).toBeOnTheScreen();
  expect(screen.getByText('Bia (você)')).toBeOnTheScreen();
  expect(screen.getByText('Caio')).toBeOnTheScreen();
  await user.press(
    screen.getByRole('button', { name: 'Mostrar o sinal do grupo, Lua cheia' }),
  );
  expect(
    await screen.findByRole('header', { name: 'Lua cheia' }),
  ).toBeOnTheScreen();
  expect(await screen.findByText('Sinal do grupo')).toBeOnTheScreen();
  await user.press(screen.getByText('Voltar ao grupo'));
  expect(screen.queryByText('Encontrou alguém do grupo?')).toBeNull();
  await user.press(
    await screen.findByRole('button', { name: 'Cheguei no ponto' }),
  );
  expect(
    await screen.findByRole('header', { name: 'Encontrou alguém do grupo?' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Só você vê sua resposta.')).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Sair do grupo' }),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Não vou mais')).toBeNull();
  await user.press(await screen.findByText('Sim, encontrei'));
  expect(mockData.server.act).toHaveBeenLastCalledWith({
    action: 'answer',
    request: 'request-001',
    reply: 'yes',
  });
  expect(await screen.findByText(/Resposta registrada/)).toBeOnTheScreen();
});

it('leaves only after confirmation and never presents host controls', async () => {
  mockData.set(formed());
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByText('Não vou mais'));
  expect(await screen.findByText('Sair do grupo?')).toBeOnTheScreen();
  expect(screen.queryByText('Encerrar grupo')).toBeNull();
  expect(mockData.server.act).not.toHaveBeenCalled();
  await user.press(screen.getByText('Sair do grupo'));
  expect(mockData.server.act).toHaveBeenCalledWith({
    action: 'leave',
    request: 'request-001',
  });
});

it('a block uses only the selected peer reference and the request, with an explicit confirmation', async () => {
  mockData.set(formed());
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByText('Caio'));
  await user.press(await screen.findByText('Bloquear e sair'));
  expect(await screen.findByText('Bloquear Caio e sair?')).toBeOnTheScreen();
  await user.press(screen.getByText('Bloquear e sair'));
  expect(mockData.server.act).toHaveBeenCalledWith({
    action: 'block',
    request: 'request-001',
    ref: 'request-002',
  });
});

it('a report has a reason and leaves without exposing identifiers in the UI', async () => {
  mockData.set(formed());
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByText('Denunciar'));
  await user.press(await screen.findByText('Assédio ou ofensa'));
  await user.press(screen.getByText('Enviar e sair'));
  expect(mockData.server.act).toHaveBeenCalledWith({
    action: 'report',
    request: 'request-001',
    reason: 'harassment',
  });
});

it('at expiry the next walk requires a new acceptance and a bus request remains a bus request', async () => {
  mockNow = new Date(at(22, 15));
  mockData.set(waiting({ phase: 'expired', route: 'bus' }));
  const user = userEvent.setup();
  await renderPage();
  expect(await screen.findByText('O grupo não se formou')).toBeOnTheScreen();
  await user.press(screen.getByText('Ver saída das 22:35'));
  expect(mockData.server.act).not.toHaveBeenCalled();
  await user.press(await screen.findByText('Topo ir junto'));
  expect(mockData.server.act).toHaveBeenCalledWith({
    action: 'accept',
    route: 'bus',
    at: at(22, 35),
    name: 'Bia',
  });
});

it('hides names and signal ten minutes after the walk even if a stale reading still has them', async () => {
  mockNow = new Date(at(22, 30));
  mockData.set(formed());
  const user = userEvent.setup();
  await renderPage();
  expect(
    await screen.findByText('Encontrou alguém do grupo?'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('Portão 1 · 22:20 · Estação Maracanã'),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Caio')).toBeNull();
  expect(screen.queryByText('Lua cheia')).toBeNull();
  expect(screen.queryByText('Como funciona')).toBeNull();
  await user.press(screen.getByText('Pular'));
  expect(mockData.server.act).toHaveBeenCalledWith({
    action: 'answer',
    request: 'request-001',
    reply: 'skip',
  });
  expect(await screen.findByText('Saída encerrada')).toBeOnTheScreen();
  expect(screen.getByText('Você pulou a pergunta.')).toBeOnTheScreen();
  expect(screen.queryByText('Valeu por responder!')).toBeNull();
  expect(screen.queryByText('Sim, encontrei')).toBeNull();
});

it.each([
  ['Sim, encontrei', 'yes'],
  ['Não encontrei', 'no'],
] as const)(
  'answers “%s” in one tap without showing the answer afterwards',
  async (label, reply) => {
    mockNow = new Date(at(22, 30));
    mockData.set(waiting({ phase: 'feedback', route: 'bus' }));
    const user = userEvent.setup();
    await renderPage(true);
    expect(
      await screen.findByText('Portão 5 · 22:20 · Ponto de ônibus'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Só você vê sua resposta.')).toBeOnTheScreen();
    expect(screen.queryByText(/Bia|Caio|Lua cheia|Quem vai/)).toBeNull();
    const button = screen.getByRole('button', { name: label });
    expect(button).toBeEnabled();
    await user.press(button);
    expect(mockData.server.act).toHaveBeenCalledTimes(1);
    expect(mockData.server.act).toHaveBeenCalledWith({
      action: 'answer',
      request: 'request-001',
      reply,
    });
    expect(
      await screen.findByRole('header', { name: 'Valeu por responder!' }),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Sim, encontrei|Não encontrei|Pular/)).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Denunciar um problema' }),
    ).toBeEnabled();
    await user.press(screen.getByRole('button', { name: 'Voltar ao Início' }));
    expect(mockNavigate).toHaveBeenCalledWith('Início');
  },
);

it('locks the other choices while the selected answer is being sent', async () => {
  mockNow = new Date(at(22, 30));
  mockData.set(waiting({ phase: 'feedback' }));
  let finish!: () => void;
  const pending = new Promise<void>(resolve => {
    finish = resolve;
  });
  mockData.server.act.mockImplementationOnce(async () => {
    await pending;
    mockData.set(waiting({ phase: 'done', reply: 'yes' }));
    return mockData.server.status();
  });
  const user = userEvent.setup();
  await renderPage();
  await user.press(
    await screen.findByRole('button', { name: 'Sim, encontrei' }),
  );
  expect(
    screen.getByRole('button', { name: 'Sim, encontrei', busy: true }),
  ).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Não encontrei' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Pular' })).toBeDisabled();
  expect(
    screen.getByRole('button', { name: 'Denunciar um problema' }),
  ).toBeDisabled();
  finish();
  expect(await screen.findByText('Valeu por responder!')).toBeOnTheScreen();
  expect(mockData.server.act).toHaveBeenCalledTimes(1);
});

it('can report after the walk without having to answer or leave an active group', async () => {
  mockNow = new Date(at(22, 30));
  mockData.set(waiting({ phase: 'feedback' }));
  const user = userEvent.setup();
  await renderPage();
  await user.press(
    await screen.findByRole('button', { name: 'Denunciar um problema' }),
  );
  expect(await screen.findByText('Enviar denúncia')).toBeOnTheScreen();
  expect(screen.queryByText('Enviar e sair')).toBeNull();
  await user.press(screen.getByText('Assédio ou ofensa'));
  await user.press(screen.getByRole('button', { name: 'Enviar denúncia' }));
  expect(mockData.server.act).toHaveBeenCalledTimes(1);
  expect(mockData.server.act).toHaveBeenCalledWith({
    action: 'report',
    request: 'request-001',
    reason: 'harassment',
  });
});

it('recovers an answer saved before losing the connection even while the group stays open', async () => {
  const group = formed();
  for (const member of group.members) member.phrase = 'at_spot';
  mockData.set(group);
  mockData.server.act.mockImplementationOnce(async () => {
    mockData.set({ ...group, reply: 'no' });
    throw new AppError('NETWORK');
  });
  const user = userEvent.setup();
  await renderPage();
  await user.press(
    await screen.findByRole('button', { name: 'Não encontrei' }),
  );
  expect(await screen.findByText(/Resposta registrada/)).toBeOnTheScreen();
  expect(screen.queryByText('Tentar de novo')).toBeNull();
  expect(screen.queryByText('Pular')).toBeNull();
  expect(mockData.server.act).toHaveBeenCalledTimes(1);
});

it('retries a failed answer without submitting a different choice', async () => {
  mockNow = new Date(at(22, 30));
  mockData.set(waiting({ phase: 'feedback' }));
  mockData.server.act.mockRejectedValueOnce(new AppError('NETWORK'));
  const user = userEvent.setup();
  await renderPage();
  await user.press(
    await screen.findByRole('button', { name: 'Não encontrei' }),
  );
  expect(
    await screen.findByText(/Não deu para confirmar sua resposta/),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Valeu por responder!')).toBeNull();
  await user.press(screen.getByText('Tentar de novo'));
  expect(mockData.server.act.mock.calls[1]).toEqual(
    mockData.server.act.mock.calls[0],
  );
  expect(await screen.findByText('Valeu por responder!')).toBeOnTheScreen();
});

it('a notification is opt-in and can be cancelled without withdrawing from the walk', async () => {
  const device = {
    requestPermission: jest.fn(async () => 'granted' as const),
    notify: jest.fn(),
    setCompanionWatch: jest.fn(async () => undefined),
  };
  mockWatch = new CompanionWatch({
    device,
    push: null,
    departures: mockData.server,
    account: () => mockData.account,
    savedScope: async () => mockData.account.scope,
    now: () => mockNow.getTime(),
    disabled: () => false,
    store: mockData.services.preferences,
  });
  mockData.set(waiting());
  const user = userEvent.setup();
  await renderPage();
  const ask = await screen.findByText('Me avise se o grupo se formar');
  expect(device.requestPermission).not.toHaveBeenCalled();
  await user.press(ask);
  await user.press(await screen.findByText('Cancelar o aviso'));
  expect(device.setCompanionWatch).toHaveBeenLastCalledWith(false);
  expect(mockData.server.act).not.toHaveBeenCalled();
  await user.press(await screen.findByText('Me avise se o grupo se formar'));
  await screen.findByText('Cancelar o aviso');
  await user.press(screen.getByText('Desfazer pedido'));
  await screen.findByText('Topo ir junto');
  await waitFor(() => expect(mockWatch?.getSnapshot()?.watch).toBeNull());
  expect(device.setCompanionWatch).toHaveBeenLastCalledWith(false);
});

it('keeps a valid time offered on another device even if it is not one of the two suggestions', async () => {
  mockData.set(waiting({ at: at(22, 15) }));
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByText('Trocar horário'));
  expect(await screen.findByText('22:15')).toBeOnTheScreen();
  expect(screen.getByText('22:20')).toBeOnTheScreen();
  expect(screen.queryByText(/O prazo desse horário passou/)).toBeNull();
});

it('reconciles a lost response and does not offer to send the accepted request twice', async () => {
  mockData.server.act.mockImplementationOnce(async () => {
    mockData.set(waiting());
    throw new AppError('NETWORK');
  });
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByText('Topo ir junto'));
  expect(await screen.findByText('Esperando companhia')).toBeOnTheScreen();
  expect(screen.queryByText(/Sem conexão/)).toBeNull();
  expect(mockData.server.act).toHaveBeenCalledTimes(1);
});

it('explains when the app cannot prove the student yet, in the words of each system', async () => {
  mockData.server.status.mockRejectedValue(
    new AppError('STUDENT_PROOF_UNAVAILABLE'),
  );
  // o Jest roda como iPhone: lá, a confirmação passa pela Apple
  await renderPage();
  expect(
    await screen.findByText('Confirmando que você é aluno'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Leva alguns segundos. Sem internet, não dá para confirmar.',
    ),
  ).toBeOnTheScreen();
  await screen.unmount();

  const originalOS = Platform.OS;
  Object.defineProperty(Platform, 'OS', {
    value: 'android',
    configurable: true,
  });
  try {
    await renderPage();
    expect(
      await screen.findByText(
        'Leva alguns segundos. Sem a Play Store no celular, não dá para confirmar.',
      ),
    ).toBeOnTheScreen();
  } finally {
    Object.defineProperty(Platform, 'OS', {
      value: originalOS,
      configurable: true,
    });
  }
});
