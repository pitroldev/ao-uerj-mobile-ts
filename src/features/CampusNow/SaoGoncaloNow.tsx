import React from 'react';
import { useIsFocused, useNavigation } from '@react-navigation/native';

import { Button, IconTile, List, ListRow, Section } from '@components/ui';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type { CampusId } from '@root/modules/campus/domain/campus';
import {
  isLive,
  type CampusNotice,
} from '@root/modules/campus-now/domain/campusNow';
import { onCampusToday } from '@root/modules/campus-now/domain/nearby';
import {
  KIND_TEXT,
  noticeTitle,
  reportedText,
  shortPlaceText,
} from '@root/modules/campus-now/presentation/campusNowText';
import {
  HOME_POLL_MS,
  useCampusNotices,
} from '@root/modules/campus-now/presentation/useCampusNow';

/** Quantos avisos o Início mostra antes de "Ver todos". */
const HOME_LIMIT = 2;

/** O bandejão primeiro; depois, os que mais gente viu e os mais novos. */
const byWeight = (a: CampusNotice, b: CampusNotice) =>
  Number(b.kind === 'ru') - Number(a.kind === 'ru') ||
  b.confirmations - a.confirmations ||
  b.createdAt - a.createdAt;

/** Fila é informação; o que parou ou fechou, alerta. */
const isQueue = ({ status }: CampusNotice) => status.endsWith('_queue');

function subtitle(notice: CampusNotice): string {
  if (!notice.confirmed) return 'Seu aviso · falta uma confirmação';
  const where =
    notice.place.type === 'ru' ? 'São Gonçalo' : shortPlaceText(notice.place);
  return `${where} · ${reportedText(notice)}`;
}

/**
 * São Gonçalo no Início, no dia de aula lá e só quando algo mudou: os avisos
 * que já valem e os do próprio aluno. Sem nenhum, não ocupa espaço; quem quer
 * ver ou avisar abre pelo menu.
 */
export function SaoGoncaloNow({
  schedule,
  now,
  home,
}: {
  schedule: readonly AttendedClassesSchedule[];
  now: Date;
  home: CampusId;
}) {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const enabled = onCampusToday(schedule, now, { place: 'sao-goncalo', home });
  const { data } = useCampusNotices({
    campus: 'sao-goncalo',
    enabled,
    poll: focused && enabled,
    interval: HOME_POLL_MS,
  });
  const shown = enabled
    ? (data?.notices ?? [])
        .filter(
          notice =>
            isLive(notice, now.getTime()) && (notice.confirmed || notice.mine),
        )
        .sort(byWeight)
    : [];
  if (!shown.length) return null;
  const open = () =>
    navigation.navigate('Agora no campus', { campus: 'sao-goncalo' });
  return (
    <Section title="Agora no campus">
      <List>
        {shown.slice(0, HOME_LIMIT).map(notice => (
          <ListRow
            key={notice.id}
            leading={
              <IconTile
                icon={
                  notice.kind === 'ru' && notice.status === 'closed'
                    ? 'door_front'
                    : KIND_TEXT[notice.kind].icon
                }
                tone={isQueue(notice) ? 'accent' : 'warn'}
              />
            }
            title={noticeTitle(notice)}
            subtitle={subtitle(notice)}
            chevron
            onPress={open}
          />
        ))}
      </List>
      {shown.length > HOME_LIMIT ? (
        <Button
          variant="text"
          size="sm"
          label="Ver todos"
          icon="chevron_right"
          iconPosition="end"
          onPress={open}
        />
      ) : null}
    </Section>
  );
}
