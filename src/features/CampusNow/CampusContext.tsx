import React, { createContext, useContext, useMemo, useState } from 'react';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import styled, { useTheme } from 'styled-components/native';

import { Button, Icon, IconTile, Text } from '@components/ui';
import { useAppServices } from '@root/app/providers/AppServicesProvider';
import { useNow } from '@features/AttendedClassesSchedule/useNow';
import { useOnlineStatus } from '@root/modules/academics/presentation/useOnlineStatus';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import {
  isLive,
  type CampusLive,
  type CampusNotice,
  type NoticeGate,
} from '@root/modules/campus-now/domain/campusNow';
import { classSpots, nearReason } from '@root/modules/campus-now/domain/nearby';
import {
  GATE_TEXT,
  KIND_TEXT,
  floorText,
  mapTarget,
  noticeTitle,
  sinceText,
} from '@root/modules/campus-now/presentation/campusNowText';
import {
  HOME_POLL_MS,
  useCampusNotices,
} from '@root/modules/campus-now/presentation/useCampusNow';
import { isFeatureDisabled } from '@root/modules/delivery/domain/appStatus';
import { useRemoteStatus } from '@root/modules/delivery/presentation/DeliveryProvider';
import { WatchButton } from './WatchButton';
import { NoticeSheet } from './NoticeSheet';

type Active = { notices: CampusNotice[]; live?: CampusLive; now: number };
const Context = createContext<Active | null>(null);
export function useCurrentCampus() {
  return useContext(Context);
}

type Props = { children: React.ReactNode; enabled?: boolean; poll?: boolean };
/** Uma consulta por tela, compartilhada com o cartão e o mapa. Nunca expõe a grade ao servidor. */
export function CampusContext({
  children,
  enabled = true,
  poll = true,
}: Props) {
  const { campusNow } = useAppServices();
  const { status } = useRemoteStatus();
  if (!campusNow?.supported || isFeatureDisabled(status, 'campus'))
    return <>{children}</>;
  return (
    <CurrentCampus enabled={enabled} poll={poll}>
      {children}
    </CurrentCampus>
  );
}

function CurrentCampus({ children, enabled, poll }: Props) {
  const focused = useIsFocused();
  const now = useNow().getTime();
  const online = useOnlineStatus();
  const active = Boolean(online && enabled && focused);
  const query = useCampusNotices({
    enabled: active,
    poll: active && poll,
    interval: HOME_POLL_MS,
  });
  const { data, error, isPaused } = query;
  const value = useMemo(
    () =>
      active && data && !error && !isPaused
        ? {
            notices: data.notices
              .filter(n => n.confirmed && isLive(n, now))
              .sort(
                (a, b) =>
                  (b.lastConfirmedAt ?? b.createdAt) -
                  (a.lastConfirmedAt ?? a.createdAt),
              ),
            live: data.live,
            now,
          }
        : null,
    [active, data, error, isPaused, now],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

const Box = styled.View`
  padding: ${({ theme }) => theme.spacing.md}px;
  margin-top: ${({ theme }) => theme.spacing.sm}px;
  border-radius: ${({ theme }) => theme.radii.xl}px;
  border-top-right-radius: 0px;
  background-color: ${({ theme }) => theme.colors.surfaceMuted};
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme }) => theme.colors.rule};
  gap: ${({ theme }) => theme.spacing.xs}px;
`;
const Line = styled.Pressable`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;
const Copy = styled.View`
  flex: 1;
  gap: ${({ theme }) => theme.spacing.xxs}px;
`;
const Options = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  margin-bottom: -8px;
`;

function ContextCard({
  data,
  notice,
  hint,
  showMap = false,
}: {
  data: Active;
  notice: CampusNotice;
  hint: string;
  showMap?: boolean;
}) {
  const navigation = useNavigation();
  const theme = useTheme();
  const showDetails = () =>
    navigation.navigate('Agora no campus', { noticeId: notice.id });
  const title =
    notice.place.type === 'floor'
      ? `${noticeTitle(notice)} · ${floorText(notice.place.floor)} do bloco ${notice.place.block}`
      : noticeTitle(notice);
  return (
    <Box>
      <Line
        accessibilityRole="button"
        accessibilityHint="Ver detalhes do aviso"
        onPress={showDetails}
      >
        <IconTile icon={KIND_TEXT[notice.kind].icon} tone="accent" />
        <Copy>
          <Text weight="semibold">{title}</Text>
          <Text variant="caption" tone="muted">
            {notice.confirmations ? 'Confirmado' : 'Publicado'}{' '}
            {sinceText(notice.lastConfirmedAt ?? notice.createdAt, data.now)}
          </Text>
        </Copy>
        <Icon name="chevron_right" size={19} color={theme.colors.inkMuted} />
      </Line>
      <Text variant="meta">{hint}</Text>
      {showMap || notice.status === 'stopped' ? (
        <Options>
          <WatchButton notice={notice} live={data.live} now={data.now} />
          {showMap ? (
            <Button
              variant="text"
              icon="location_on"
              size="xs"
              label="Mapa"
              onPress={() =>
                navigation.navigate('Mapa', mapTarget(notice.place))
              }
            />
          ) : null}
        </Options>
      ) : null}
    </Box>
  );
}

export function ClassNotice({
  mode,
  schedule,
  now,
}: {
  mode: 'next' | 'day';
  schedule: readonly AttendedClassesSchedule[];
  now: Date;
}) {
  const data = useCurrentCampus();
  if (!data) return null;
  const spots = classSpots(schedule, now);
  const notice = data.notices.find(
    item =>
      item.place.type === (mode === 'next' ? 'elevators' : 'floor') &&
      nearReason(item, spots),
  );
  if (!notice) return null;
  const near = nearReason(notice, spots);
  if (!near) return null;
  const { spot } = near;
  const subject =
    mode === 'day'
      ? schedule.find(item => nearReason(notice, classSpots([item], now)))
          ?.class.name
      : null;
  const hint =
    mode === 'next'
      ? `Aula no ${floorText(spot.floor)} · Elevadores no bloco C`
      : `${subject ? subject + ' · ' : ''}Sala ${spot.room} ${spot.block}`;
  return (
    <ContextCard
      data={data}
      notice={notice}
      hint={hint}
      showMap={mode === 'day'}
    />
  );
}

const GatePanel = styled.View`
  border-radius: ${({ theme }) => theme.radii.xl}px;
  border-top-right-radius: 0px;
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme }) => theme.colors.rule};
  overflow: hidden;
  background-color: ${({ theme }) => theme.colors.surface};
`;
const GateStatus = styled.View`
  padding: ${({ theme }) => theme.spacing.md}px;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;
const GateRow = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;
const GateLink = styled(Line)`
  flex: 1;
  min-width: 176px;
  min-height: 48px;
`;

export function GateNotice({
  gate,
  children,
}: {
  gate: NoticeGate;
  children: React.ReactNode;
}) {
  const data = useCurrentCampus();
  const notice = data?.notices.find(
    n =>
      n.place.type === 'gate' &&
      n.place.gate === gate &&
      n.status === 'gate_closed',
  );
  if (!data || !notice) return <>{children}</>;
  return (
    <GatePanel>
      {children}
      <GateDetails key={notice.id} data={data} notice={notice} gate={gate} />
    </GatePanel>
  );
}

function GateDetails({
  data,
  notice,
  gate,
}: {
  data: Active;
  notice: CampusNotice;
  gate: NoticeGate;
}) {
  const [opened, setOpened] = useState(false);
  const navigation = useNavigation();
  const theme = useTheme();
  const name = GATE_TEXT[gate].name;
  const when = sinceText(notice.lastConfirmedAt ?? notice.createdAt, data.now);
  return (
    <GateStatus>
      <GateRow>
        <GateLink
          accessibilityRole="button"
          accessibilityHint="Ver detalhes do fechamento sem sair do grupo"
          onPress={() => setOpened(true)}
        >
          <IconTile icon="lock" tone="warn" />
          <Copy accessibilityLiveRegion="polite">
            <Text weight="semibold">{name} fechado</Text>
            <Text variant="caption" tone="muted">
              {notice.confirmations ? 'Confirmado' : 'Publicado'} {when}
            </Text>
          </Copy>
          <Icon name="chevron_right" size={16} color={theme.colors.inkMuted} />
        </GateLink>
        <WatchButton
          display="compact"
          notice={notice}
          live={data.live}
          now={data.now}
        />
      </GateRow>
      <Text variant="meta">
        O encontro está mantido. Escolham juntos outra saída.
      </Text>
      <NoticeSheet
        notice={opened ? notice : null}
        live={data.live}
        now={data.now}
        onClose={() => setOpened(false)}
        onMap={item => {
          setOpened(false);
          navigation.navigate('Mapa', mapTarget(item.place));
        }}
      />
    </GateStatus>
  );
}
