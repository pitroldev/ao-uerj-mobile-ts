import { useManualRefresh } from './useManualRefresh';
import React, { useState } from 'react';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import styled from 'styled-components/native';

import {
  Button,
  EmptyState,
  ErrorState,
  FootNote,
  IconTile,
  Notice,
  Section,
  snackbar,
  SkeletonList,
  Text,
} from '@components/ui';
import { ScreenPanel } from '@templates/ScreenPanel';
import { WatchButton, WatchUpdate } from '@features/CampusNow/WatchButton';
import { attempt } from '@root/shared/attempt';
import { QueryNotice } from '@root/modules/academics/presentation/QueryNotice';
import { useOnlineStatus } from '@root/modules/academics/presentation/useOnlineStatus';
import {
  canFollow,
  pendingInterest,
} from '@root/modules/campus-now/domain/live';
import {
  campusNowErrorMessage,
  KIND_TEXT,
  noticeTitle,
  placeText,
} from '@root/modules/campus-now/presentation/campusNowText';
import {
  useCampusActions,
  useCampusNotices,
} from '@root/modules/campus-now/presentation/useCampusNow';
import { useNotificationSettings } from '@root/modules/notifications/presentation/useNotificationSettings';

const Stack = styled.View`
  gap: ${({ theme }) => theme.spacing.md}px;
`;
const Card = styled.View`
  padding: ${({ theme }) => theme.spacing.md}px;
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme }) => theme.colors.rule};
  border-radius: ${({ theme }) => theme.radii.xl}px;
  border-top-right-radius: 0px;
  background-color: ${({ theme }) => theme.colors.surface};
`;
const Line = styled.View`
  flex-direction: row;
  gap: ${({ theme }) => theme.spacing.md}px;
  align-items: center;
`;
const Copy = styled.View`
  flex: 1;
`;

export function AlertsView({
  now,
  onBack,
}: {
  now: number;
  onBack: () => void;
}) {
  const focused = useIsFocused();
  const navigation = useNavigation();
  const query = useCampusNotices({ poll: focused });
  const refresh = useManualRefresh(query.refetch);
  const { snapshot, settings } = useNotificationSettings();
  const online = useOnlineStatus();
  const [clearing, setClearing] = useState(false);
  const { watch } = useCampusActions();
  const disabled =
    clearing || !online || query.isPaused || Boolean(query.error);
  const { live, notices = [] } = query.data ?? {};
  const active = live?.watches.filter(w => pendingInterest(w, now)) ?? [];
  const cancelAll = async () => {
    setClearing(true);
    await attempt(
      async () => {
        // Serializar mantém o último retrato da conta, mesmo quando as respostas demoram.
        for (const item of active) await watch(item.source, false);
        snackbar.info('Acompanhamento encerrado');
      },
      error => snackbar.error(campusNowErrorMessage(error)),
    ).finally(() => setClearing(false));
  };
  const results =
    live?.watches
      .filter(w => !pendingInterest(w, now))
      .sort(
        (a, b) => (b.answeredAt ?? b.expiresAt) - (a.answeredAt ?? a.expiresAt),
      ) ?? [];
  const options = notices.filter(
    n => canFollow(n, now) && !active.some(item => item.source === n.id),
  );
  const ready =
    snapshot.ready && snapshot.supported && snapshot.campusInBackground;
  const denied = snapshot.permission === 'blocked';
  const preference = snapshot.preferences.campusAlerts;
  return (
    <ScreenPanel {...refresh}>
      <Stack>
        <Text variant="titleL" accessibilityRole="header">
          Alertas temporários
        </Text>
        <Text variant="meta" tone="muted">
          Acompanhe uma mudança por 30 min. Cada alerta avisa uma única vez,
          depois da confirmação dos colegas.
        </Text>
        <QueryNotice
          portal={false}
          isPaused={query.isPaused}
          isFetching={false}
          error={query.error}
          retry={query.refetch}
          hasData={Boolean(query.data)}
          dataUpdatedAt={query.dataUpdatedAt}
        />
        {ready && (!preference || snapshot.permission !== 'granted') ? (
          <Notice
            tone="info"
            icon="notifications"
            text="Os resultados ficam aqui. Ative as notificações para receber avisos com o app fechado."
            action={{
              label: !preference
                ? 'Ver preferências'
                : denied
                  ? 'Abrir configurações'
                  : 'Ligar avisos',
              onPress: () => {
                if (!preference) navigation.navigate('Notificações');
                else
                  void (denied
                    ? settings.openSettings()
                    : settings.requestPermission());
              },
            }}
          />
        ) : null}
        {query.isLoading ? (
          <SkeletonList count={3} accessibilityLabel="Carregando os alertas…" />
        ) : !query.data ? (
          <ErrorState
            message={campusNowErrorMessage(query.error)}
            onRetry={() => {
              void query.refetch();
            }}
          />
        ) : null}
      </Stack>
      {active.length ? (
        <Section title="Acompanhando" note={String(active.length)}>
          <Stack>
            {active.map(item => (
              <WatchUpdate
                key={item.id}
                item={item}
                now={now}
                disabled={disabled}
              />
            ))}
            {active.length > 1 ? (
              <Button
                variant="outline"
                label="Cancelar todos"
                disabled={disabled}
                loading={clearing}
                onPress={() => {
                  void cancelAll();
                }}
              />
            ) : null}
          </Stack>
        </Section>
      ) : null}
      {results.length ? (
        <Section title="Atualizações">
          <Stack>
            {results.map(item => (
              <WatchUpdate
                key={item.id}
                item={item}
                notice={notices.find(n => n.id === item.noticeId)}
                now={now}
                disabled={disabled}
              />
            ))}
          </Stack>
        </Section>
      ) : null}
      {live ? (
        <Section title="O que acompanhar">
          <Stack>
            {options.length ? (
              options.map(n => (
                <Card key={n.id}>
                  <Line>
                    <IconTile icon={KIND_TEXT[n.kind].icon} tone="accent" />
                    <Copy>
                      <Text weight="semibold">{noticeTitle(n)}</Text>
                      <Text tone="muted" variant="meta">
                        {placeText(n)}
                      </Text>
                    </Copy>
                  </Line>
                  <WatchButton
                    notice={n}
                    now={now}
                    live={live}
                    disabled={disabled}
                  />
                </Card>
              ))
            ) : (
              <EmptyState
                icon="notifications"
                title="Nenhum outro alerta disponível"
                text="Quando houver uma fila, elevadores parados, falta de luz ou portão fechado com confirmação, você poderá acompanhar por aqui."
              />
            )}
            <FootNote
              icon="schedule"
              text="Pedidos de atualização do bandejão valem por 15 min. A entrega com o app fechado depende das configurações do celular."
            />
            <Button
              variant="text"
              label="Ver todos os avisos"
              icon="arrow_back"
              onPress={onBack}
            />
          </Stack>
        </Section>
      ) : null}
    </ScreenPanel>
  );
}
