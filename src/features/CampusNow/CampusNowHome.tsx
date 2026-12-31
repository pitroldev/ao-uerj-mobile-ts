import React, { useMemo, useState } from 'react';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import styled from 'styled-components/native';

import {
  Button,
  IconTile,
  List,
  ListRow,
  Section,
  Tag,
  Text,
  snackbar,
} from '@components/ui';
import { attempt } from '@root/shared/attempt';
import type { RootDrawerParamList } from '@root/routes';
import { useAppServices } from '@root/app/providers/AppServicesProvider';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type { CampusId } from '@root/modules/campus/domain/campus';
import {
  isLive,
  type CampusNotice,
  type NoticeAnswer,
} from '@root/modules/campus-now/domain/campusNow';
import {
  askTarget,
  classSpots,
  nearReason,
  onCampusToday,
} from '@root/modules/campus-now/domain/nearby';
import {
  campusNowErrorMessage,
  colleagues,
  KIND_TEXT,
  nearText,
  noticeTitle,
  pointsText,
  shortPlaceText,
  sinceText,
} from '@root/modules/campus-now/presentation/campusNowText';
import {
  HOME_POLL_MS,
  useCampusActions,
  useCampusNotices,
  useCampusNowState,
} from '@root/modules/campus-now/presentation/useCampusNow';
import { isFeatureDisabled } from '@root/modules/delivery/domain/appStatus';
import { useRemoteStatus } from '@root/modules/delivery/presentation/DeliveryProvider';
import { useOnlineStatus } from '@root/modules/academics/presentation/useOnlineStatus';
import {
  mealWindow,
  pendingInterest,
} from '@root/modules/campus-now/domain/live';
import { ElevatorCard, RestaurantCard } from './QuickReport';
import { WatchUpdate } from './WatchButton';
import { CampusIntroCard } from './CampusIntroCard';
import { StillThereCard } from './StillThereCard';

const Stack = styled.View`
  gap: ${({ theme }) => theme.spacing.md}px;
`;
const Summary = styled(Text)`
  margin-top: -${({ theme }) => theme.spacing.xs}px;
  margin-bottom: ${({ theme }) => theme.spacing.sm}px;
`;

/** Quantos avisos o Início mostra antes de "Ver todos". */
const HOME_LIMIT = 2;

type CampusNowParams = NonNullable<RootDrawerParamList['Agora no campus']>;

type Props = {
  schedule: readonly AttendedClassesSchedule[];
  now: Date;
  /** O campus da pessoa: quem é de outro só está de passagem no Maracanã. */
  campus?: CampusId;
};

/**
 * "Agora no campus" no Início, sempre à vista (quem nunca abriu o menu também
 * fica sabendo que existe). Com o aluno no campus pela grade: a pergunta
 * "ainda está lá?" de um aviso no caminho da aula, respondida ali mesmo, ou
 * os avisos confirmados de agora, os do caminho primeiro; sem aviso, uma
 * linha só ("Sem avisos recentes", com Avisar). Fora do campus ou sem
 * resposta do servidor, a linha diz para que serve, sem prometer nada. Na
 * primeira vez, uma apresentação curta toma o lugar da linha. Quem é de outro
 * campus e tem aula no Maracanã hoje vê só o que há de verdade lá, sem a
 * apresentação nem a linha.
 */
export function CampusNowHome(props: Props) {
  const { campusNow } = useAppServices();
  const { status } = useRemoteStatus();
  // sem a sessão de aluno (simulador, app fora da loja) ou desligado pelo aviso remoto
  if (!campusNow.supported || isFeatureDisabled(status, 'campus')) return null;
  return <CampusSlot {...props} />;
}

function CampusSlot({ schedule, now, campus = 'maracana' }: Props) {
  const { campusNow } = useAppServices();
  const navigation = useNavigation();
  const focused = useIsFocused();
  const visiting = campus !== 'maracana';
  const heading = visiting ? 'Agora no Maracanã' : 'Agora no campus';
  const nowMs = now.getTime();
  const onCampus = onCampusToday(schedule, now, { home: campus });
  const spots = useMemo(() => classSpots(schedule, now), [schedule, now]);
  const state = useCampusNowState();
  const online = useOnlineStatus();
  const enabled = onCampus || state.trackingUntil > nowMs;
  const query = useCampusNotices({
    enabled,
    poll: focused && enabled,
    interval: HOME_POLL_MS,
  });
  const disabled = !online || query.isPaused || Boolean(query.error);
  const actions = useCampusActions();
  const [busy, setBusy] = useState<NoticeAnswer | null>(null);

  // a tela abre no campus da pessoa; daqui, sempre nos avisos do Maracanã
  const go = (params: Omit<CampusNowParams, 'campus'> = {}) =>
    navigation.navigate('Agora no campus', { ...params, campus: 'maracana' });
  const open = () => go();
  const report = () => go({ report: true });

  // a apresentação, até o aluno abrir a tela ou dispensar (só depois de ler
  // as escolhas da conta, para não piscar)
  const introducing =
    state.scope !== null && !state.visited && !state.introduced;
  const quiet = (line: 'calm' | 'about') =>
    visiting ? null : introducing ? (
      <Section
        title="Agora no campus"
        action={<Tag tone="accent" label="Novo" />}
      >
        <CampusIntroCard
          onOpen={open}
          onDismiss={() => {
            void campusNow.dismissIntro().catch(() => undefined);
          }}
        />
      </Section>
    ) : (
      <Section title="Agora no campus">
        <List>
          {line === 'calm' ? (
            <ListRow
              leading={<IconTile icon="campaign" tone="accent" />}
              title="Sem avisos recentes"
              subtitle="Está por lá? Conte o que viu."
              trailing={
                <Button
                  variant="text"
                  size="sm"
                  icon="campaign"
                  label="Avisar"
                  disabled={disabled}
                  onPress={report}
                />
              }
              onPress={open}
              accessibilityLabel="Agora no campus: sem avisos recentes. Ver os avisos"
            />
          ) : (
            <ListRow
              leading={<IconTile icon="campaign" tone="accent" />}
              title="Avisos sobre o campus"
              subtitle="Bandejão e elevadores por quem está lá."
              trailing={
                <Button
                  size="sm"
                  variant="text"
                  icon="campaign"
                  label="Avisar"
                  disabled={!online}
                  onPress={report}
                />
              }
              onPress={open}
              accessibilityLabel="Agora no campus: avisos sobre o campus. Ver"
            />
          )}
        </List>
      </Section>
    );

  // fora do campus pela grade, sem consultar nada
  if (!enabled) return quiet('about');
  // sem resposta (sem internet, aluno ainda sem confirmação): não promete calma
  if (!query.data) return query.error ? quiet('about') : null;
  const notices = query.data.notices.filter(notice => isLive(notice, nowMs));
  const ask = askTarget(notices, spots, {
    skipped: state.skipped,
    now: nowMs,
    prefer: state.asked,
  });

  const answer = async (notice: CampusNotice, value: NoticeAnswer) => {
    setBusy(value);
    await attempt(
      async () => {
        const result = await actions.answer(notice.id, value);
        const points = result.you.earned
          ? ` · ${pointsText(result.you.earned)}`
          : '';
        snackbar.success(
          value === 'confirm' ? `Confirmado${points}` : `Anotado${points}`,
          value === 'confirm'
            ? 'Quem vai passar por lá agradece.'
            : result.notice.state === 'active'
              ? 'Quando mais colegas disserem que acabou, o aviso sai do mapa.'
              : 'O aviso saiu do mapa.',
        );
      },
      error => snackbar.error(campusNowErrorMessage(error)),
    ).finally(() => setBusy(null));
  };

  const action = (
    <Button
      variant="text"
      size="sm"
      label="Ver todos"
      icon="chevron_right"
      iconPosition="end"
      onPress={open}
    />
  );

  const live = query.data.live;
  const meal =
    live &&
    (mealWindow(now) ||
      live.watches.some(
        item => item.reason === 'request' || item.reason === 'queue',
      ));
  const change = live?.watches.find(
    item =>
      item.reason !== 'queue' &&
      item.reason !== 'request' &&
      !pendingInterest(item, nowMs),
  );
  const elevator =
    live &&
    !meal &&
    !ask &&
    spots.some(spot => Number(spot.floor) >= 3 && !spot.live);
  const trigger = (
    <Button
      variant="text"
      size="sm"
      icon="campaign"
      label="Avisar"
      disabled={disabled}
      onPress={report}
    />
  );
  const openAlerts = () => go({ view: 'alerts' });
  if (meal || change || elevator || live?.watches.length) {
    return (
      <Section title={heading} action={trigger}>
        <Stack>
          {disabled ? (
            <Text tone="muted" variant="meta">
              Dados salvos · {sinceText(query.dataUpdatedAt, nowMs)}. Atualize
              para avisar.
            </Text>
          ) : null}
          {change ? (
            <WatchUpdate item={change} now={nowMs} disabled={disabled} />
          ) : null}
          {meal ? (
            <RestaurantCard
              home
              notices={notices}
              live={live}
              now={nowMs}
              disabled={disabled}
              onDetails={item => go({ noticeId: item.id })}
              onWait={() => go({ view: 'wait' })}
            />
          ) : null}
          {elevator ? (
            <ElevatorCard
              notices={notices}
              now={nowMs}
              live={live}
              disabled={disabled}
            />
          ) : null}
          {ask && !disabled && ask.notice.kind !== 'ru' ? (
            <StillThereCard
              notice={ask.notice}
              near={ask.near}
              now={nowMs}
              busy={busy}
              onAnswer={(item, value) => {
                void answer(item, value);
              }}
              onSkip={item => {
                void actions.skip(item.id).catch(() => undefined);
              }}
            />
          ) : null}
          {live?.watches.some(
            item => item.reason !== 'request' && pendingInterest(item, nowMs),
          ) ? (
            <Button
              variant="text"
              icon="notifications"
              label="Meus alertas temporários"
              size="xs"
              onPress={openAlerts}
            />
          ) : null}
          <Button
            variant="text"
            size="sm"
            icon="arrow_forward"
            label="Ver todos os avisos"
            onPress={open}
          />
        </Stack>
      </Section>
    );
  }
  if (ask && !disabled)
    return (
      <Section title={heading} action={trigger}>
        <StillThereCard
          notice={ask.notice}
          near={ask.near}
          now={nowMs}
          busy={busy}
          onAnswer={(notice, value) => {
            void answer(notice, value);
          }}
          onSkip={notice => {
            void actions.skip(notice.id).catch(() => undefined);
          }}
        />
        {action}
      </Section>
    );

  // os que valem para todos (e os do aluno), os do caminho primeiro
  const shown = notices
    .filter(notice => notice.confirmed || notice.mine)
    .map(notice => ({ notice, near: nearReason(notice, spots) }))
    .sort(
      (a, b) =>
        Number(b.near !== null) - Number(a.near !== null) ||
        b.notice.confirmations - a.notice.confirmations ||
        b.notice.createdAt - a.notice.createdAt,
    );
  if (!shown.length) return quiet('calm');
  const helpers = query.data.helpersToday;
  const summary = `${shown.length} ${shown.length === 1 ? 'aviso agora' : 'avisos agora'}${helpers ? ` · ${colleagues(helpers)} ${helpers === 1 ? 'ajudou' : 'ajudaram'} hoje` : ''}`;

  return (
    <Section title={heading} action={trigger}>
      <Summary variant="meta" tone="muted">
        {summary}
      </Summary>
      <List>
        {shown.slice(0, HOME_LIMIT).map(({ notice, near }) => (
          <ListRow
            key={notice.id}
            leading={
              <IconTile icon={KIND_TEXT[notice.kind].icon} tone="accent" />
            }
            title={noticeTitle(notice)}
            subtitle={
              notice.mine
                ? `Seu aviso · ${shortPlaceText(notice.place)}`
                : near
                  ? nearText(near)
                  : `${shortPlaceText(notice.place)} · ${sinceText(notice.lastConfirmedAt ?? notice.createdAt, nowMs)}`
            }
            chevron
            onPress={open}
          />
        ))}
      </List>
      {action}
    </Section>
  );
}
