import { Linking } from 'react-native';
import { snackbar } from '@components/ui';
import type { Point } from '@root/modules/campus-map/domain/types';

export function openLink(url: string) {
  void Linking.openURL(url).catch(() =>
    snackbar.error('Não foi possível abrir o link.'),
  );
}

/** O trajeto a pé até o lugar, no mapa de fora do app. */
export const openWalkingRoute = ([latitude, longitude]: Point) =>
  openLink(
    `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}&travelmode=walking`,
  );
