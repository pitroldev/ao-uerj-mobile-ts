import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import {
  canJoin,
  firstNameOf,
  hasContact,
  isValidName,
  type CompanionCall,
  type Membership,
} from '../companion';
import { buildCompanionReminderPlan } from '../reminders';
import { freeWindow } from '../window';
import { departureOptions } from '../departure';

const MINUTE = 60_000;

describe('o recado combina o encontro, não o contato', () => {
  it.each([
    'me chama no 21 99876-5432',
    '(21) 3456 7890',
    'insta @julia',
    'whatsapp na bio',
    'manda zap',
    'https://exemplo.com',
    'grupo em t.me/uerj',
  ])('recusa "%s"', text => expect(hasContact(text)).toBe(true));

  it.each([
    'Mesa perto da entrada, 12:30',
    'Depois da prova de Química; papo leve.',
    'A pé pelo Portão 1',
    'Sala 6019 B até 13:50',
  ])('aceita "%s"', text => expect(hasContact(text)).toBe(false));
});

describe('o primeiro nome', () => {
  it('sai do nome da conta, com acento e sem sobrenome', () => {
    expect(firstNameOf('MARINA ALBUQUERQUE TEIXEIRA')).toBe('Marina');
    expect(firstNameOf('  joão pedro')).toBe('João');
    expect(firstNameOf("D'ÁVILA")).toBe("D'ávila");
    expect(firstNameOf('123')).toBe('');
  });

  it('vale uma palavra só, de letras, como o servidor aceita', () => {
    expect(isValidName('Júlia')).toBe(true);
    expect(isValidName('Ana-Clara')).toBe(true);
    for (const name of ['', 'Ana Paula', 'ana1', '@ana', 'a'.repeat(21)])
      expect(isValidName(name)).toBe(false);
  });
});

it('entra quem chega antes de a chamada sair e enquanto há vaga', () => {
  const call = {
    going: 3,
    capacity: 4,
    listedUntil: 10 * MINUTE,
  } as CompanionCall;
  expect(canJoin(call, 5 * MINUTE)).toBe(true);
  expect(canJoin(call, 10 * MINUTE)).toBe(false);
  expect(canJoin({ ...call, going: 4 }, 5 * MINUTE)).toBe(false);
});

/** Uma aula da grade: o portal manda o dia de 1 (segunda) a 6. */
function lesson(
  name: string,
  day: number,
  start: string,
  end: string,
  room = `Sala 6019 B`,
): AttendedClassesSchedule {
  const minutes = (time: string) => {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
  };
  return {
    class: {
      id: name,
      name,
      class: '1',
      avaLocation: '',
      uerjLocation: `Pav. João Lyra Filho · 6º andar · ${room}`,
      status: 'OK',
    },
    dayAlias: '',
    dayNumber: day,
    subject_id: name,
    periodAlias: 'T3',
    startTimeAlias: start,
    endTimeAlias: end,
    start_time_in_minutes: minutes(start),
    end_time_in_minutes: minutes(end),
  };
}

// segunda, 23 de novembro de 2026
const monday = (h: number, m: number) => new Date(2026, 10, 23, h, m);
const SCHEDULE = [
  lesson('Cálculo II', 1, '14:20', '16:00'),
  lesson('Álgebra Linear', 1, '16:10', '17:50', 'Sala 6031 B'),
  lesson('Cinema Brasileiro', 1, '20:30', '22:10', 'Sala 9027 D'),
  lesson('Física III', 2, '07:50', '09:40'),
];

describe('a janela vem da grade', () => {
  it('livre até a próxima aula, em aula, depois da última ou sem aula', () => {
    expect(freeWindow(SCHEDULE, monday(12, 5))).toMatchObject({
      kind: 'free',
      next: { name: 'Cálculo II', start: 14 * 60 + 20 },
      last: { name: 'Cinema Brasileiro' },
    });
    expect(freeWindow(SCHEDULE, monday(15, 0))).toMatchObject({
      kind: 'class',
      current: { name: 'Cálculo II', end: 16 * 60 },
    });
    expect(freeWindow(SCHEDULE, monday(22, 12))).toMatchObject({
      kind: 'done',
      last: { end: 22 * 60 + 10 },
    });
    expect(freeWindow(SCHEDULE, new Date(2026, 10, 25, 12, 0))).toEqual({
      kind: 'none',
    });
  });

  it('ignora aula cancelada e horário fora da tabela', () => {
    const canceled = {
      ...lesson('Cálculo II', 1, '14:20', '16:00'),
      class: {
        ...lesson('Cálculo II', 1, '14:20', '16:00').class,
        status: 'CANCELED',
      },
    };
    const unknown = {
      ...lesson('Sem horário', 1, '10:00', '11:00'),
      start_time_in_minutes: -1,
    };
    expect(freeWindow([canceled, unknown], monday(15, 0))).toEqual({
      kind: 'none',
    });
  });
});

const clock = (ms: number) => {
  const date = new Date(ms);
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
};

describe('uma volta em grupo depois da última aula', () => {
  it('começa 30 minutos antes da última aula acabar e oferece dois horários fixos', () => {
    const options = (h: number, m: number) => {
      const now = monday(h, m);
      return departureOptions(freeWindow(SCHEDULE, now), now);
    };
    expect(options(12, 5).invite).toBe(false);
    expect(options(21, 39).invite).toBe(false);
    expect(options(21, 40).invite).toBe(true);
    expect(options(21, 45).slots.map(clock)).toEqual(['22:20', '22:35']);
    expect(options(22, 14).slots.map(clock)).toEqual(['22:20', '22:35']);
    expect(options(22, 15).slots.map(clock)).toEqual(['22:35', '22:50']);
    expect(options(22, 50).invite).toBe(false);
  });
  it('sem grade o menu oferece horários em comum, sem atravessar a meia-noite', () => {
    const manual = (h: number, m: number) =>
      departureOptions({ kind: 'none' }, monday(h, m));
    expect(manual(22, 11).invite).toBe(false);
    expect(manual(22, 11).slots.map(clock)).toEqual(['22:20', '22:35']);
    expect(manual(23, 40).slots.map(clock)).toEqual(['23:50']);
    expect(manual(23, 54).slots).toEqual([]);
  });
});

describe('os avisos da chamada', () => {
  const membership = (extra: Partial<Membership> = {}): Membership => ({
    callId: 'c1',
    memberKey: 'k',
    host: false,
    kind: 'home',
    at: monday(22, 15).getTime(),
    spot: 'concha',
    destination: 'metro',
    expiresAt: monday(22, 15).getTime() + 120 * MINUTE,
    ...extra,
  });
  const text = (_: Membership, key: string) => ({ title: key, body: '' });

  it('avisa só para a volta formada e não repete a pergunta já respondida', () => {
    const departure = {
      request: 'own',
      at: monday(22, 20).getTime(),
      phase: 'formed' as const,
      answered: false,
    };
    const options = { now: monday(21, 45).getTime(), text, departure };
    const reminders = buildCompanionReminderPlan([], options).reminders;
    expect(reminders.map(item => clock(item.at))).toEqual(['22:10', '22:30']);
    expect(reminders[1].body).toContain('Encontrou alguém do grupo?');
    expect(reminders.map(item => item.body).join(' ')).not.toMatch(
      /Portão|Maracanã|Bia/,
    );
    expect(
      buildCompanionReminderPlan([], {
        ...options,
        departure: { ...departure, answered: true },
      }).reminders,
    ).toHaveLength(1);
    for (const phase of [
      'waiting',
      'expired',
      'ended',
      'feedback',
      'done',
    ] as const) {
      expect(
        buildCompanionReminderPlan([], {
          ...options,
          departure: { ...departure, phase },
        }).reminders,
      ).toEqual([]);
    }
  });

  it('10 minutos antes e, na volta, o "Chegou bem?" 40 minutos depois', () => {
    const plan = buildCompanionReminderPlan([membership()], {
      now: monday(21, 0).getTime(),
      text,
    });
    expect(plan.reminders.map(item => [item.title, clock(item.at)])).toEqual([
      ['soon', '22:05'],
      ['arrived', '22:55'],
    ]);
    expect(plan.reminders[0].local).toEqual({
      at: '2026-11-23T22:05',
      until: '2026-11-23T22:15',
    });
  });

  it('quem entra a menos de 10 minutos não recebe o de antes; a mesa não tem o de depois', () => {
    const plan = buildCompanionReminderPlan(
      [
        membership(),
        membership({ callId: 'c2', kind: 'lunch', destination: null }),
      ],
      { now: monday(22, 8).getTime(), text },
    );
    expect(plan.reminders.map(item => [item.callId, item.title])).toEqual([
      ['c1', 'arrived'],
    ]);
  });

  it('o "Chegou bem?" atrasado ainda vale até a chamada sumir', () => {
    const late = monday(23, 30).getTime();
    const plan = buildCompanionReminderPlan([membership()], {
      now: late,
      text,
    });
    expect(plan.reminders).toHaveLength(1);
    expect(plan.reminders[0].at).toBe(late);
    expect(
      buildCompanionReminderPlan([membership()], {
        now: monday(22, 15).getTime() + 121 * MINUTE,
        text,
      }).reminders,
    ).toEqual([]);
  });
});
