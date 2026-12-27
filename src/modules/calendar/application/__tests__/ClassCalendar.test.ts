import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { ClassCalendar, CLASS_CALENDAR_KEY } from '../ClassCalendar';
import type { CalendarAccount, CalendarStatus } from '../ports';
import { fakeDevice, meeting, TERM } from './fakes';

const MARINA: CalendarAccount = { scope: 'marina', period: '2026.2' };
const PEDRO: CalendarAccount = { scope: 'pedro', period: '2026.2' };

function setup({
  device = fakeDevice(),
}: { device?: ReturnType<typeof fakeDevice> | null } = {}) {
  const saved = new Map<string, unknown>();
  const world = {
    account: MARINA as CalendarAccount | null | undefined,
    schedule: [meeting(2), meeting(4)] as AttendedClassesSchedule[] | null,
    status: { terms: [TERM], disabled: false } as CalendarStatus,
    today: '2027-02-03',
  };
  const store = {
    read: jest.fn(async (scope: string, key: string) =>
      saved.has(`${scope}/${key}`)
        ? // o que volta do disco é uma cópia
          JSON.parse(JSON.stringify(saved.get(`${scope}/${key}`)))
        : null,
    ),
    write: jest.fn(async (scope: string, key: string, value: unknown) => {
      saved.set(`${scope}/${key}`, value);
    }),
    update: jest.fn(),
    remove: jest.fn(async (scope: string, key: string) => {
      saved.delete(`${scope}/${key}`);
    }),
  };
  const create = () =>
    new ClassCalendar({
      device: device?.port ?? null,
      store,
      account: () => world.account,
      schedule: () => world.schedule,
      status: async () => world.status,
      text: item => ({
        title: item.class.name,
        location: item.class.uerjLocation,
        notes: '',
      }),
      now: () => Date.parse(`${world.today}T09:00:00-03:00`),
    });
  return {
    calendar: create(),
    /** O app aberto de novo, com o que ficou no aparelho. */
    reopen: create,
    device: device as ReturnType<typeof fakeDevice>,
    world,
    store,
    savedFor: (scope: string) => saved.get(`${scope}/${CLASS_CALENDAR_KEY}`),
  };
}

const ALL_DAYS = [
  '2027-02-04',
  '2027-02-11',
  '2027-02-16',
  '2027-02-18',
] as const;

describe('adding', () => {
  it('puts the classes ahead in the calendar, until the end of the term', async () => {
    const { calendar, device, savedFor } = setup();
    await calendar.refresh();
    expect(calendar.getSnapshot()).toMatchObject({
      available: true,
      enabled: false,
      blocked: false,
      plan: { until: '2027-02-19', term: TERM },
    });
    // só a grade: nada foi pedido nem gravado
    expect(device.port.requestPermission).not.toHaveBeenCalled();
    expect(device.port.create).not.toHaveBeenCalled();

    const adding = calendar.add();
    expect(calendar.getSnapshot().busy).toBe(true);
    await expect(adding).resolves.toBe('added');
    expect(calendar.getSnapshot()).toMatchObject({
      busy: false,
      enabled: true,
      blocked: false,
    });
    expect([...device.days()!].sort()).toEqual(ALL_DAYS);
    expect(savedFor('marina')).toMatchObject({ version: 1, term: TERM });
  });

  it('adds nothing when the student refuses, and says when only the settings can allow it', async () => {
    const { calendar, device, savedFor } = setup();
    device.state.answer = 'denied';
    await expect(calendar.add()).resolves.toBe('denied');
    expect(calendar.getSnapshot()).toMatchObject({
      enabled: false,
      blocked: false,
    });
    device.state.answer = 'blocked';
    await expect(calendar.add()).resolves.toBe('blocked');
    expect(calendar.getSnapshot().blocked).toBe(true);
    expect(device.port.create).not.toHaveBeenCalled();
    expect(savedFor('marina')).toBeUndefined();

    // continua recusado até o aluno liberar nas configurações
    await calendar.refresh();
    expect(calendar.getSnapshot().blocked).toBe(true);
    device.state.permission = 'granted';
    await calendar.refresh();
    expect(calendar.getSnapshot().blocked).toBe(false);
  });

  it('cleans up what a failure left half done', async () => {
    const { calendar, device, store } = setup();
    store.write.mockRejectedValueOnce(new Error('disco cheio'));
    await expect(calendar.add()).resolves.toBe('failed');
    await calendar.refresh();
    expect(device.days()).toBeNull();
    expect(calendar.getSnapshot()).toMatchObject({
      enabled: false,
      busy: false,
    });
  });

  it('does nothing without a schedule, an account or the native module', async () => {
    const { calendar, device, world } = setup();
    world.schedule = null;
    await expect(calendar.add()).resolves.toBe('failed');
    world.account = null;
    await expect(calendar.add()).resolves.toBe('failed');
    expect(device.port.create).not.toHaveBeenCalled();

    const old = setup({ device: null });
    await old.calendar.refresh();
    expect(old.calendar.getSnapshot()).toMatchObject({
      available: false,
      plan: null,
    });
    await expect(old.calendar.add()).resolves.toBe('failed');
    await expect(old.calendar.remove()).resolves.toBe(false);
  });

  it('does not write the classes of an account that left during the question', async () => {
    const { calendar, device, world } = setup();
    jest.mocked(device.port.requestPermission).mockImplementationOnce(() => {
      world.account = PEDRO;
      return Promise.resolve('granted');
    });
    await expect(calendar.add()).resolves.toBe('failed');
    expect(device.days()).toBeNull();
  });
});

describe('keeping up', () => {
  async function added() {
    const context = setup();
    await context.calendar.add();
    jest.mocked(context.device.port.apply).mockClear();
    return context;
  }

  it('writes nothing when nothing changed, even after the app reopens', async () => {
    const { calendar, reopen, device } = await added();
    await calendar.refresh();
    const again = reopen();
    await again.refresh();
    expect(again.getSnapshot()).toMatchObject({ enabled: true, busy: false });
    expect(device.port.apply).not.toHaveBeenCalled();
  });

  it('follows a new room and a class that changed day', async () => {
    const { calendar, device, world } = await added();
    world.schedule = [meeting(2, 'Sala 6019 B'), meeting(5, 'Sala 6019 B')];
    await calendar.refresh();
    expect([...device.days()!].sort()).toEqual([
      '2027-02-05',
      '2027-02-12',
      '2027-02-16',
      '2027-02-19',
    ]);
    expect(device.rooms()).toEqual(['Sala 6019 B']);
    // o que foi gravado é a base da próxima comparação
    await calendar.refresh();
    expect(device.port.apply).toHaveBeenCalledTimes(1);
  });

  it('follows the dates of the term, and keeps them when they leave the remote notice', async () => {
    const { calendar, device, world } = await added();
    const holiday = { from: '2027-02-18', until: '2027-02-18' };
    world.status = {
      terms: [{ ...TERM, breaks: [...TERM.breaks, holiday] }],
      disabled: false,
    };
    await calendar.refresh();
    expect(device.days()).not.toContain('2027-02-18');

    world.status = { terms: [], disabled: false };
    await calendar.refresh();
    expect([...device.days()!].sort()).toEqual([
      '2027-02-04',
      '2027-02-11',
      '2027-02-16',
    ]);
  });

  it('extends the weeks as they pass while the term has no dates', async () => {
    const context = setup();
    context.world.status = { terms: [], disabled: false };
    await context.calendar.add();
    expect(context.device.days()).toContain('2027-03-04');
    expect(context.device.days()).not.toContain('2027-03-11');
    context.world.today = '2027-02-08';
    await context.calendar.refresh();
    expect(context.device.days()).toContain('2027-03-11');
  });

  it('turns itself off when the student deletes the calendar', async () => {
    const { calendar, device, world, savedFor } = await added();
    device.dropCalendar();
    world.schedule = [meeting(2)];
    await calendar.refresh();
    expect(device.days()).toBeNull();
    expect(calendar.getSnapshot().enabled).toBe(false);
    expect(savedFor('marina')).toBeUndefined();
  });

  it('stops without the permission, and catches up when it comes back', async () => {
    const { calendar, device, world } = await added();
    device.state.permission = 'denied';
    world.schedule = [meeting(4)];
    await calendar.refresh();
    expect(calendar.getSnapshot()).toMatchObject({
      enabled: true,
      blocked: true,
    });
    expect(device.port.apply).not.toHaveBeenCalled();

    device.state.permission = 'granted';
    await calendar.refresh();
    expect(calendar.getSnapshot().blocked).toBe(false);
    expect(device.days()).not.toContain('2027-02-16');
  });

  it('changes nothing while turned off remotely, but still takes the classes out', async () => {
    const { calendar, device, world } = await added();
    world.status = { terms: [TERM], disabled: true };
    world.schedule = [meeting(4)];
    await calendar.refresh();
    expect(calendar.getSnapshot()).toMatchObject({
      available: false,
      enabled: true,
    });
    expect(device.port.apply).not.toHaveBeenCalled();
    await expect(calendar.remove()).resolves.toBe(true);
    expect(device.days()).toBeNull();
  });

  it('tries again later when the phone fails', async () => {
    const { calendar, device, world } = await added();
    world.schedule = [meeting(4)];
    device.state.failing = true;
    await calendar.refresh();
    expect(device.days()).toContain('2027-02-16');
    device.state.failing = false;
    await calendar.refresh();
    expect(device.days()).not.toContain('2027-02-16');
  });

  it('leaves the calendar alone while the schedule is not read', async () => {
    const { calendar, device, world } = await added();
    world.schedule = null;
    await calendar.refresh();
    expect(device.port.apply).not.toHaveBeenCalled();
    expect(calendar.getSnapshot()).toMatchObject({ enabled: true, plan: null });
  });
});

describe('Google Calendar', () => {
  it('is looked for once the classes are there, and again when the app reopens', async () => {
    const { calendar, reopen, device } = setup();
    device.state.google = 'main';
    await calendar.refresh();
    expect(calendar.getSnapshot().google).toBe('none');
    await calendar.add();
    expect(calendar.getSnapshot().google).toBe('main');

    device.state.google = 'other';
    const again = reopen();
    await again.refresh();
    expect(again.getSnapshot().google).toBe('other');
  });

  it('opens where the account of the app is turned on, or says it did not', async () => {
    const { calendar, device } = setup();
    await expect(calendar.openGoogleCalendar()).resolves.toBe(true);
    jest
      .mocked(device.port.openGoogleCalendar)
      .mockRejectedValueOnce(new Error('E_CLASS_CALENDAR'));
    await expect(calendar.openGoogleCalendar()).resolves.toBe(false);
    const old = setup({ device: null });
    await expect(old.calendar.openGoogleCalendar()).resolves.toBe(false);
  });
});

describe('removing', () => {
  it('takes the classes out, and does not put them back', async () => {
    const { calendar, device, savedFor } = setup();
    await calendar.add();
    await expect(calendar.remove()).resolves.toBe(true);
    await calendar.refresh();
    expect(device.days()).toBeNull();
    expect(calendar.getSnapshot()).toMatchObject({
      enabled: false,
      available: true,
    });
    expect(savedFor('marina')).toBeUndefined();
  });

  it('asks for the permission again when the student took it back', async () => {
    const { calendar, device } = setup();
    await calendar.add();
    device.state.permission = 'denied';
    await calendar.refresh();
    expect(calendar.getSnapshot().blocked).toBe(true);
    await expect(calendar.remove()).resolves.toBe(true);
    expect(device.days()).toBeNull();
    expect(calendar.getSnapshot()).toMatchObject({
      enabled: false,
      blocked: false,
    });
  });

  it('says it failed, and keeps the classes, without the permission', async () => {
    const { calendar, device, savedFor } = setup();
    await calendar.add();
    device.state.permission = 'blocked';
    device.state.answer = 'blocked';
    await expect(calendar.remove()).resolves.toBe(false);
    await calendar.refresh();
    expect(calendar.getSnapshot()).toMatchObject({
      enabled: true,
      blocked: true,
      busy: false,
    });
    expect(savedFor('marina')).toBeDefined();
  });

  it('leaves with the account, and the next one starts without classes', async () => {
    const { calendar, device, world, store } = setup();
    await calendar.add();
    // o logout apaga as preferências da conta
    await store.remove('marina', CLASS_CALENDAR_KEY);
    world.account = null;
    await calendar.refresh();
    expect(device.days()).toBeNull();
    expect(calendar.getSnapshot()).toMatchObject({
      plan: null,
      enabled: false,
      blocked: false,
    });
    world.account = PEDRO;
    await calendar.refresh();
    expect(calendar.getSnapshot().enabled).toBe(false);
    expect(device.days()).toBeNull();
  });

  it('waits for the saved account before deciding anything', async () => {
    const { calendar, reopen, device, world } = setup();
    await calendar.add();
    world.account = undefined;
    const opening = reopen();
    await opening.refresh();
    expect(device.days()).not.toBeNull();
    expect(device.port.remove).not.toHaveBeenCalled();
  });
});

it('tells the screen about each change, one operation at a time', async () => {
  const { calendar, device } = setup();
  const seen: boolean[] = [];
  const stop = calendar.subscribe(() => {
    seen.push(calendar.getSnapshot().enabled);
  });
  await Promise.all([calendar.add(), calendar.remove()]);
  expect(device.days()).toBeNull();
  expect(seen).toContain(true);
  expect(seen.at(-1)).toBe(false);
  stop();
  const count = seen.length;
  await calendar.refresh();
  expect(seen).toHaveLength(count);
});
