import React from 'react';
import { Linking } from 'react-native';

import { Section, snackbar } from '@components/ui';
import { useIdentity } from '@root/app/providers/AppServicesProvider';
import {
  hasClassesOn,
  termOf,
} from '@root/modules/academics/domain/rules/term';
import { toIsoDate } from '@root/modules/attendance/domain/attendance';
import { campusOf, type CampusId } from '@root/modules/campus/domain/campus';
import { mealToday } from '@root/modules/campus/domain/restaurants';
import { noticeLinkHost } from '@root/modules/delivery/domain/appStatus';
import { useRemoteStatus } from '@root/modules/delivery/presentation/DeliveryProvider';
import { PlacePanel, RestaurantBand } from './RestaurantBand';

/**
 * O bandejão de quem não é do Maracanã, no Início: a refeição de agora ou a
 * próxima de hoje, no horário que a UERJ publica (aviso remoto). Some depois
 * da última, nos dias em que não abre e nos dias sem aula do período.
 */
export function RestaurantHours({
  campus,
  now,
}: {
  campus: CampusId;
  now: Date;
}) {
  const { account } = useIdentity();
  const { status } = useRemoteStatus();
  const restaurant = status?.restaurants?.find(item => item.campus === campus);
  const meal = restaurant ? mealToday(restaurant, now) : null;
  if (!restaurant || !meal) return null;
  const { name, city } = campusOf(campus);
  const today = toIsoDate(now);
  const term = termOf(status?.terms ?? [], account?.period ?? 'current', today);
  if (term && !hasClassesOn(term, today, city)) return null;

  const { note, url } = restaurant;
  const title = `${meal.name} das ${meal.from} às ${meal.until}`;
  return (
    <Section title={name}>
      <PlacePanel>
        <RestaurantBand
          title={title}
          subtitle={note}
          action={
            url
              ? {
                  icon: 'open_in_new',
                  accessibilityRole: 'link',
                  accessibilityLabel: `Bandejão: ${title}. ${note ? `${note}. ` : ''}Abrir ${noticeLinkHost(url)}`,
                  onPress: () => {
                    Linking.openURL(url).catch(() =>
                      snackbar.error('Não foi possível abrir o site.'),
                    );
                  },
                }
              : undefined
          }
        />
      </PlacePanel>
    </Section>
  );
}
