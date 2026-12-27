import React from 'react';
import { Linking, Platform } from 'react-native';
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';

import { snackbar } from '@components/ui';
import { ClassCalendar } from '@root/modules/calendar/application/ClassCalendar';
import {
  fakeDevice,
  meeting,
  TERM,
} from '@root/modules/calendar/application/__tests__/fakes';
import { calendarText } from '@root/modules/calendar/presentation/calendarText';
import { renderWithProviders } from '@root/test-utils/render';
import { ClassCalendarAction } from '../ClassCalendarAction';

let mockCalendar: ClassCalendar;
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => ({ classCalendar: mockCalendar }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

/** Quarta, 03/02/2027: a próxima aula é na quinta, às 14:20. */
const NOW = new Date(2027, 1, 3, 9);

const world = {
  schedule: [meeting(2), meeting(4)],
  disabled: false,
};
let device: ReturnType<typeof fakeDevice>;

async function mount({ added = false, supported = true } = {}) {
  device = fakeDevice();
  const saved = new Map<string, unknown>();
  mockCalendar = new ClassCalendar({
    device: supported ? device.port : null,
    store: {
      read: async <T,>(_scope: string, key: string) =>
        (saved.get(key) as T | undefined) ?? null,
      write: async (_scope, key, value) => {
        saved.set(key, value);
      },
      update: jest.fn(),
      remove: async (_scope, key) => {
        saved.delete(key);
      },
    },
    account: () => ({ scope: 'marina', period: '2026.2' }),
    schedule: () => world.schedule,
    status: async () => ({ terms: [TERM], disabled: world.disabled }),
    text: calendarText,
    now: () => NOW.getTime(),
  });
  await mockCalendar.refresh();
  if (added) await mockCalendar.add();
  await renderWithProviders(<ClassCalendarAction now={NOW} />);
}

beforeEach(() => {
  world.schedule = [meeting(2), meeting(4)];
  world.disabled = false;
});

afterEach(() => {
  jest.restoreAllMocks();
});

const open = (label: string) => userEvent.press(screen.getByText(label));

it('says what goes to the calendar, adds it and offers to open it', async () => {
  await mount();
  await open('Levar para o calendário');
  for (const text of [
    '1 disciplina, com sala',
    'Até 19/02, fim das aulas',
    'Pula os feriados',
    'Acompanha mudança de sala e de horário',
    'O app só mexe nas aulas e não vê os seus outros compromissos.',
  ])
    expect(screen.getByText(text)).toBeOnTheScreen();
  // nada foi pedido só por abrir a folha
  expect(device.port.requestPermission).not.toHaveBeenCalled();

  await userEvent.press(screen.getByText('Adicionar aulas'));
  expect(device.days()).toHaveLength(4);
  expect(
    screen.getByRole('header', { name: 'Aulas no calendário' }),
  ).toBeOnTheScreen();

  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  jest.replaceProperty(Platform, 'OS', 'android');
  await userEvent.press(screen.getByText('Ver no calendário'));
  expect(openURL).toHaveBeenCalledWith(
    `content://com.android.calendar/time/${Date.parse('2027-02-04T14:20:00-03:00')}`,
  );
});

it('shows what is missing in Google Calendar, which hides the classes at first', async () => {
  await mount();
  device.state.google = 'main';
  await open('Levar para o calendário');
  await userEvent.press(screen.getByText('Adicionar aulas'));
  expect(
    screen.getByRole('header', { name: 'Ligue no Google Agenda' }),
  ).toBeOnTheScreen();
  for (const text of [
    'Para as aulas aparecerem lá:',
    'Toque em “Gerenciar contas”',
    'Ligue “AO UERJ”',
  ])
    expect(screen.getByText(text)).toBeOnTheScreen();
  // o calendário abriria sem nenhuma aula
  expect(screen.queryByText('Ver no calendário')).toBeNull();

  const error = jest
    .spyOn(snackbar, 'error')
    .mockImplementation(() => undefined);
  device.state.failing = true;
  await userEvent.press(screen.getByText('Abrir o Google Agenda'));
  expect(error).toHaveBeenCalledWith(
    'Não foi possível abrir o Google Agenda.',
    'Nele, abra o menu e toque em Configurações.',
  );

  // na volta do Google Agenda
  device.state.failing = false;
  await userEvent.press(screen.getByText('Abrir o Google Agenda'));
  expect(
    screen.getByRole('header', { name: 'Aulas no calendário' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Ver no calendário')).toBeOnTheScreen();

  await userEvent.press(screen.getByText('Não achou as aulas?'));
  expect(screen.getByText('Ligue “AO UERJ”')).toBeOnTheScreen();
});

it.each([
  ['other', 1],
  ['none', 0],
] as const)(
  'goes straight to the calendar when Google Calendar is %s',
  async (google, links) => {
    await mount();
    device.state.google = google;
    await open('Levar para o calendário');
    await userEvent.press(screen.getByText('Adicionar aulas'));
    expect(screen.getByText('Ver no calendário')).toBeOnTheScreen();
    expect(screen.queryAllByText('Não achou as aulas?')).toHaveLength(links);
  },
);

it('takes the classes out, and offers to bring them back', async () => {
  const success = jest
    .spyOn(snackbar, 'success')
    .mockImplementation(() => undefined);
  await mount({ added: true });
  await open('Aulas no calendário');
  await userEvent.press(screen.getByText('Tirar do calendário'));
  expect(device.days()).toBeNull();
  expect(success).toHaveBeenCalledWith('Aulas tiradas do calendário');
  await waitFor(() =>
    expect(screen.queryByText('Tirar do calendário')).toBeNull(),
  );

  // o aviso não acompanha a folha: cobriria o "Adicionar aulas"
  const hide = jest.spyOn(snackbar, 'hide');
  await open('Levar para o calendário');
  expect(hide).toHaveBeenCalledTimes(1);
  await userEvent.press(screen.getByText('Adicionar aulas'));
  expect(device.days()).toHaveLength(4);
});

it('explains a refusal, and shows the way to the settings when it is final', async () => {
  const info = jest.spyOn(snackbar, 'info').mockImplementation(() => undefined);
  const settings = jest
    .spyOn(Linking, 'openSettings')
    .mockResolvedValue(undefined);
  await mount();
  await open('Levar para o calendário');
  device.state.answer = 'denied';
  await userEvent.press(screen.getByText('Adicionar aulas'));
  expect(info).toHaveBeenCalledWith(
    'Sem o acesso, as aulas não entram no calendário.',
  );
  expect(screen.queryByText(/sem acesso ao calendário do celular/)).toBeNull();

  device.state.answer = 'blocked';
  await userEvent.press(screen.getByText('Adicionar aulas'));
  expect(
    screen.getByText('O app está sem acesso ao calendário do celular.'),
  ).toBeOnTheScreen();
  await userEvent.press(screen.getByText(/^Abrir (configurações|Ajustes)$/));
  expect(settings).toHaveBeenCalledTimes(1);

  // de volta, com o acesso liberado
  device.state.permission = 'granted';
  await act(() => mockCalendar.refresh());
  expect(screen.queryByText(/sem acesso ao calendário do celular/)).toBeNull();
});

it('says the classes stopped following the schedule without the permission', async () => {
  await mount({ added: true });
  device.state.permission = 'blocked';
  device.state.answer = 'blocked';
  await act(() => mockCalendar.refresh());
  await open('Aulas no calendário');
  expect(
    screen.getByText(
      'Sem acesso ao calendário, o app não corrige as aulas que estão lá.',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.queryByText('Acompanha mudança de sala e de horário'),
  ).toBeNull();
  const error = jest
    .spyOn(snackbar, 'error')
    .mockImplementation(() => undefined);
  await userEvent.press(screen.getByText('Tirar do calendário'));
  expect(error).toHaveBeenLastCalledWith(
    'Não foi possível tirar as aulas.',
    'Libere o acesso ao calendário.',
  );
  expect(device.days()).toHaveLength(4);

  // com o acesso, a falha é do aparelho
  device.state.answer = 'granted';
  device.state.failing = true;
  await userEvent.press(screen.getByText('Tirar do calendário'));
  expect(error).toHaveBeenLastCalledWith(
    'Não foi possível tirar as aulas.',
    'Tente novamente.',
  );
});

it('tells when the phone did not take the classes', async () => {
  const error = jest
    .spyOn(snackbar, 'error')
    .mockImplementation(() => undefined);
  await mount();
  await open('Levar para o calendário');
  device.state.failing = true;
  await userEvent.press(screen.getByText('Adicionar aulas'));
  expect(error).toHaveBeenCalledWith(
    'Não foi possível adicionar as aulas.',
    'Tente novamente.',
  );
  expect(screen.getByText('Adicionar aulas')).toBeOnTheScreen();
});

it('is not there without classes ahead, without the module or turned off', async () => {
  world.schedule = [];
  await mount();
  expect(screen.queryByRole('button')).toBeNull();
  await screen.unmount();

  world.schedule = [meeting(2)];
  await mount({ supported: false });
  expect(screen.queryByRole('button')).toBeNull();
  await screen.unmount();

  world.disabled = true;
  await mount();
  expect(screen.queryByRole('button')).toBeNull();
});

it('turned off remotely, still lets the student take the classes out', async () => {
  await mount({ added: true });
  world.disabled = true;
  await act(() => mockCalendar.refresh());
  await open('Aulas no calendário');
  expect(
    screen.queryByText('Acompanha mudança de sala e de horário'),
  ).toBeNull();
  await userEvent.press(screen.getByText('Tirar do calendário'));
  expect(device.days()).toBeNull();
});
