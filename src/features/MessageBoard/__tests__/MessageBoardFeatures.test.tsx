import React from 'react';
import { Platform, ScrollView } from 'react-native';
import {
  act,
  fireEvent,
  screen,
  userEvent,
  waitFor,
  within,
} from '@testing-library/react-native';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import Clipboard from '@react-native-clipboard/clipboard';

import { LIGHT } from '@root/themes';
import { snackbar } from '@components/ui';
import { MuralReadRecords } from '@root/modules/community/application/MuralReadRecords';
import type {
  Message,
  ReadThread,
  ThreadSummary,
} from '@root/modules/community/domain/models';
import type { PreferencesStore } from '@root/modules/identity/application/PreferencesStore';
import { createStore } from '@root/modules/notifications/application/__tests__/fakes';
import { AppError } from '@root/shared/errors/AppError';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { SubjectChat } from '../SubjectChat';
import { SubjectList } from '../SubjectList';
import { dayLabel } from '../chatFormat';

const mockMessages = jest.fn();
const mockSummary = jest.fn();
const mockPost = jest.fn();
let mockReads: MuralReadRecords;
let mockFocused = true;
let mockSchedule: {
  data?: unknown;
  error?: unknown;
  isLoading?: boolean;
  isFetching?: boolean;
  isPaused?: boolean;
  dataUpdatedAt?: number;
  refetch: jest.Mock;
};
const ACCOUNT = {
  scope: 'account-a',
  name: 'Marina Albuquerque',
  matricula: '209912345678',
  period: '2026.2',
};

jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => ({
    community: {
      messages: mockMessages,
      summary: mockSummary,
      postMessage: mockPost,
    },
    muralReads: mockReads,
    identity: { getSnapshot: () => ({ account: ACCOUNT }) },
  }),
  useIdentity: () => ({ status: 'signedIn', account: ACCOUNT, error: null }),
}));
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    useIsFocused: () => mockFocused,
  };
});
jest.mock('@root/modules/academics/presentation/queries', () => ({
  ...jest.requireActual('@root/modules/academics/presentation/queries'),
  useSchedule: () => mockSchedule,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(),
}));
// o convite da conversa vazia só existe onde o app está numa loja
let mockCanInvite = false;
jest.mock('@root/modules/delivery/presentation/DeliveryProvider', () => ({
  ...jest.requireActual('@root/modules/delivery/presentation/DeliveryProvider'),
  useCanInvite: () => mockCanInvite,
}));
beforeEach(() => {
  mockCanInvite = false;
});

const SUBJECT = {
  id: 'IME02-10892',
  name: 'Sistemas Distribuídos',
  class: '2',
  avaLocation: '',
  uerjLocation: '',
  status: 'ACTIVE',
};
const day = (offset: number, hour: number, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() - offset);
  date.setHours(hour, minute, 0, 0);
  return date;
};
const message = (
  id: string,
  date: Date,
  authorName: string,
  text: string,
): Message => ({
  id,
  authorName,
  subjectId: SUBJECT.id,
  classNumber: SUBJECT.class,
  period: ACCOUNT.period,
  text,
  createdAt: date.toISOString(),
});
const THREAD = [
  message(
    'm1',
    day(4, 21, 14),
    'Lucas Ferreira',
    'Galera, criei o grupo da turma 2: https://chat.whatsapp.com/exemplo',
  ),
  message('m2', day(3, 8, 2), 'Beatriz Nunes', 'P2 confirmada para 24/11.'),
  message('m3', day(3, 8, 15), 'Marina Albuquerque', 'Alguém tem os slides?'),
];

let client: QueryClient;
const renderChat = () =>
  renderWithProviders(<SubjectChat {...SUBJECT} />, { queryClient: client });
const renderList = (onSubjectPress: jest.Mock = jest.fn()) =>
  renderWithProviders(<SubjectList onSubjectPress={onSubjectPress} />, {
    queryClient: client,
  });
/** A conversa carregou: a primeira mensagem da turma está na tela. */
const threadLoaded = () => screen.findByText('Lucas Ferreira');
/** Deixa passar um quadro (a conversa repete a rolagem até o fim no seguinte). */
const nextFrame = () =>
  act(
    () => new Promise<void>(resolve => requestAnimationFrame(() => resolve())),
  );
/** Rolagem da conversa: 1000 de conteúdo numa área visível de 400. */
const scrollChat = (y: number) =>
  fireEvent.scroll(screen.getByTestId('chat-scroll'), {
    nativeEvent: {
      contentOffset: { y },
      contentSize: { height: 1000 },
      layoutMeasurement: { height: 400 },
    },
  });

/** O que o servidor responde: por turma, a última mensagem e as novas. */
const answer =
  (known: Record<string, Pick<ThreadSummary, 'last' | 'unread'>> = {}) =>
  async (threads: ReadThread[]): Promise<ThreadSummary[]> =>
    threads.map(({ thread }) => ({
      thread,
      ...(known[thread.subjectId] ?? { last: null, unread: 0 }),
    }));

beforeEach(() => {
  onlineManager.setOnline(true);
  client = createTestQueryClient();
  mockFocused = true;
  mockReads = new MuralReadRecords(
    createStore() as unknown as PreferencesStore,
  );
  mockSummary.mockReset().mockImplementation(answer());
  mockMessages.mockReset().mockResolvedValue(THREAD);
  mockPost.mockReset().mockResolvedValue(THREAD[0]);
  mockSchedule = {
    data: [
      { class: SUBJECT },
      { class: SUBJECT },
      {
        class: {
          ...SUBJECT,
          id: 'IME02-10871',
          name: 'Compiladores',
          class: '1',
        },
      },
      {
        class: {
          ...SUBJECT,
          id: 'IME02-10905',
          name: 'Ética e Computação',
          status: 'CANCELED',
        },
      },
    ],
    error: null,
    isLoading: false,
    isFetching: false,
    isPaused: false,
    refetch: jest.fn().mockResolvedValue(undefined),
  };
});
afterEach(() => {
  client.clear();
});

describe('subject chat', () => {
  it('shows the class header, day separators and own messages as "Você"', async () => {
    await renderChat();
    expect(await threadLoaded()).toBeOnTheScreen();
    expect(mockMessages).toHaveBeenCalledWith(
      { subjectId: SUBJECT.id, classNumber: '2', period: '2026.2' },
      expect.anything(),
    );
    expect(
      screen.getByRole('header', { name: 'Sistemas Distribuídos' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Turma 2 · 2026.2')).toBeOnTheScreen();
    expect(
      screen.getByRole('header', { name: dayLabel(day(4, 21), new Date()) }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('header', { name: dayLabel(day(3, 8), new Date()) }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Você')).toBeOnTheScreen();
    expect(screen.getByText('21:14')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Mensagem de você, 08:15. Alguém tem os slides?',
      }),
    ).toBeOnTheScreen();
  });

  it('opens the messages of another period from the button by the name', async () => {
    const user = userEvent.setup();
    await renderChat();
    await threadLoaded();
    mockMessages.mockResolvedValue([]);
    await user.press(screen.getByRole('button', { name: 'Outros períodos' }));
    expect(
      await screen.findByRole('radio', { name: /^2026\.2/ }),
    ).toBeChecked();
    await user.press(screen.getByRole('radio', { name: /^2026\.1/ }));
    expect(await screen.findByText('Turma 2 · 2026.1')).toBeOnTheScreen();
    expect(mockMessages).toHaveBeenLastCalledWith(
      { subjectId: SUBJECT.id, classNumber: '2', period: '2026.1' },
      expect.anything(),
    );
  });

  describe('what the student saw', () => {
    const readThreads = async () => (await mockReads.load('account-a')).read;

    it('is kept with the date of the newest message', async () => {
      await renderChat();
      await threadLoaded();
      await waitFor(async () =>
        expect(await readThreads()).toEqual({
          '2026.2/IME02-10892/2': THREAD[2].createdAt,
        }),
      );
    });

    it('does not count behind another screen', async () => {
      mockFocused = false;
      await renderChat();
      await threadLoaded();
      expect(await readThreads()).toEqual({});
    });
  });

  describe('copying a message', () => {
    const originalOS = Platform.OS;
    const versionDescriptor = Object.getOwnPropertyDescriptor(
      Platform,
      'Version',
    );
    const setPlatform = (os: 'ios' | 'android', version: number) => {
      Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
      Object.defineProperty(Platform, 'Version', {
        get: () => version,
        configurable: true,
      });
    };
    const copyMessage = async () => {
      await renderChat();
      await userEvent.setup().press(
        await screen.findByRole('button', {
          name: 'Mensagem de Beatriz Nunes, 08:02. P2 confirmada para 24/11.',
        }),
      );
      expect(Clipboard.setString).toHaveBeenCalledWith(
        'P2 confirmada para 24/11.',
      );
    };
    const showSuccess = jest.spyOn(snackbar, 'success');
    const expectCopiedSnackbar = () =>
      expect(showSuccess).toHaveBeenCalledWith(
        'Copiado com sucesso!',
        'O texto foi copiado para a área de transferência.',
      );

    afterEach(() => {
      Object.defineProperty(Platform, 'OS', {
        value: originalOS,
        configurable: true,
      });
      if (versionDescriptor) {
        Object.defineProperty(Platform, 'Version', versionDescriptor);
      }
    });

    it('copies the tapped message and confirms it with a toast (iOS)', async () => {
      setPlatform('ios', 17);
      await copyMessage();
      expectCopiedSnackbar();
    });

    it('confirms it with a toast below Android 13 (API 32)', async () => {
      setPlatform('android', 32);
      await copyMessage();
      expectCopiedSnackbar();
    });

    it('leaves the confirmation to the system from Android 13 on (API 33)', async () => {
      setPlatform('android', 33);
      await copyMessage();
      expect(showSuccess).not.toHaveBeenCalled();
    });
  });

  it('sends the typed message and clears the composer', async () => {
    const user = userEvent.setup();
    await renderChat();
    await threadLoaded();
    const send = () => screen.getByRole('button', { name: 'Enviar mensagem' });
    expect(send()).toBeDisabled();
    await user.type(screen.getByLabelText('Mensagem'), '  Até amanhã  ');
    expect(send()).toBeEnabled();
    await user.press(send());
    await waitFor(() => expect(mockMessages).toHaveBeenCalledTimes(2));
    expect(mockPost).toHaveBeenCalledWith(
      { subjectId: SUBJECT.id, classNumber: '2', period: '2026.2' },
      '  Até amanhã  ',
    );
    expect(screen.getByLabelText('Mensagem')).toHaveDisplayValue('');
  });

  it('keeps the keyboard up while sending and ignores a second send', async () => {
    const user = userEvent.setup();
    let delivered!: () => void;
    mockPost.mockReturnValueOnce(
      new Promise<Message>(resolve => {
        delivered = () => resolve(THREAD[0]);
      }),
    );
    await renderChat();
    await threadLoaded();
    const input = () => screen.getByLabelText('Mensagem');
    await user.type(input(), 'Até amanhã');
    await user.press(screen.getByRole('button', { name: 'Enviar mensagem' }));
    expect(
      screen.getByRole('button', { name: 'Enviar mensagem' }),
    ).toBeDisabled();
    // desabilitar o campo tiraria o foco e fecharia o teclado
    expect(input()).toBeEnabled();
    // o "enviar" do teclado durante o envio não manda de novo
    await fireEvent(input(), 'submitEditing');
    // o aluno começa a próxima mensagem antes de o envio terminar
    await user.type(input(), ' Valeu!');
    await act(async () => delivered());
    await waitFor(() => expect(mockMessages).toHaveBeenCalledTimes(2));
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledWith(expect.anything(), 'Até amanhã');
    // sai do campo só o que foi enviado
    expect(input()).toHaveDisplayValue(' Valeu!');
  });

  it('follows the conversation to the sent message, even after scrolling up', async () => {
    const user = userEvent.setup();
    // instâncias do ScrollView simulado compartilham os métodos do protótipo
    const scrollToEnd = jest.mocked(ScrollView.prototype.scrollToEnd);
    await renderChat();
    await threadLoaded();
    const grow = async (height: number) => {
      await fireEvent(
        screen.getByTestId('chat-scroll'),
        'contentSizeChange',
        412,
        height,
      );
      await nextFrame();
    };

    // o aluno sobe para ler mensagens antigas: conteúdo novo não o arrasta
    await scrollChat(100);
    scrollToEnd.mockClear();
    await grow(1100);
    expect(scrollToEnd).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Mensagem'), 'Até amanhã');
    await user.press(screen.getByRole('button', { name: 'Enviar mensagem' }));
    await waitFor(() => expect(scrollToEnd).toHaveBeenCalled());
    await waitFor(() => expect(mockMessages).toHaveBeenCalledTimes(2));
    // deixa a repetição do envio passar antes de contar a do crescimento
    await nextFrame();

    // a mensagem enviada chega e aumenta a conversa: ela vai até o fim, e
    // repete no quadro seguinte, quando o novo tamanho já está montado
    scrollToEnd.mockClear();
    await grow(1240);
    expect(scrollToEnd).toHaveBeenCalledTimes(2);
  });

  describe('past midnight', () => {
    beforeEach(() => {
      jest.useFakeTimers({ now: new Date(2026, 9, 12, 23, 59) });
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    it('moves "Hoje" to the new day while the conversation stays open', async () => {
      mockMessages.mockResolvedValue([
        message(
          'm1',
          new Date(2026, 9, 12, 21, 14),
          'Lucas Ferreira',
          'Boa noite, turma.',
        ),
      ]);
      await renderChat();
      expect(
        await screen.findByRole('header', { name: 'Hoje' }),
      ).toBeOnTheScreen();
      // 00:00 do dia seguinte, com a conversa ainda montada
      await act(() => jest.advanceTimersByTimeAsync(60_000));
      expect(screen.getByRole('header', { name: 'Ontem' })).toBeOnTheScreen();
      expect(
        screen.queryByRole('header', { name: 'Hoje' }),
      ).not.toBeOnTheScreen();
    });
  });

  it('pins the day label under the fixed header instead of cutting it', async () => {
    await renderChat();
    await threadLoaded();
    const days = screen.getAllByTestId('chat-day');
    expect(days).toHaveLength(2);
    await fireEvent.layout(days[0], { y: 0, height: 200 });
    await fireEvent.layout(days[1], { y: 208, height: 150 });
    // a etiqueta grudada repete o separador e fica fora da acessibilidade
    const sticky = () =>
      screen.queryByTestId('chat-sticky-day', { includeHiddenElements: true });
    const first = dayLabel(day(4, 21), new Date());
    const second = dayLabel(day(3, 8), new Date());

    await scrollChat(0);
    expect(sticky()).not.toBeOnTheScreen();
    await scrollChat(100);
    expect(sticky()).toHaveTextContent(first);
    // faixa opaca: o separador original e os balões passam por baixo dela
    expect(sticky()).toHaveStyle({
      backgroundColor: LIGHT.colors.background,
      left: 0,
      right: 0,
    });
    await scrollChat(230);
    expect(sticky()).toHaveTextContent(second);
  });

  it('invites the class to an empty thread, with the subject and the turma', async () => {
    mockCanInvite = true;
    mockMessages.mockResolvedValueOnce([]);
    await renderChat();
    expect(
      await screen.findByText('A turma ainda não está aqui?'),
    ).toBeOnTheScreen();
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Convidar a turma' }));
    expect(
      await screen.findByText(
        'Abri o mural de Sistemas Distribuídos (turma 2) no AO UERJ. Entra lá pra gente trocar material, links e datas de prova:',
      ),
    ).toBeOnTheScreen();
  });

  it('shows the hint for an empty thread and the error with retry', async () => {
    mockMessages.mockResolvedValueOnce([]);
    await renderChat();
    expect(
      await screen.findByText(
        'Compartilhe informações da turma, como grupos, links, materiais e datas de prova.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: 'Convidar a turma' }),
    ).toBeNull();
    await screen.unmount();
    client.clear();

    mockMessages.mockReset().mockRejectedValueOnce(new Error('falhou'));
    await renderChat();
    const retry = await screen.findByRole('button', {
      name: 'Tentar novamente',
    });
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    mockMessages.mockResolvedValueOnce(THREAD);
    await userEvent.setup().press(retry);
    expect(await threadLoaded()).toBeOnTheScreen();
    expect(mockMessages).toHaveBeenCalledTimes(2);
  });
});

describe('subject list', () => {
  /** Linhas da lista: cada uma abre o mural da turma. */
  const rows = () => screen.getAllByHintText('Abre o mural da turma');
  const names = () => rows().map(row => row.props.accessibilityLabel);
  const listed = () => screen.findAllByHintText('Abre o mural da turma');
  const QUIET = 'Ainda sem mensagens';
  const COMPILERS = 'IME02-10871';
  const said = (offset: number, authorName: string, text: string) =>
    message('last', day(offset, 9), authorName, text);

  it('lists each attended class once, without the canceled ones', async () => {
    const onSubjectPress = jest.fn();
    await renderList(onSubjectPress);
    await listed();
    expect(screen.getByRole('header', { name: QUIET })).toBeOnTheScreen();
    expect(rows()).toHaveLength(2);
    expect(screen.getByText('Sistemas Distribuídos')).toBeOnTheScreen();
    expect(screen.queryByText('Ética e Computação')).not.toBeOnTheScreen();
    await userEvent.setup().press(rows()[1]);
    expect(onSubjectPress).toHaveBeenCalledWith(
      expect.objectContaining({ id: COMPILERS, class: '1' }),
    );
    // uma leitura só, e nenhuma conversa inteira
    expect(mockSummary).toHaveBeenCalledTimes(1);
    expect(mockSummary).toHaveBeenCalledWith(
      [
        {
          thread: { subjectId: SUBJECT.id, classNumber: '2', period: '2026.2' },
          since: expect.any(String),
        },
        {
          thread: { subjectId: COMPILERS, classNumber: '1', period: '2026.2' },
          since: expect.any(String),
        },
      ],
      expect.anything(),
    );
    expect(mockMessages).not.toHaveBeenCalled();
  });

  it('puts the threads with messages first, the newest on top', async () => {
    mockSummary.mockImplementation(
      answer({
        [SUBJECT.id]: { last: said(3, 'MARINA ALBUQUERQUE', 'Oi'), unread: 0 },
        [COMPILERS]: {
          last: said(1, 'BIA FIGURANTE', 'Valeu\npelo aviso!'),
          unread: 2,
        },
      }),
    );
    await renderList();
    await listed();
    expect(names()).toEqual([
      'Compiladores, 2 mensagens novas, Bia: Valeu pelo aviso!, ontem',
      expect.stringMatching(/^Sistemas Distribuídos, Você: Oi, /),
    ]);
    expect(within(rows()[0]).getByText('2')).toBeOnTheScreen();
    // todas têm mensagem: não há o que separar
    expect(screen.queryByText(QUIET)).not.toBeOnTheScreen();
  });

  it('is up to date when the student comes back from a thread', async () => {
    mockSummary.mockImplementation(
      answer({
        [SUBJECT.id]: { last: said(4, 'LUCAS FERREIRA', 'Grupo'), unread: 1 },
      }),
    );
    await renderList();
    await listed();
    expect(names()[0]).toMatch(/1 mensagem nova, Lucas: Grupo/);
    await screen.unmount();

    await renderChat();
    await threadLoaded();
    await waitFor(async () =>
      expect((await mockReads.load('account-a')).read).not.toEqual({}),
    );
    await screen.unmount();

    // a resposta antiga ainda está guardada, e a lista não repete o que ele viu
    mockSummary.mockReturnValue(new Promise(() => undefined));
    await renderList();
    await listed();
    expect(names()[0]).toMatch(
      /^Sistemas Distribuídos, Você: Alguém tem os slides\?, /,
    );
  });

  it('tells two classes of the same subject apart', async () => {
    mockSchedule = {
      ...mockSchedule,
      data: [{ class: SUBJECT }, { class: { ...SUBJECT, class: '3' } }],
    };
    await renderList();
    await listed();
    expect(
      screen.getByText('Sistemas Distribuídos · Turma 2'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Sistemas Distribuídos · Turma 3'),
    ).toBeOnTheScreen();
  });

  it('follows the suggested period into a new semester while the list stays open', async () => {
    jest.useFakeTimers({ now: new Date(2026, 5, 30, 23, 59) });
    // sem o período do portal, vale a sugestão pelo calendário
    const portalPeriod = ACCOUNT.period;
    ACCOUNT.period = '';
    const asked = () =>
      (mockSummary.mock.lastCall![0] as ReadThread[])[0].thread.period;
    try {
      await renderList();
      await listed();
      expect(asked()).toBe('2026.1');
      // 1º de julho: a sugestão passa a 2026.2
      await act(() => jest.advanceTimersByTimeAsync(60_000));
      expect(asked()).toBe('2026.2');
    } finally {
      ACCOUNT.period = portalPeriod;
      jest.useRealTimers();
    }
  });

  it('opens the classes without saying they are quiet when it could not read them', async () => {
    mockSummary.mockRejectedValueOnce(new Error('falhou'));
    await renderList();
    expect(
      await screen.findByText('As últimas mensagens não carregaram.'),
    ).toBeOnTheScreen();
    expect(rows()).toHaveLength(2);
    expect(screen.queryByText(QUIET)).not.toBeOnTheScreen();
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(
      await screen.findByRole('header', { name: QUIET }),
    ).toBeOnTheScreen();
    expect(
      screen.queryByText('As últimas mensagens não carregaram.'),
    ).not.toBeOnTheScreen();
  });

  it('says why a suspended account sees no messages', async () => {
    mockSummary.mockRejectedValue(
      new AppError('STUDENT_BANNED', 'Suspensa até 20/10.'),
    );
    await renderList();
    expect(await screen.findByText('Suspensa até 20/10.')).toBeOnTheScreen();
  });

  it('lists the classes offline, from the saved schedule', async () => {
    onlineManager.setOnline(false);
    await renderList();
    await listed();
    expect(rows()).toHaveLength(2);
    expect(screen.queryByText(QUIET)).not.toBeOnTheScreen();
    expect(screen.getByText(/^Sem conexão/)).toBeOnTheScreen();
  });

  it('shows skeleton, empty and error states', async () => {
    mockSchedule = { ...mockSchedule, data: undefined, isLoading: true };
    await renderList();
    expect(screen.getByLabelText('Carregando disciplinas…')).toBeOnTheScreen();
    await screen.unmount();

    // a grade chegou, as mensagens não: ainda não dá para dizer onde há
    mockSchedule = {
      ...mockSchedule,
      data: [{ class: SUBJECT }],
      isLoading: false,
    };
    mockSummary.mockReturnValueOnce(new Promise(() => undefined));
    await renderList();
    expect(screen.getByLabelText('Carregando disciplinas…')).toBeOnTheScreen();
    await screen.unmount();

    mockSchedule = { ...mockSchedule, data: [] };
    await renderList();
    expect(
      screen.getByText(
        'Parece que você não está inscrito em nenhuma disciplina no momento.',
      ),
    ).toBeOnTheScreen();
    await screen.unmount();

    mockSchedule = {
      ...mockSchedule,
      data: undefined,
      error: new Error('Portal fora do ar.'),
    };
    await renderList();
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(mockSchedule.refetch).toHaveBeenCalled();
  });
});
