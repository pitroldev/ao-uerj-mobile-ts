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
  shortPlaceText,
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

function chipTitle(notice: CampusNotice) {
  return notice.kind === 'ru' || notice.kind === 'elevators'
    ? KIND_TEXT[notice.kind].label
    : shortPlaceText(notice.place);
}

/** A seleção é local ao mapa. A troca de andar nunca transfere um aviso para outro andar. */
export function MapNotices({
  placeId,
  floor,
  onSelect,
}: {
  placeId?: string;
  floor?: string;
  onSelect: (id: string) => void;
}) {
  const data = useCurrentCampus();
  const navigation = useNavigation();
  const [preferred, setPreferred] = useState<string>();
  if (!data?.notices.length) return null;
  const nearby = data.notices.filter(
    n =>
      noticePlaceId(n) === placeId &&
      (!floor || n.place.type !== 'floor' || n.place.floor === floor),
  );
  const selected = nearby.find(n => n.id === preferred) ?? nearby[0];
  return (
    <>
      <ChipGroup
        layout="scroll"
        accessibilityLabel="Avisos confirmados no mapa"
      >
        {data.notices.map(n => {
          const samePlace = data.notices.some(
            other => other.id !== n.id && chipTitle(n) === chipTitle(other),
          );
          const label = samePlace
            ? `${chipTitle(n)} · ${noticeTitle(n)}`
            : chipTitle(n);
          return (
            <FilterChip
              key={n.id}
              selected={n.id === selected?.id}
              icon={KIND_TEXT[n.kind].icon}
              label={label}
              accessibilityLabel={`${chipTitle(n)}, ${noticeTitle(n)}`}
              onPress={() => {
                const id = noticePlaceId(n);
                if (id) {
                  setPreferred(n.id);
                  onSelect(id);
                }
              }}
            />
          );
        })}
      </ChipGroup>
      {selected ? (
        <>
          <Text variant="meta" tone="muted" accessibilityLiveRegion="polite">
            <Text variant="meta" weight="semibold">
              {noticeTitle(selected)}
            </Text>
            {` · ${selected.confirmations ? 'Confirmado' : 'Publicado'} ${sinceText(selected.lastConfirmedAt ?? selected.createdAt, data.now)}`}
          </Text>
          <Actions>
            <WatchButton live={data.live} notice={selected} now={data.now} />
            <Button
              label="Detalhes"
              variant="text"
              size="xs"
              onPress={() =>
                navigation.navigate('Agora no campus', {
                  noticeId: selected.id,
                })
              }
            />
            {data.live && selected.kind === 'ru' ? (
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
      ) : null}
    </>
  );
}
