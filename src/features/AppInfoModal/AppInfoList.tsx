import React from 'react';

import { useAppServices } from '@root/app/providers/AppServicesProvider';
import { IconTile, List, ListHeading, ListRow } from '@components/ui';
import { useClassCalendar } from '@root/modules/calendar/presentation/useClassCalendar';
import { useCampus } from '@root/modules/campus/presentation/useCampus';
import {
  compareVersions,
  isFeatureDisabled,
  type FeatureId,
} from '@root/modules/delivery/domain/appStatus';
import { useRemoteStatus } from '@root/modules/delivery/presentation/DeliveryProvider';
import { useNotificationSettings } from '@root/modules/notifications/presentation/useNotificationSettings';

import { FeatureArt } from './FeatureArt';
import { APP_INFO, type AppInfo } from './info';
import { Others } from './AppInfoModal.styles';

/** O aparelho tem o recurso, e o aviso remoto não o desligou. */
function useHasFeature(): (feature: FeatureId) => boolean {
  const { campusNow, companion, notifications, studentSession } =
    useAppServices();
  const { status } = useRemoteStatus();
  const { supported } = useNotificationSettings().snapshot;
  const { available } = useClassCalendar().snapshot;
  const onDevice: Partial<Record<FeatureId, boolean>> = {
    campus: campusNow.supported,
    companion: companion.supported,
    notifications: supported,
    'class-calendar': available,
    // o que passa pela turma só existe onde o app entra como aluno
    'class-rooms': studentSession.supported,
    'message-board': studentSession.supported,
    'seat-alerts':
      Boolean(notifications.seatAlerts) &&
      !isFeatureDisabled(status, 'notifications'),
  };
  return feature =>
    onDevice[feature] !== false && !isFeatureDisabled(status, feature);
}

type Props = {
  /** A última versão cuja folha a pessoa viu; `null` na primeira vez. */
  seen: string | null;
};

/**
 * O que existe para esta pessoa: no aparelho e no campus dela. As que ela
 * ainda não viu vêm primeiro, em "Novidades"; sem nenhuma, a lista abre com
 * as que têm miniatura.
 */
export function AppInfoList({ seen }: Props) {
  const has = useHasFeature();
  const { campus } = useCampus();
  const { backgroundChecks } = useNotificationSettings().snapshot;

  const describe = (info: AppInfo): string | null => {
    const { feature, campuses } = info;
    if (campus && campuses && !campuses.includes(campus)) return null;
    if (feature && !has(feature)) return info.without ?? null;
    return (
      (!backgroundChecks && info.remindersOnly) ||
      (campus === 'sao-goncalo' && info.saoGoncalo) ||
      info.description
    );
  };
  const items = APP_INFO.flatMap(info => {
    const description = describe(info);
    return description ? [{ ...info, description }] : [];
  });
  const news = items.filter(
    ({ since }) => seen && since && compareVersions(since, seen) > 0,
  );
  const first = news.length ? news : items.filter(({ art }) => art);
  const others = items.filter(item => !first.includes(item));

  const row = (
    { title, description }: AppInfo,
    leading: React.ReactElement,
  ) => (
    <ListRow
      key={title}
      leading={leading}
      title={title}
      meta={description}
      accessibilityLabel={`${title}. ${description}`}
    />
  );
  return (
    <>
      <List>
        {news.length ? <ListHeading title="Novidades" /> : null}
        {first.map(info =>
          row(info, <FeatureArt art={info.art} icon={info.icon} />),
        )}
      </List>
      <Others>
        <ListHeading title="E também" />
        {others.map(info => row(info, <IconTile icon={info.icon} />))}
      </Others>
    </>
  );
}
