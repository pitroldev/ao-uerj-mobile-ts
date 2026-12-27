import React from 'react';

import { useAppServices } from '@root/app/providers/AppServicesProvider';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type { CampusId } from '@root/modules/campus/domain/campus';
import { hasNotices } from '@root/modules/campus-now/domain/campusNow';
import { onCampusToday } from '@root/modules/campus-now/domain/nearby';
import { isFeatureDisabled } from '@root/modules/delivery/domain/appStatus';
import { useRemoteStatus } from '@root/modules/delivery/presentation/DeliveryProvider';
import { CampusNowHome } from './CampusNowHome';
import { RestaurantHours } from './RestaurantHours';
import { SaoGoncaloNow } from './SaoGoncaloNow';

type Props = {
  schedule: readonly AttendedClassesSchedule[];
  now: Date;
  /** O campus que a pessoa confirmou. */
  campus: CampusId;
};

/**
 * A parte do Início que muda com o campus. No Maracanã, o Agora no campus.
 * Nos outros, o que é de lá: o horário do bandejão, quando a UERJ publica, e
 * os avisos de São Gonçalo, quando há. Quem tem aula no Maracanã hoje vê os
 * avisos do Maracanã no lugar do bandejão do seu campus.
 */
export function CampusSection({ schedule, now, campus }: Props) {
  const { campusNow } = useAppServices();
  const { status } = useRemoteStatus();
  if (
    campus === 'maracana' ||
    (campusNow.supported && onCampusToday(schedule, now, { home: campus }))
  )
    return <CampusNowHome schedule={schedule} now={now} campus={campus} />;
  return (
    <>
      <RestaurantHours campus={campus} now={now} />
      {hasNotices(campus) &&
      campusNow.supported &&
      !isFeatureDisabled(status, 'campus') ? (
        <SaoGoncaloNow schedule={schedule} now={now} home={campus} />
      ) : null}
    </>
  );
}
