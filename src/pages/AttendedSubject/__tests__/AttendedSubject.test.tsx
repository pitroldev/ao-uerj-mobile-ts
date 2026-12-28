import React from 'react';
import {
  act,
  fireEvent,
  screen,
  userEvent,
  waitFor,
  within,
} from '@testing-library/react-native';

import { snackbar } from '@components/ui';
import type {
  AttendedClassesSchedule,
  ClassGrade,
} from '@root/modules/academics/domain/models';
import type { AcademicTerm } from '@root/modules/academics/domain/rules/term';
import { AttendanceRecords } from '@root/modules/attendance/application/AttendanceRecords';
import type { Absence } from '@root/modules/attendance/domain/attendance';
import { MuralReadRecords } from '@root/modules/community/application/MuralReadRecords';
import type {
  ReadThread,
  ThreadSummary,
} from '@root/modules/community/domain/models';
import { EvaluationRecords } from '@root/modules/evaluations/application/EvaluationRecords';
import type { Evaluation } from '@root/modules/evaluations/domain/evaluations';
import type { PreferencesStore } from '@root/modules/identity/application/PreferencesStore';
import { createStore } from '@root/modules/notifications/application/__tests__/fakes';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '@root/modules/notifications/domain/preferences';
import { AppError } from '@root/shared/errors/AppError';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import {
  answers,
  lesson,
  option,
  room,
  roomsFixture,
} from '@root/test-utils/rooms';
import { headerStore } from '@templates/Header/headerStore';

import { AttendedSubjectPage } from '../AttendedSubject';

/** Terça, 13/10/2026: a aula das 8:50 às 10:30 está acontecendo. */
const DURING = new Date(2026, 9, 13, 10, 5);
/** Quarta: a próxima é na quinta. */
const DAY_OFF = new Date(2026, 9, 14, 10, 5);
let mockNow: Date;

const makeQuery = <T,>(data: T | undefined, fields: object = {}) => ({
  data,
  error: null as unknown,
  isLoading: false,
  isPaused: false,
  isFetching: false,
  dataUpdatedAt: data === undefined ? 0 : 1700000000000,
  refetch: jest.fn(async () => undefined),
  ...fields,
});
let mockSchedule: ReturnType<typeof makeQuery<AttendedClassesSchedule[]>>;
let mockGrades: ReturnType<typeof makeQuery<ClassGrade[]>>;
let mockDetails: { classes: object[] } | undefined;
let mockOnline: boolean;
let mockLoads: Map<string, { credits: number; workload: number }>;
let mockDisabled: Set<string>;
let mockTerm: AcademicTerm | null;
let mockParams: { subjectId: string } | undefined;
const mockNavigate = jest.fn();
const mockSummary = jest.fn();

const mockAccount = {
  scope: 's',
  name: 'MARINA ALBUQUERQUE TEIXEIRA',
  matricula: '209912345678',
  period: '2026.2',
};
const mockNotifications = {
  supported: true,
  ready: true,
  permission: 'granted',
  remoteDisabled: false,
  preferences: DEFAULT_NOTIFICATION_PREFERENCES,
};
const servicesOf = (store: PreferencesStore) => ({
  attendance: new AttendanceRecords(store),
  evaluations: new EvaluationRecords(store),
  muralReads: new MuralReadRecords(store),
  community: { summary: mockSummary },
  identity: { getSnapshot: () => ({ account: mockAccount }) },
  notifications: {
    settings: {
      subscribe: () => () => undefined,
      getSnapshot: () => mockNotifications,
      evaluationsChanged: jest.fn(async () => undefined),
    },
  },
  rooms: roomsFixture({ scope: 's' }),
  studentSession: { supported: true },
});
let mockServices: ReturnType<typeof servicesOf>;

jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => mockServices,
  useIdentity: () => ({ status: 'signedIn', account: mockAccount }),
}));
jest.mock('@root/modules/academics/presentation/queries', () => {
  const { AppError: MockAppError } = jest.requireActual<
    typeof import('@root/shared/errors/AppError')
  >('@root/shared/errors/AppError');
  return {
    useSchedule: () => mockSchedule,
    useGrades: () => mockGrades,
    useSubjectDetails: () => ({ data: mockDetails }),
    isPortalBlocked: (error: unknown) =>
      error instanceof MockAppError && error.code === 'POSSIBLY_BLOCKED',
  };
});
jest.mock('@root/modules/academics/presentation/useOnlineStatus', () => ({
  useOnlineStatus: () => mockOnline,
}));
jest.mock('@root/modules/academics/presentation/useSubjectLoads', () => ({
  useSubjectLoads: () => ({ loads: mockLoads, loading: false, failed: false }),
}));
jest.mock('@root/modules/delivery/presentation/FeatureGate', () => ({
  useDisabledRoutes: () => mockDisabled,
}));
jest.mock('@root/modules/delivery/presentation/useAcademicTerm', () => ({
  useAcademicTerm: () => mockTerm,
}));
jest.mock('@features/AttendedClassesSchedule/useNow', () => ({
  useNow: () => mockNow,
}));
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    useRoute: () => ({ params: mockParams }),
    useFocusEffect: (effect: () => void | (() => void)) =>
      useEffect(effect, [effect]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const M3 = 530;
const M5 = 640;
const LOC_D = 'Pav. João Lyra Filho · 6º andar · Sala 6113 D';
const LOC_F = 'Pav. João Lyra Filho · 5º andar · Sala 5098 F';
const COMP = { id: 'IME02-10871', name: 'Compiladores' };
const OTIM = { id: 'IME04-10933', name: 'Otimização Combinatória' };
const compiladores = (day: number, location = LOC_D) =>
  lesson({ ...COMP, day, start: M3, end: 630, location });
const TERM: AttendedClassesSchedule[] = [
  compiladores(2),
  compiladores(4),
  lesson({ ...OTIM, day: 3, start: M5, end: 740 }),
];
/** Estágio, TCC: o Aluno Online manda a disciplina sem hora. */
const untimed = (location = ''): AttendedClassesSchedule => ({
  ...lesson({
    id: 'IME02-10950',
    name: 'Projeto Final',
    day: 0,
    start: -1,
    end: -1,
    location,
  }),
  startTimeAlias: '',
  endTimeAlias: '',
});
const gradesOf = (
  subject: typeof COMP,
  grades: Partial<ClassGrade['grades']>,
): ClassGrade => ({
  ...subject,
  class: '1',
  grades: { p1: null, p2: null, pf: null, result: null, ...grades },
});
const evaluation = (fields: Partial<Evaluation> = {}): Evaluation => ({
  id: 'e1',
  subjectId: '10871',
  subjectName: 'Compiladores',
  type: 'P2',
  date: '2026-10-20',
  time: M3,
  note: '',
  reminders: ['eve'],
  earlyTime: 20 * 60,
  dayTime: 7 * 60,
  done: false,
  ...fields,
});
const absence = (date: string, start = M3): Absence => ({
  subjectId: '10871',
  date,
  start,
  end: start + 100,
  slots: 2,
});

/** O que o aparelho guardou antes de a tela abrir. */
function device({
  absences = [],
  evaluations = [],
}: { absences?: Absence[]; evaluations?: Evaluation[] } = {}) {
  mockServices = servicesOf(
    createStore({
      's/attendance': { version: 1, periods: { '2026.2': absences } },
      's/evaluations': { version: 1, periods: { '2026.2': evaluations } },
      's/mural-reads': {
        version: 1,
        since: '2026-10-01T00:00:00.000Z',
        read: {},
      },
    }) as unknown as PreferencesStore,
  );
}
const open = (subjectId = COMP.id) => {
  mockParams = { subjectId };
  return renderWithProviders(<AttendedSubjectPage />, {
    queryClient: createTestQueryClient(),
  });
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** A folha aberta com este título (o `Modal` só existe enquanto ela abre). */
const sheet = (title: string) =>
  screen.container
    .queryAll(node => node.type === 'Modal')
    .find(modal => within(modal).queryByRole('header', { name: title })) ??
  null;
const threads = (
  answer: (thread: ReadThread['thread']) => Partial<ThreadSummary>,
) =>
  mockSummary.mockImplementation(async (asked: ReadThread[]) =>
    asked.map(({ thread }) => ({
      thread,
      last: null,
      unread: 0,
      ...answer(thread),
    })),
  );

beforeEach(async () => {
  mockNow = DURING;
  mockSchedule = makeQuery(TERM);
  mockGrades = makeQuery([gradesOf(COMP, { p1: 6 }), gradesOf(OTIM, {})]);
  mockDetails = {
    classes: [
      { classNumber: 2, teachers: ['Outra Pessoa'] },
      { classNumber: 1, teachers: ['Bruno Fictício'] },
    ],
  };
  mockOnline = true;
  mockLoads = new Map([['10871', { credits: 4, workload: 60 }]]);
  mockDisabled = new Set();
  // sexta, 9 de outubro, sem aula; o período vai até fevereiro
  mockTerm = {
    period: '2026.2',
    from: '2026-09-28',
    until: '2027-02-13',
    breaks: [
      { from: '2026-10-09', until: '2026-10-09' },
      { from: '2026-10-29', until: '2026-10-29' },
    ],
  };
  mockNavigate.mockReset();
  mockSummary.mockReset();
  threads(() => ({}));
  device();
  await mockServices.rooms.load();
});

describe('the class', () => {
  it('names the subject, the group and the teacher, and shows the class of now', async () => {
    await open();
    expect(screen.getByRole('header', { name: 'Compiladores' })).toBeVisible();
    expect(screen.getByText('Turma 1 · Bruno Fictício')).toBeVisible();
    expect(screen.getByText('Ter e Qui · M3–M4 · 8:50–10:30')).toBeVisible();
    expect(screen.getByRole('header', { name: 'Aula atual' })).toBeVisible();
    expect(screen.getByText('Faltam 25 min')).toBeVisible();
    expect(screen.getByText('Sala\u00a06113\u00a0D')).toBeVisible();
    expect(screen.getByText('Pav. João Lyra Filho · 6º andar')).toBeVisible();
  });

  it('opens the room on the map, with the way back', async () => {
    await open();
    await fireEvent.press(button('Ver sala de Compiladores no mapa'));
    expect(mockNavigate).toHaveBeenCalledWith('Mapa', {
      location: LOC_D,
      subjectId: COMP.id,
      sourceRoute: 'Disciplina',
    });
  });

  it('shows the next class and, one by one, the days in another room', async () => {
    mockNow = DAY_OFF;
    mockSchedule = makeQuery([compiladores(2, LOC_F), compiladores(4)]);
    await open();
    expect(screen.getByRole('header', { name: 'Próxima aula' })).toBeVisible();
    expect(screen.getByText('Quinta')).toBeVisible();
    expect(screen.getByText('Sala\u00a06113\u00a0D')).toBeVisible();
    expect(screen.getByLabelText(/^Terça, 8:50: .*Sala 5098 F/)).toBeVisible();
  });

  it('notes the room that Aluno Online does not have', async () => {
    const user = userEvent.setup();
    await open(OTIM.id);
    expect(screen.getByText('Sala não informada')).toBeVisible();
    expect(screen.queryByText('Ver no mapa')).toBeNull();
    await user.press(button('Anotar sala de Otimização Combinatória'));
    const notes = sheet('Anotar salas')!;
    await fireEvent.changeText(
      within(notes).getByLabelText('Sala de quarta, 10:40'),
      '5098 F',
    );
    await user.press(within(notes).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(sheet('Anotar salas')).toBeNull());
    expect(screen.getByText('Sala\u00a05098\u00a0F')).toBeVisible();
    expect(screen.getByText('Você anotou')).toBeVisible();
    // com a sala, o mapa entra, e a troca vira o lápis
    expect(button('Ver sala de Otimização Combinatória no mapa')).toBeVisible();
    expect(button('Trocar sala de Otimização Combinatória')).toBeVisible();
  });

  it('notes the room that is missing on another day in the row of that day', async () => {
    const user = userEvent.setup();
    // hoje, terça, tem sala no Aluno Online; quinta, não
    mockSchedule = makeQuery([compiladores(2), compiladores(4, '')]);
    await open();
    expect(screen.getByText('Sala\u00a06113\u00a0D')).toBeVisible();
    expect(screen.getByText('Sala não informada')).toBeVisible();
    expect(screen.getAllByText('Anotar sala')).toHaveLength(1);
    await user.press(button('Anotar sala de Compiladores'));
    const notes = sheet('Anotar salas')!;
    await fireEvent.changeText(
      within(notes).getByLabelText('Sala de quinta, 8:50'),
      '5098 F',
    );
    await user.press(within(notes).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(sheet('Anotar salas')).toBeNull());
    expect(
      await screen.findByLabelText(/^Quinta, 8:50: .*Sala 5098 F/),
    ).toBeVisible();
    expect(screen.queryByText('Anotar sala')).toBeNull();
    // e a que ele anotou se troca pelo lápis
    expect(button('Trocar sala de Compiladores')).toBeVisible();
  });

  it('asks whether the room a colleague wrote is right', async () => {
    const server = {
      list: jest.fn(async () => [
        {
          ...answers([option([room('5098 F', M5)], 1)], 3),
          subject: '10933',
          start: M5,
        },
      ]),
      answer: jest.fn(async () => undefined),
    };
    mockServices.rooms = roomsFixture({ scope: 's', server });
    await mockServices.rooms.load();
    await open(OTIM.id);
    expect(
      await screen.findByText('Um colega da turma anotou. É isso?'),
    ).toBeVisible();
    // a resposta vem primeiro: sem "Anotar sala" ao lado
    expect(screen.queryByText('Anotar sala')).toBeNull();
    await fireEvent.press(button(/^É isso/));
    expect(server.answer).toHaveBeenCalled();
  });

  it('flags the exam in the class', async () => {
    device({ evaluations: [evaluation({ date: '2026-10-13' })] });
    await open();
    expect(await screen.findByText('P2 nesta aula')).toBeVisible();
  });
});

describe('the grades', () => {
  it('shows the grade still needed, in words for a screen reader', async () => {
    await open();
    expect(screen.getByRole('header', { name: 'Notas' })).toBeVisible();
    expect(screen.getByText('8,0 na P2 dispensa a PF')).toBeVisible();
    expect(screen.getByLabelText('P1: nota 6,0, Atenção')).toBeVisible();
    expect(screen.getByText('média 7')).toBeVisible();
  });

  it('says the average the final exam starts from', async () => {
    mockGrades = makeQuery([gradesOf(COMP, { p1: 5, p2: 6 })]);
    await open();
    expect(screen.getByText('Precisa de 4,5 na PF')).toBeVisible();
    expect(
      screen.getByLabelText(
        'P1: nota 5,0, Atenção. P2: nota 6,0, Atenção. média das provas 5,5',
      ),
    ).toBeVisible();
  });

  it('leaves the section out before the first grade', async () => {
    await open(OTIM.id);
    expect(screen.queryByRole('header', { name: 'Notas' })).toBeNull();
  });

  it('offers another try when only the grades failed', async () => {
    mockGrades = makeQuery<ClassGrade[]>(undefined, {
      error: new Error('falhou'),
    });
    await open();
    expect(screen.getByText('As notas não carregaram.')).toBeVisible();
    await fireEvent.press(button('Tentar novamente'));
    expect(mockGrades.refetch).toHaveBeenCalledTimes(1);
  });
});

const checkbox = (name: string | RegExp) =>
  screen.getByRole('checkbox', { name });
const absences = (text: string) => screen.findByLabelText(`Faltas: ${text}`);
/** O dia comum que vem não é lido em voz alta, mas se toca. */
const plainDay = (day: string) =>
  screen.getByText(day, { includeHiddenElements: true });

describe('the absences', () => {
  it('marks the absence of today in one touch, and undoes it', async () => {
    const user = userEvent.setup();
    await open();
    expect(await absences('0 de 15 tempos')).toBeVisible();
    const today = checkbox('Faltei: terça, 13 de outubro, hoje');
    expect(today).not.toBeChecked();
    await user.press(today);
    expect(
      await absences('2 de 15 tempos. Ainda pode faltar 13 (6 aulas)'),
    ).toBeVisible();
    expect(checkbox('Faltei: terça, 13 de outubro, hoje')).toBeChecked();
    await user.press(checkbox('Faltei: terça, 13 de outubro, hoje'));
    expect(await absences('0 de 15 tempos')).toBeVisible();
  });

  it('marks a class of another day, and never a holiday', async () => {
    const user = userEvent.setup();
    mockSchedule = makeQuery([compiladores(2), compiladores(5)]);
    await open();
    await user.press(checkbox('Faltei: terça, 6 de outubro'));
    expect(
      await absences('2 de 15 tempos. Ainda pode faltar 13 (6 aulas)'),
    ).toBeVisible();
    // sexta, 2 de outubro, teve aula; dia 9 foi feriado
    expect(checkbox('Faltei: sexta, 2 de outubro')).toBeVisible();
    expect(screen.queryByRole('checkbox', { name: /9 de outubro/ })).toBeNull();
    expect(plainDay('9')).toBeTruthy();
  });

  it('says when the absence was not saved', async () => {
    const error = jest.spyOn(snackbar, 'error');
    await open();
    jest
      .spyOn(mockServices.attendance, 'mark')
      .mockRejectedValue(new Error('disco cheio'));
    await fireEvent.press(checkbox('Faltei: quinta, 8 de outubro'));
    await waitFor(() =>
      expect(error).toHaveBeenCalledWith(
        'Não foi possível salvar a falta.',
        'Tente de novo.',
      ),
    );
    expect(await absences('0 de 15 tempos')).toBeVisible();
    error.mockRestore();
  });

  it('asks which class was missed on a day with two', async () => {
    const user = userEvent.setup();
    mockSchedule = makeQuery([
      compiladores(2),
      lesson({ ...COMP, day: 2, start: 860, end: 960, location: LOC_D }),
    ]);
    await open();
    await user.press(button('Terça, 6 de outubro, 2 aulas'));
    const day = sheet('Terça, 6 de outubro')!;
    await user.press(
      within(day).getByRole('checkbox', { name: /14:20–16:00/ }),
    );
    expect(
      await screen.findByRole('button', {
        name: 'Terça, 6 de outubro, faltou a 1 de 2 aulas',
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
    expect(
      within(day).getByRole('checkbox', { name: /14:20–16:00/ }),
    ).toBeChecked();
    expect(
      within(day).getByRole('checkbox', { name: /8:50–10:30/ }),
    ).not.toBeChecked();
  });

  it('opens the recent classes and the rule by the squares', async () => {
    const user = userEvent.setup();
    device({ absences: [absence('2026-10-08')] });
    await open();
    await user.press(
      await absences('2 de 15 tempos. Ainda pode faltar 13 (6 aulas)'),
    );
    const recent = sheet('Compiladores')!;
    expect(
      within(recent).getByRole('checkbox', { name: /Quinta, 8 de outubro/ }),
    ).toBeChecked();
    expect(within(recent).getByText('75%')).toBeVisible();
  });

  it('warns at the limit, before the absence that fails the student', async () => {
    mockLoads = new Map([['10871', { credits: 1, workload: 16 }]]);
    device({ absences: [absence('2026-10-06'), absence('2026-10-08')] });
    await open();
    expect(
      await absences('4 de 4 tempos. No limite: a próxima falta reprova'),
    ).toBeVisible();
    expect(
      screen.getByText('No limite: a próxima falta reprova'),
    ).toBeVisible();
  });

  it('explains the calendar only until its first use', async () => {
    const user = userEvent.setup();
    const hint = 'Toque em um dia para marcar falta ou anotar prova.';
    await open();
    expect(screen.getByText(hint)).toBeVisible();
    await user.press(checkbox('Faltei: quinta, 8 de outubro'));
    await waitFor(() => expect(screen.queryByText(hint)).toBeNull());
  });

  it('opens the rest of the term, with its last day on the button', async () => {
    const user = userEvent.setup();
    await open();
    expect(screen.queryByText('Fevereiro')).toBeNull();
    await user.press(button('Ver até 13 de fevereiro'));
    expect(screen.getByText('Fevereiro')).toBeVisible();
    expect(button('Quinta, 11 de fevereiro, dia de aula')).toBeVisible();
    expect(screen.queryByText(/^Ver até/)).toBeNull();
    // o período começou há duas semanas: não há o que abrir para trás
    expect(screen.queryByText(/^Ver desde/)).toBeNull();
  });
});

describe('exams in the calendar', () => {
  let success: jest.SpyInstance;
  beforeEach(() => {
    success = jest.spyOn(snackbar, 'success');
  });
  afterEach(() => success.mockRestore());

  /** O aviso só sai depois que a folha desce; o calendário muda antes. */
  const told = (title: string, detail: string) =>
    waitFor(() => expect(success).toHaveBeenLastCalledWith(title, detail));

  /** Abre a folha do dia tocado no calendário. */
  const openDay = async (
    user: ReturnType<typeof userEvent.setup>,
    name: string,
    title: string,
  ) => {
    await user.press(await screen.findByRole('button', { name }));
    return within(sheet(title)!);
  };

  it('writes an exam down in one touch, at the time of the class', async () => {
    const user = userEvent.setup();
    await open();
    const day = await openDay(
      user,
      'Quinta, 22 de outubro, dia de aula',
      'Quinta, 22 de outubro',
    );
    expect(day.getByText('8:50 · Sala 6113 D')).toBeVisible();
    // a nota da P1 já saiu
    expect(day.queryByRole('togglebutton', { name: 'P1' })).toBeNull();
    await user.press(day.getByRole('togglebutton', { name: 'P2' }));
    expect(
      await screen.findByRole('button', {
        name: 'P2 · Quinta, 22/10, 8:50 · lembrete na véspera e no dia. Em 9 dias.',
      }),
    ).toBeVisible();
    expect(button('Quinta, 22 de outubro, P2')).toBeVisible();
    await told('P2 anotada', 'O lembrete vem na véspera e no dia.');
    await waitFor(() => expect(sheet('Quinta, 22 de outubro')).toBeNull());
  });

  it('moves the exam that was on another day, with its note', async () => {
    const user = userEvent.setup();
    device({ evaluations: [evaluation({ note: 'Capítulo 5' })] });
    await open();
    const day = await openDay(
      user,
      'Quinta, 22 de outubro, dia de aula',
      'Quinta, 22 de outubro',
    );
    await user.press(
      day.getByRole('togglebutton', {
        name: 'P2, anotada em 20/10. Mudar para este dia',
      }),
    );
    expect(
      await screen.findByRole('button', {
        name: /^P2 · Quinta, 22\/10, .*Capítulo 5$/,
      }),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: /^P2 · Terça/ })).toBeNull();
    expect(button('Terça, 20 de outubro, dia de aula')).toBeVisible();
    await told('P2 mudou para 22/10', 'O lembrete vem na véspera.');
  });

  it('marks the touch at once, before the device has saved it', async () => {
    const user = userEvent.setup();
    device({ evaluations: [evaluation()] });
    const { evaluations } = mockServices;
    const save = evaluations.save.bind(evaluations);
    let finish = () => {};
    const disk = new Promise<void>(resolve => {
      finish = resolve;
    });
    jest.spyOn(evaluations, 'save').mockImplementation(async (...args) => {
      await disk;
      return save(...args);
    });
    await open();
    const day = await openDay(
      user,
      'Quinta, 22 de outubro, dia de aula',
      'Quinta, 22 de outubro',
    );
    const chip = () =>
      day.getByRole('togglebutton', {
        name: 'P2, anotada em 20/10. Mudar para este dia',
      });
    await user.press(chip());
    expect(chip().props.accessibilityState).toMatchObject({ checked: true });
    expect(success).not.toHaveBeenCalled();

    await act(async () => finish());
    await waitFor(() => expect(success).toHaveBeenCalled());
  });

  it('changes what a day has, and erases it', async () => {
    const user = userEvent.setup();
    device({ evaluations: [evaluation()] });
    await open();
    let day = await openDay(
      user,
      'Terça, 20 de outubro, P2',
      'Terça, 20 de outubro',
    );
    expect(
      day.getByRole('togglebutton', { name: 'P2' }).props.accessibilityState,
    ).toMatchObject({ checked: true });
    await user.press(day.getByRole('togglebutton', { name: 'Trabalho' }));
    expect(
      await screen.findByRole('button', {
        name: /^Trabalho · Terça, 20\/10, até 23:59/,
      }),
    ).toBeVisible();
    await told('Trabalho anotado', 'O lembrete vem na véspera.');
    await waitFor(() => expect(sheet('Terça, 20 de outubro')).toBeNull());

    day = await openDay(
      user,
      'Terça, 20 de outubro, Trabalho',
      'Terça, 20 de outubro',
    );
    await user.press(day.getByRole('button', { name: 'Apagar Trabalho' }));
    expect(
      await screen.findByRole('button', {
        name: 'Terça, 20 de outubro, dia de aula',
      }),
    ).toBeVisible();
    await told('Trabalho apagado', 'O lembrete também saiu.');
  });

  it('asks the time only when there is no class on the day', async () => {
    const user = userEvent.setup();
    await open();
    // domingo: a entrega vale até o fim do dia
    await fireEvent.press(plainDay('18'));
    await user.press(
      within(sheet('Domingo, 18 de outubro')!).getByRole('togglebutton', {
        name: 'Trabalho',
      }),
    );
    expect(
      await screen.findByRole('button', {
        name: /^Trabalho · Domingo, 18\/10, até 23:59/,
      }),
    ).toBeVisible();
    await waitFor(() => expect(sheet('Domingo, 18 de outubro')).toBeNull());

    // sábado: a hora da prova só o aluno sabe
    await fireEvent.press(plainDay('24'));
    const saturday = within(sheet('Sábado, 24 de outubro')!);
    expect(saturday.getByText('Sem aula neste dia')).toBeVisible();
    await user.press(saturday.getByRole('togglebutton', { name: 'P2' }));
    await waitFor(() => expect(sheet('Nova avaliação')).not.toBeNull());
    expect(
      within(sheet('Nova avaliação')!).getByText(
        'Sábado, 24 de outubro. Sem aula nesse dia: confira o horário.',
      ),
    ).toBeVisible();
  });

  it('opens the complete form from the day', async () => {
    const user = userEvent.setup();
    device({ evaluations: [evaluation()] });
    await open();
    const day = await openDay(
      user,
      'Terça, 20 de outubro, P2',
      'Terça, 20 de outubro',
    );
    await user.press(day.getByText('Horário, lembretes e observação'));
    await waitFor(() => expect(sheet('Editar avaliação')).not.toBeNull());
  });

  it('lists the ones of a day with more than one', async () => {
    const user = userEvent.setup();
    device({
      evaluations: [evaluation(), evaluation({ id: 'e2', type: 'work' })],
    });
    await open();
    const day = await openDay(
      user,
      'Terça, 20 de outubro, P2, Trabalho',
      'Terça, 20 de outubro',
    );
    await user.press(day.getByText('Trabalho'));
    await waitFor(() => expect(sheet('Editar avaliação')).not.toBeNull());
  });

  it('shows the exam of a day that passed on its day', async () => {
    device({ evaluations: [evaluation({ date: '2026-10-06', type: 'P1' })] });
    await open();
    expect(
      await screen.findByRole('checkbox', {
        name: 'Faltei: terça, 6 de outubro, P1',
      }),
    ).toBeVisible();
  });
});

describe('exams, mural and syllabus', () => {
  it('lists only the exams of this subject, and opens one to edit', async () => {
    const user = userEvent.setup();
    device({
      evaluations: [
        evaluation(),
        evaluation({ id: 'e2', subjectId: '10933', type: 'P1' }),
        evaluation({ id: 'e3', date: '2026-10-06' }),
      ],
    });
    await open();
    const exam = await screen.findByRole('button', {
      name: 'P2 · Terça, 20/10, 8:50 · lembrete na véspera. Em 7 dias.',
    });
    expect(screen.queryByText(/^P1 ·/)).toBeNull();
    expect(screen.getAllByText(/^P2 ·/)).toHaveLength(1);
    await user.press(exam);
    expect(sheet('Editar avaliação')).not.toBeNull();
  });

  it('writes a new one down, already in this subject', async () => {
    const user = userEvent.setup();
    await open();
    await user.press(button('Anotar prova ou trabalho'));
    const form = sheet('Nova avaliação')!;
    await user.press(within(form).getByRole('button', { name: 'Salvar' }));
    expect(
      await screen.findByRole('button', { name: /^P\d · .*, 8:50/ }),
    ).toBeVisible();
  });

  it('shows the last message of the class and how many are new', async () => {
    threads(({ subjectId }) =>
      subjectId === COMP.id
        ? {
            last: {
              id: 'm1',
              text: 'A P2 cai o capítulo 5?',
              createdAt: '2026-10-13T12:00:00.000Z',
              authorName: 'Ana Fictícia',
            } as ThreadSummary['last'],
            unread: 2,
          }
        : {},
    );
    await open();
    const row = await screen.findByRole('button', {
      name: /^Mural da turma, 2 mensagens novas, .*A P2 cai o capítulo 5\?/,
    });
    await fireEvent.press(row);
    expect(mockNavigate).toHaveBeenCalledWith('Mural de Mensagens', {
      subjectId: COMP.id,
      sourceRoute: 'Disciplina',
    });
  });

  it('says the mural is empty only once the server answers', async () => {
    mockSummary.mockReturnValue(new Promise(() => undefined));
    await open();
    expect(button('Mural da turma')).toBeVisible();
    expect(screen.queryByText('Ainda sem mensagens')).toBeNull();
    await screen.unmount();

    threads(() => ({}));
    await open();
    expect(await screen.findByText('Ainda sem mensagens')).toBeVisible();
  });

  it.each(['turned off from afar', 'not in this device'])(
    'leaves the mural out when it is %s',
    async reason => {
      if (reason === 'not in this device')
        mockServices.studentSession.supported = false;
      else mockDisabled = new Set(['Mural de Mensagens']);
      await open();
      expect(screen.queryByText('Mural da turma')).toBeNull();
      expect(mockSummary).not.toHaveBeenCalled();
    },
  );

  it('opens the syllabus, with the way back', async () => {
    await open();
    const row = button(/^Ementa e requisitos/);
    expect(within(row).getByText(/4 créditos · 60 horas/)).toBeVisible();
    await fireEvent.press(row);
    expect(mockNavigate).toHaveBeenCalledWith('Pesquisa de Disciplinas', {
      subjectId: COMP.id,
      sourceRoute: 'Disciplina',
    });
  });
});

describe('subjects without a class to show', () => {
  it('leaves class and absences out when the subject has no fixed time', async () => {
    mockSchedule = makeQuery([...TERM, untimed(LOC_F)]);
    await open('IME02-10950');
    expect(screen.getByText('Sem horário fixo na grade')).toBeVisible();
    expect(screen.queryByRole('header', { name: /aula/i })).toBeNull();
    expect(screen.queryByRole('header', { name: 'Faltas' })).toBeNull();
    await fireEvent.press(button('Ver sala de Projeto Final no mapa'));
    expect(mockNavigate).toHaveBeenCalledWith('Mapa', {
      location: LOC_F,
      subjectId: 'IME02-10950',
      sourceRoute: 'Disciplina',
    });
  });

  it('says a subject was canceled, and keeps only the syllabus', async () => {
    const canceled = { ...compiladores(2) };
    canceled.class = { ...canceled.class, status: 'CANCELED' };
    mockSchedule = makeQuery([canceled]);
    mockGrades = makeQuery<ClassGrade[]>([]);
    await open();
    expect(screen.getByText('Cancelada')).toBeVisible();
    expect(button(/^Ementa e requisitos/)).toBeVisible();
    for (const text of ['Anotar prova ou trabalho', 'Mural da turma'])
      expect(screen.queryByText(text)).toBeNull();
    expect(screen.queryByRole('header', { name: 'Faltas' })).toBeNull();
  });

  it('follows the group the student moved to', async () => {
    const old = compiladores(2);
    old.class = { ...old.class, status: 'CANCELED' };
    const current = lesson({
      ...COMP,
      group: '2',
      day: 5,
      start: M3,
      end: 630,
      location: LOC_F,
    });
    mockSchedule = makeQuery([old, current]);
    await open();
    expect(screen.getByText('Turma 2 · Outra Pessoa')).toBeVisible();
    expect(screen.queryByText('Cancelada')).toBeNull();
    expect(screen.getByText('Sala\u00a05098\u00a0F')).toBeVisible();
  });

  it('says when the subject is not in the schedule', async () => {
    await open('IME02-99999');
    expect(
      screen.getByText('Esta disciplina não está na sua grade deste período.'),
    ).toBeVisible();
  });
});

describe('the states of the page', () => {
  it('waits for the schedule with a skeleton', async () => {
    mockSchedule = makeQuery<AttendedClassesSchedule[]>(undefined, {
      isLoading: true,
    });
    await open();
    expect(screen.getByLabelText('Carregando a disciplina…')).toBeBusy();
  });

  it('offers another try after an error, and explains the blocked portal', async () => {
    mockSchedule = makeQuery<AttendedClassesSchedule[]>(undefined, {
      error: new Error('falhou'),
    });
    await open();
    await fireEvent.press(button('Tentar novamente'));
    expect(mockSchedule.refetch).toHaveBeenCalledTimes(1);
    await screen.unmount();

    mockSchedule = makeQuery<AttendedClassesSchedule[]>(undefined, {
      error: new AppError('POSSIBLY_BLOCKED', 'fechado'),
    });
    await open();
    expect(screen.getByText(/UERJ/)).toBeVisible();
  });

  it('keeps the saved data offline, with a notice', async () => {
    mockOnline = false;
    await open();
    expect(
      screen.getByText(/^Sem conexão. Exibindo os últimos dados salvos/),
    ).toBeVisible();
    expect(screen.getByRole('header', { name: 'Compiladores' })).toBeVisible();
  });

  it('reads the schedule, the grades and the mural again when pulled', async () => {
    await open();
    await screen.findByText('Ainda sem mensagens');
    expect(mockSummary).toHaveBeenCalledTimes(1);
    const scroll = screen.container.queryAll(
      node => node.type === 'RCTScrollView',
    )[0];
    await act(async () => scroll.props.refreshControl.props.onRefresh());
    expect(mockSchedule.refetch).toHaveBeenCalledTimes(1);
    expect(mockGrades.refetch).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(mockSummary).toHaveBeenCalledTimes(2));
  });
});

it('goes back to Início by the arrow of the header', async () => {
  await open();
  const { onBack, backLabel } = headerStore.getSnapshot();
  expect(backLabel).toBe('Voltar para o Início');
  onBack!();
  expect(mockNavigate).toHaveBeenCalledWith('Início');
});

it('shows the other subject when the route changes', async () => {
  const { rerender } = await open();
  mockParams = { subjectId: OTIM.id };
  await rerender(<AttendedSubjectPage />);
  expect(
    screen.getByRole('header', { name: 'Otimização Combinatória' }),
  ).toBeVisible();
  expect(screen.queryByRole('header', { name: 'Compiladores' })).toBeNull();
});
