import React from 'react';
import { Platform } from 'react-native';
import {
  act,
  fireEvent,
  screen,
  userEvent,
} from '@testing-library/react-native';

import { snackbar } from '@components/ui';
import { renderWithProviders } from '@root/test-utils/render';
import { NotificationSettings } from '@root/modules/notifications/application/NotificationSettings';
import {
  createAccount,
  createDevice,
  createRemote,
  createStore,
  settle,
} from '@root/modules/notifications/application/__tests__/fakes';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type { CheckState } from '@root/modules/notifications/domain/checkState';
import { NotificationsPage } from '../Notifications';

let mockSettings: NotificationSettings;
/** Há a sessão de aluno neste aparelho (a Companhia agora existe). */
let mockCompanion = false;
/** O Agora no campus existe (sessão de aluno). */
let mockCampus = false;
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => ({
    notifications: { settings: mockSettings },
    companion: { supported: mockCompanion },
    campusNow: { supported: mockCampus },
  }),
}));
/** Quinta, 17/12/2026, 10:00. */
const mockNow = new Date(2026, 11, 17, 10, 0);
jest.mock('@features/AttendedClassesSchedule/useNow', () => ({
  useNow: () => mockNow,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const ACCOUNT = { scope: 'account-1', period: '2026.2' };

// a tela como no Android (os textos citam o sistema); o iPhone tem teste próprio
const originalOS = Platform.OS;
const setOS = (value: typeof Platform.OS) =>
  Object.defineProperty(Platform, 'OS', { value, configurable: true });
beforeEach(() => setOS('android'));
afterEach(() => setOS(originalOS));

const CLASS = {
  subject_id: '10871',
  dayNumber: 2,
  start_time_in_minutes: 530,
  end_time_in_minutes: 630,
  startTimeAlias: '8:50',
  endTimeAlias: '10:30',
} as AttendedClassesSchedule;

async function mount({
  device = createDevice(),
  saved,
  schedule = null,
}: {
  device?: ReturnType<typeof createDevice> | null;
  saved?: Record<string, unknown>;
  schedule?: AttendedClassesSchedule[] | null;
} = {}) {
  const store = createStore(
    saved ? { [`${ACCOUNT.scope}/notifications`]: saved } : {},
  );
  mockSettings = new NotificationSettings({
    device,
    store,
    account: createAccount(ACCOUNT).get,
    subscribeAccount: () => () => undefined,
    remote: createRemote(),
    schedule: () =>
      schedule && { data: schedule, updatedAt: mockNow.getTime() },
    reminderText: () => ({
      title: 'Compiladores às 8:50',
      body: 'Sala 6113 D',
    }),
  });
  mockSettings.start();
  await act(settle);
  await renderWithProviders(<NotificationsPage />);
  return { device, store };
}

const row = (name: string) => screen.getByRole('switch', { name });
/** O chip está marcado (o `toBeChecked` não conhece o papel dele). */
const chosen = (name: string): boolean =>
  screen.getByRole('togglebutton', { name }).props.accessibilityState.checked;
const notice = (text: string) =>
  screen.getByLabelText(`Exemplo do aviso, às ${text}`);

it('turns the class reminder on and offers the lead time', async () => {
  const { device } = await mount();
  expect(row('Antes da aula')).not.toBeChecked();
  expect(screen.queryByLabelText('30 minutos antes')).toBeNull();

  await userEvent.press(row('Antes da aula'));
  await act(settle);
  expect(row('Antes da aula')).toBeChecked();
  expect(chosen('15 minutos antes')).toBe(true);

  await userEvent.press(screen.getByLabelText('30 minutos antes'));
  await act(settle);
  expect(mockSettings.getSnapshot().preferences.reminderLead).toBe(30);
  expect(device!.requestPermission).not.toHaveBeenCalled();
});

it('shows the next class reminder of the student, at the hour it comes', async () => {
  await mount({ schedule: [CLASS], saved: { classReminders: true } });
  expect(notice('8:35. Compiladores às 8:50. Sala 6113 D')).toBeOnTheScreen();
  await userEvent.press(screen.getByLabelText('10 minutos antes'));
  await act(settle);
  expect(notice('8:40. Compiladores às 8:50. Sala 6113 D')).toBeOnTheScreen();
});

it('shows each notice as it comes, even while it is off', async () => {
  await mount();
  [
    // sem a grade salva, o da aula também é um exemplo
    '8:35. Cálculo I às 8:50. Sala 6113 D · Pav. João Lyra Filho · 6º andar',
    '20:00. Amanhã: P2 de Cálculo I. Quinta, 24 de dezembro, 8:50 · Sala 6113 D',
    '11:00. Nova nota em Cálculo I. Saiu a nota da P2.',
    '15:00. RID: Cálculo I. Sua posição passou de 22 para 15, com 30 vagas.',
    '9:00. Documento vence em 3 dias. Histórico Escolar: válido até 20/12/2026.',
  ].forEach(text => expect(notice(text)).toBeOnTheScreen());
  expect(row('RID e inscrição')).not.toBeChecked();
});

it('shows the grade in the notice only when the student asks for it', async () => {
  await mount({ saved: { grades: true } });
  expect(row('Nota nova')).toBeChecked();
  expect(
    screen.getByText('A primeira verificação acontece nas próximas horas.'),
  ).toBeOnTheScreen();
  expect(chosen('Mostrar a nota')).toBe(false);

  await userEvent.press(
    screen.getByRole('togglebutton', { name: 'Mostrar a nota' }),
  );
  await act(settle);
  expect(chosen('Mostrar a nota')).toBe(true);
  expect(notice('11:00. Nova nota em Cálculo I. P2: 8,0')).toBeOnTheScreen();

  // com o aviso desligado, não há o que escolher
  await userEvent.press(row('Nota nova'));
  await act(settle);
  expect(screen.queryByText('Mostrar a nota')).toBeNull();
});

it('explains a refused permission and keeps the switch off', async () => {
  const info = jest.spyOn(snackbar, 'info').mockImplementation(() => undefined);
  const device = createDevice({ permission: 'denied', request: 'blocked' });
  await mount({ device });

  await userEvent.press(row('RID e inscrição'));
  await act(settle);
  // na volta do diálogo o sistema só diz "não permitido"; a recusa de vez fica
  device.state.permission = 'denied';
  await act(() => mockSettings.refreshDevice());
  expect(row('RID e inscrição')).not.toBeChecked();
  expect(info).toHaveBeenCalledWith(
    'Avisos bloqueados no Android',
    expect.any(String),
  );
  expect(
    screen.getByText('O Android está bloqueando os avisos do AO UERJ.'),
  ).toBeOnTheScreen();
  await userEvent.press(
    screen.getByRole('button', {
      name: 'Abrir as configurações de avisos do Android',
    }),
  );
  expect(device.openSettings).toHaveBeenCalled();
});

it('says how often the Android checks the portal, with nothing else to ask', async () => {
  await mount({ saved: { grades: true } });
  expect(
    screen.getByText(
      'O app consulta o portal a cada 4 horas, das 7h às 22h, com a conta salva neste aparelho.',
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/Atualização em 2º Plano/)).toBeNull();
});

it('explains on the iPhone that iOS picks when the app looks at the portal', async () => {
  setOS('ios');
  const device = createDevice({ frequentWatches: false });
  await mount({ device, saved: { grades: true } });
  expect(
    screen.getByText(
      'O iPhone escolhe quando o app pode olhar o portal, das 7h às 22h, com a conta salva neste aparelho. Por isso, o aviso pode chegar horas depois.',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Precisa da Atualização em 2º Plano ligada nos Ajustes. Se você fechar o app no seletor de apps, o iPhone só volta a olhar depois que você abrir o app de novo.',
    ),
  ).toBeOnTheScreen();
  expect(row('Nota nova')).toBeChecked();
  await userEvent.press(row('RID e inscrição'));
  await act(settle);
  expect(row('RID e inscrição')).toBeChecked();
  expect(device.setPortalCheck).toHaveBeenLastCalledWith(true, 4);
  // as palavras dos alunos: nada de "chamada"
  expect(screen.queryAllByText(/chamada/i)).toHaveLength(0);
});

it('shows only the reminders where there is no background check, in the iPhone words', async () => {
  setOS('ios');
  const info = jest.spyOn(snackbar, 'info').mockImplementation(() => undefined);
  const device = createDevice({
    permission: 'denied',
    request: 'blocked',
    backgroundChecks: false,
  });
  await mount({ device });
  // sem a verificação em segundo plano, sem os avisos do Aluno Online
  expect(screen.queryByRole('switch', { name: 'Nota nova' })).toBeNull();
  expect(screen.queryByRole('switch', { name: 'RID e inscrição' })).toBeNull();

  await userEvent.press(row('Antes da aula'));
  await act(settle);
  expect(row('Antes da aula')).not.toBeChecked();
  expect(info).toHaveBeenCalledWith(
    'Avisos bloqueados no iPhone',
    'Toque em “Abrir Ajustes”, no topo da tela, para liberar.',
  );
  expect(
    screen.getByText('O iPhone está bloqueando os avisos do AO UERJ.'),
  ).toBeOnTheScreen();
  await userEvent.press(
    screen.getByRole('button', {
      name: 'Abrir os Ajustes de avisos do iPhone',
    }),
  );
  expect(device.openSettings).toHaveBeenCalled();
  expect(device.setPortalCheck).not.toHaveBeenCalledWith(
    true,
    expect.any(Number),
  );
});

it('asks for the permission again from the notice when it can', async () => {
  const device = createDevice({ permission: 'denied', request: 'granted' });
  await mount({ device, saved: { classReminders: true } });
  expect(
    screen.getByText('Os avisos precisam da sua permissão no Android.'),
  ).toBeOnTheScreen();
  await userEvent.press(
    screen.getByRole('button', { name: 'Permitir avisos' }),
  );
  await act(settle);
  expect(device.requestPermission).toHaveBeenCalled();
  expect(
    screen.queryByText('Os avisos precisam da sua permissão no Android.'),
  ).toBeNull();
});

it('points to the exact alarm setting when reminders are on without it', async () => {
  const device = createDevice({ exactAlarms: false });
  await mount({ device, saved: { classReminders: true } });
  await userEvent.press(
    screen.getByRole('button', { name: 'Permitir alarmes e lembretes' }),
  );
  expect(device.openExactAlarmSettings).toHaveBeenCalled();
});

it('shows the result of the last portal check', async () => {
  await mount({ saved: { documents: true } });
  const check: CheckState = {
    lastRunAt: Date.now(),
    lastOutcome: 'offline',
    goodNewsAt: null,
    pausedUntil: null,
    documentsCheckedAt: null,
    notifiedDocuments: [],
    known: null,
  };
  await act(() => mockSettings.checkRecorded(ACCOUNT.scope, check));
  expect(screen.getByText(/sem conexão\.$/)).toBeOnTheScreen();
});

it('explains when the device has no support', async () => {
  await mount({ device: null });
  expect(
    screen.getByText(
      'Os avisos do AO UERJ ainda não estão disponíveis neste aparelho.',
    ),
  ).toBeOnTheScreen();
});

it('keeps the evaluation reminders on and changes the defaults of the next ones', async () => {
  const { store } = await mount();
  expect(row('Provas e trabalhos')).toBeChecked();
  await userEvent.press(
    screen.getByRole('button', {
      name: 'Lembretes das próximas avaliações: Na véspera e no dia. Mudar',
    }),
  );
  expect(chosen('Na véspera')).toBe(true);
  expect(chosen('No dia')).toBe(true);
  expect(chosen('1 h antes')).toBe(false);

  await userEvent.press(
    screen.getByRole('togglebutton', { name: '1 h antes' }),
  );
  await act(settle);
  await fireEvent.changeText(
    screen.getByLabelText('Horário padrão dos lembretes de dias antes'),
    '1930',
  );
  await act(settle);
  expect(mockSettings.getSnapshot().preferences.evaluationDefaults).toEqual({
    reminders: ['eve', 'day', 'h1'],
    earlyTime: 19 * 60 + 30,
    dayTime: 7 * 60,
  });
  expect(store.data.get(`${ACCOUNT.scope}/notifications`)).toMatchObject({
    evaluationDefaults: { reminders: ['eve', 'day', 'h1'] },
  });

  // o aviso mostra a escolha
  expect(
    notice(
      '19:30. Amanhã: P2 de Cálculo I. Quinta, 24 de dezembro, 8:50 · Sala 6113 D',
    ),
  ).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Pronto' }));
  expect(screen.getByText('3 lembretes')).toBeOnTheScreen();

  await userEvent.press(row('Provas e trabalhos'));
  await act(settle);
  expect(row('Provas e trabalhos')).not.toBeChecked();
  expect(screen.queryByText('3 lembretes')).toBeNull();
});

it('asks for the permission the evaluation reminders need, without a banner on top', async () => {
  const device = createDevice({ permission: 'denied' });
  await mount({ device });
  // nenhum outro aviso ligado: o pedido do topo não aparece
  expect(screen.queryByText(/Os avisos precisam da sua permissão/)).toBeNull();
  expect(
    screen.getByText(
      'Sem a sua permissão, os lembretes das avaliações não chegam.',
    ),
  ).toBeOnTheScreen();
  await userEvent.press(
    screen.getByRole('button', { name: 'Permitir avisos' }),
  );
  await act(settle);
  expect(device.requestPermission).toHaveBeenCalled();
  expect(
    screen.queryByText(
      'Sem a sua permissão, os lembretes das avaliações não chegam.',
    ),
  ).toBeNull();
});

it('turns the Companhia agora reminders off where the device has the feature', async () => {
  mockCompanion = true;
  try {
    await mount();
    expect(row('Volta em grupo')).toBeChecked();
    await userEvent.press(row('Volta em grupo'));
    await act(settle);
    expect(mockSettings.getSnapshot().preferences.companionReminders).toBe(
      false,
    );
  } finally {
    mockCompanion = false;
  }
});

it('leaves the Companhia agora reminders out without a student session', async () => {
  await mount();
  expect(screen.queryByText('Volta em grupo')).toBeNull();
});

it('turns the Agora no campus notices off where the app signs in as a student', async () => {
  mockCampus = true;
  try {
    await mount();
    expect(row('No caminho da aula')).toBeChecked();
    await userEvent.press(row('No caminho da aula'));
    await act(settle);
    expect(mockSettings.getSnapshot().preferences.campusAlerts).toBe(false);
  } finally {
    mockCampus = false;
  }
});

it('leaves the Agora no campus notices out without the student session or on the iPhone without push', async () => {
  await mount();
  expect(screen.queryByText('No caminho da aula')).toBeNull();
  // no iPhone, mesmo com a sessão de aluno: sem o push do servidor, nada
  // acorda o app (o iOS não roda a leitura a cada 15 minutos)
  mockCampus = true;
  setOS('ios');
  try {
    await mount({ device: createDevice({ frequentWatches: false }) });
    expect(row('Nota nova')).toBeOnTheScreen();
    expect(screen.queryByText('No caminho da aula')).toBeNull();
  } finally {
    mockCampus = false;
  }
});
