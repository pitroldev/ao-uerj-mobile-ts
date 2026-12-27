import { Linking, Platform } from 'react-native';

import { snackbar } from '@components/ui';

/** O `calshow:` conta os segundos desde 1/1/2001; o resto, desde 1970. */
const APPLE_EPOCH = Date.UTC(2001, 0, 1) / 1000;

/** Abre o calendário do celular no dia de `at` (ms). */
export function openCalendar(at: number) {
  const url =
    Platform.OS === 'ios'
      ? `calshow:${Math.floor(at / 1000) - APPLE_EPOCH}`
      : `content://com.android.calendar/time/${at}`;
  Linking.openURL(url).catch(() =>
    snackbar.error(
      'Não foi possível abrir o calendário.',
      'As aulas estão lá: abra pelo celular.',
    ),
  );
}
