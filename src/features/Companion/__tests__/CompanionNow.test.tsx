import React from 'react';
import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { AppError } from '@root/shared/errors/AppError';
import {
  COMPANION_INVITE_KEY,
  COMPANION_NAME_KEY,
} from '@root/modules/companion/application/CompanionCalls';
import { DEPARTURE_KEY } from '@root/modules/companion/application/Departures';
import {
  at,
  departureFixture,
  formed,
  lastClass,
} from '@root/test-utils/departures';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { CompanionNow } from '../CompanionNow';

let mockData: ReturnType<typeof departureFixture>;
const mockNavigate = jest.fn();
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => mockData.services,
  useIdentity: () => ({ account: mockData.account }),
}));
jest.mock('@root/modules/delivery/presentation/DeliveryProvider', () => ({
  useRemoteStatus: () => ({ status: null }),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const renderAt = (time = at(21, 45)) =>
  renderWithProviders(
    <CompanionNow schedule={[lastClass]} now={new Date(time)} />,
    { queryClient: createTestQueryClient() },
  );

beforeEach(() => {
  mockData = departureFixture();
  mockNavigate.mockClear();
});

it('one tap from Home sends just the suggested walk and the preferred first name, never requests a public list', async () => {
  const user = userEvent.setup();
  mockData.values.set(COMPANION_NAME_KEY, 'Lua');
  await renderAt();
  const button = await screen.findByRole('button', { name: 'Topo ir junto' });
  expect(screen.getByText('22:20')).toBeOnTheScreen();
  expect(
    screen.getByText(/só entra se alguém topar até 22:15/i),
  ).toBeOnTheScreen();
  expect(screen.getByText(/Só o grupo vê o nome Lua/)).toBeOnTheScreen();
  expect(screen.queryByText(/Almoço|Abrir um grupo|bandejão/i)).toBeNull();
  await user.press(button);
  await waitFor(() =>
    expect(mockNavigate).toHaveBeenCalledWith('Companhia agora'),
  );
  expect(mockData.server.act).toHaveBeenCalledTimes(1);
  expect(mockData.server.act).toHaveBeenCalledWith({
    action: 'accept',
    name: 'Lua',
    route: 'station',
    at: at(22, 20),
  });
  expect(mockData.services.companion.list).not.toHaveBeenCalled();
  expect(mockData.values.get(DEPARTURE_KEY)).toEqual({
    request: 'request-001',
    at: at(22, 20),
    phase: 'waiting',
    answered: false,
  });
  expect(
    await screen.findByText('Esperando companhia até 22:15'),
  ).toBeOnTheScreen();
});

it('does not show a lunch offer, even with a legacy lunch membership, and makes no list or status request at lunch', async () => {
  mockData.memberships.push({
    callId: 'table',
    memberKey: 'key',
    kind: 'lunch',
    host: true,
    at: at(12, 15),
    expiresAt: at(12, 45),
    spot: 'ru',
    destination: null,
  });
  await renderAt(at(12, 5));
  expect(screen.queryByText('Voltar junto')).toBeNull();
  expect(screen.queryByText(/mesa|almoçar/i)).toBeNull();
  expect(mockData.server.status).not.toHaveBeenCalled();
  expect(mockData.services.companion.list).not.toHaveBeenCalled();
});

it('offers only one station, and adjusting to the bus and second time sends nothing before confirming', async () => {
  const user = userEvent.setup();
  await renderAt();
  await user.press(await screen.findByRole('button', { name: 'Ajustar' }));
  await user.press(await screen.findByText('Trocar'));
  expect(await screen.findByText('Estação Maracanã')).toBeOnTheScreen();
  expect(screen.getByText(/Metrô e trem no mesmo grupo/)).toBeOnTheScreen();
  expect(screen.queryByText('Trens')).toBeNull();
  await user.press(screen.getByText('Ponto de ônibus'));
  await user.press(await screen.findByText('22:35'));
  expect(mockData.server.act).not.toHaveBeenCalled();
  expect(screen.getByText(/Encontro no Portão 5/)).toBeOnTheScreen();
  const buttons = await screen.findAllByRole('button', {
    name: 'Topo ir junto',
  });
  await user.press(buttons[buttons.length - 1]);
  expect(mockData.server.act).toHaveBeenCalledWith({
    action: 'accept',
    name: 'Bia',
    route: 'bus',
    at: at(22, 35),
  });
});

it('dismissal is for today only, with an optional anonymous reason, and never creates a departure', async () => {
  const user = userEvent.setup();
  await renderAt();
  await user.press(await screen.findByText('Hoje não'));
  await user.press(await screen.findByText('Vou sair em outro horário'));
  await user.press(screen.getByText('Responder'));
  expect(mockData.server.record.mock.calls.map(c => c[0])).toEqual([
    'seen',
    'declined',
    'time',
  ]);
  expect(mockData.server.act).not.toHaveBeenCalled();
  expect(String(mockData.values.get(COMPANION_INVITE_KEY))).toContain(
    'home:2026-11-23',
  );
  expect(screen.queryByText('Topo ir junto')).toBeNull();
  await screen.unmount();
  await renderAt();
  expect(screen.queryByText('Topo ir junto')).toBeNull();
});

it('keeps the exact request to retry after a network error, without claiming a group', async () => {
  const user = userEvent.setup();
  mockData.server.act.mockRejectedValueOnce(new AppError('NETWORK'));
  await renderAt();
  await user.press(await screen.findByText('Topo ir junto'));
  expect(await screen.findByText(/Sem conexão/)).toBeOnTheScreen();
  expect(screen.queryByText('Grupo formado')).toBeNull();
  expect(mockNavigate).not.toHaveBeenCalled();
  await user.press(await screen.findByText('Tentar de novo'));
  expect(mockData.server.act.mock.calls[1]).toEqual(
    mockData.server.act.mock.calls[0],
  );
});

it('shows an already formed group even outside the invitation window without saving other people’s names', async () => {
  mockData.values.set(DEPARTURE_KEY, {
    request: 'request-001',
    at: at(22, 20),
    phase: 'waiting',
    answered: false,
  });
  mockData.set(formed());
  await renderAt(at(21, 20));
  expect(await screen.findByText('Grupo formado')).toBeOnTheScreen();
  expect(screen.queryByText('Caio')).toBeNull();
  expect(JSON.stringify([...mockData.values])).not.toContain('Caio');
  expect(mockData.server.record).not.toHaveBeenCalled();
});

it('links to the same private question after the walk without sharing the group or signal', async () => {
  mockData.set(formed());
  const user = userEvent.setup();
  await renderAt(at(22, 30));
  await user.press(await screen.findByText('Encontrou alguém do grupo?'));
  expect(mockNavigate).toHaveBeenCalledWith('Companhia agora');
  expect(screen.queryByText(/Lua cheia|Caio/)).toBeNull();
  expect(mockData.server.act).not.toHaveBeenCalled();
});

it('does not invoke the departure service when the app has no student support', async () => {
  mockData.services.companion.supported = false;
  await renderAt();
  expect(screen.queryByText('Topo ir junto')).toBeNull();
  expect(mockData.server.status).not.toHaveBeenCalled();
});
