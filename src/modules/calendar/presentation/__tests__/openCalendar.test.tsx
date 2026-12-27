import { Linking, Platform } from 'react-native';

import { snackbar } from '@components/ui';
import { openCalendar } from '../openCalendar';

const at = Date.parse('2027-01-21T14:20:00-03:00');

afterEach(() => {
  jest.restoreAllMocks();
});

it.each([
  ['android', 'content://com.android.calendar/time/1800552000000'],
  ['ios', 'calshow:822244800'],
] as const)('opens the calendar of the %s phone on the day', (os, url) => {
  jest.replaceProperty(Platform, 'OS', os);
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  openCalendar(at);
  expect(openURL).toHaveBeenCalledWith(url);
});

it('says so when the phone has no calendar app', async () => {
  jest
    .spyOn(Linking, 'openURL')
    .mockRejectedValue(new Error('No Activity found'));
  const error = jest.spyOn(snackbar, 'error').mockImplementation(() => {});
  openCalendar(at);
  await Promise.resolve();
  expect(error).toHaveBeenCalledWith(
    'Não foi possível abrir o calendário.',
    expect.any(String),
  );
});
