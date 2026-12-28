import React, { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import styled from 'styled-components/native';

import { Button, ChipGroup, FilterChip, Text } from '@components/ui';
import { WatchButton } from '@features/CampusNow/WatchButton';
import { useCurrentCampus } from '@features/CampusNow/CampusContext';
import type { CampusNotice } from '@root/modules/campus-now/domain/campusNow';
import {
  KIND_TEXT,
  mapTarget,
  noticeTitle,
  sinceText,
} from '@root/modules/campus-now/presentation/campusNowText';

const Actions = styled.View`
  flex-direction: row;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
`;

export function noticePlaceId(notice: CampusNotice) {
  const target = mapTarget(notice);
  return target && 'place' in target ? target.place : null;
}

/**
 * Os avisos do lugar escolhido no mapa. Um aviso de um andar só aparece com
 * esse andar aberto, ou com o prédio fechado.
 */
export function MapNotices({
  placeId,
  floor,
}: {
  placeId: string;
  floor?: string;
}) {
  const data = useCurrentCampus();
  const navigation = useNavigation();
  const [preferred, setPreferred] = useState<string>();
  const notices = (data?.notices ?? []).filter(
    notice =>
      noticePlaceId(notice) === placeId &&
      (!floor || notice.place.type !== 'floor' || notice.place.floor === floor),
  );
  const shown = notices.find(({ id }) => id === preferred) ?? notices[0];
  if (!data || !shown) return null;
  return (
    <>
      {notices.length > 1 ? (
        <ChipGroup layout="scroll" accessibilityLabel="Avisos deste lugar">
          {notices.map(notice => (
            <FilterChip
              key={notice.id}
              selected={notice.id === shown.id}
              icon={KIND_TEXT[notice.kind].icon}
              label={noticeTitle(notice)}
              onPress={() => setPreferred(notice.id)}
            />
          ))}
        </ChipGroup>
      ) : null}
      <Text variant="meta" tone="muted" accessibilityLiveRegion="polite">
        <Text variant="meta" weight="semibold">
          {noticeTitle(shown)}
        </Text>
        {` · ${shown.confirmations ? 'Confirmado' : 'Publicado'} ${sinceText(shown.lastConfirmedAt ?? shown.createdAt, data.now)}`}
      </Text>
      <Actions>
        <WatchButton live={data.live} notice={shown} now={data.now} />
        <Button
          label="Detalhes"
          variant="text"
          size="xs"
          onPress={() =>
            navigation.navigate('Agora no campus', { noticeId: shown.id })
          }
        />
        {data.live && shown.kind === 'ru' ? (
          <Button
            icon="timer"
            size="xs"
            variant="text"
            label="Ver espera"
            onPress={() =>
              navigation.navigate('Agora no campus', { view: 'wait' })
            }
          />
        ) : null}
      </Actions>
    </>
  );
}
