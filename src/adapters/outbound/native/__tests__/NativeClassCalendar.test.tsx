import { PermissionsAndroid } from 'react-native';

import { createNativeClassCalendar } from '../NativeClassCalendar';

// no Jest o TurboModuleRegistry não encontra o módulo
jest.mock('@root/specs/NativeClassCalendar', () => ({
  __esModule: true,
  default: null,
}));

const { PERMISSIONS, RESULTS } = PermissionsAndroid;

function setup(os: 'android' | 'ios', state = 'denied') {
  const module = {
    permission: jest.fn(async () => state),
    requestPermission: jest.fn(async () => state),
    create: jest.fn(async () => undefined),
    apply: jest.fn(async (_changes: string) => true),
    remove: jest.fn(async () => undefined),
    googleCalendar: jest.fn(async () => 'none'),
    openGoogleCalendar: jest.fn(async () => true),
  };
  const request = jest.fn<
    ReturnType<typeof PermissionsAndroid.request>,
    Parameters<typeof PermissionsAndroid.request>
  >();
  const port = createNativeClassCalendar(module, {
    os,
    permissions: { request, PERMISSIONS, RESULTS },
  })!;
  return { module, request, port };
}

it('is absent where the native module does not exist', () => {
  expect(createNativeClassCalendar()).toBeNull();
});

it.each([
  [RESULTS.GRANTED, 'granted'],
  [RESULTS.DENIED, 'denied'],
  [RESULTS.NEVER_ASK_AGAIN, 'blocked'],
])('asks Android only to write, and reads %s', async (answer, expected) => {
  const { module, request, port } = setup('android');
  request.mockResolvedValue(answer);
  await expect(port.requestPermission()).resolves.toBe(expected);
  expect(request.mock.calls).toEqual([['android.permission.WRITE_CALENDAR']]);
  expect(module.requestPermission).not.toHaveBeenCalled();
});

it.each([
  ['granted', 'granted'],
  ['denied', 'denied'],
  ['blocked', 'blocked'],
  // um estado que esta versão do app não conhece
  ['restricted', 'blocked'],
])(
  'asks the iPhone through the module, and reads %s',
  async (state, expected) => {
    const { request, port } = setup('ios', state);
    await expect(port.requestPermission()).resolves.toBe(expected);
    await expect(port.permission()).resolves.toBe(expected);
    expect(request).not.toHaveBeenCalled();
  },
);

it.each([
  ['main', 'main'],
  ['other', 'other'],
  ['none', 'none'],
  // uma resposta que esta versão do app não conhece
  ['unknown', 'none'],
])('reads %s as the place of Google Calendar', async (answer, expected) => {
  const { module, port } = setup('android');
  module.googleCalendar.mockResolvedValue(answer);
  await expect(port.googleCalendar()).resolves.toBe(expected);
  await expect(port.openGoogleCalendar()).resolves.toBe(true);
});

it('hands the changes to the native side as JSON', async () => {
  const { module, port } = setup('ios');
  const event = {
    id: '11031-3-3-860-2027-01-20',
    title: 'Cálculo II',
    location: 'Sala 5098 F',
    notes: 'Turma 3',
    start: 1,
    end: 2,
  };
  const changes = { add: [event], update: [], remove: [] };
  await port.create();
  await expect(port.apply(changes)).resolves.toBe(true);
  module.apply.mockResolvedValue(false);
  await expect(port.apply(changes)).resolves.toBe(false);
  expect(module.apply).toHaveBeenCalledWith(JSON.stringify(changes));
  await port.remove();
  expect(module.create).toHaveBeenCalledTimes(1);
  expect(module.remove).toHaveBeenCalledTimes(1);
});
