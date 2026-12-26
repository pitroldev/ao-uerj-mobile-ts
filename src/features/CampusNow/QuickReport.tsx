import React, { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import styled, { useTheme } from 'styled-components/native';

import {
  Button,
  Icon,
  IconTile,
  Text,
  snackbar,
  type IconName,
} from '@components/ui';
import {
  STATUSES_BY_KIND,
  type CampusLive,
  type CampusNotice,
  type NoticeStatus,
} from '@root/modules/campus-now/domain/campusNow';
import {
  canFollow,
  pendingInterest,
  situation,
} from '@root/modules/campus-now/domain/live';
import {
  campusNowErrorMessage,
  clockText,
  optionText,
  sinceText,
} from '@root/modules/campus-now/presentation/campusNowText';
import { useCampusActions } from '@root/modules/campus-now/presentation/useCampusNow';
import { campusNotifies } from '@root/modules/notifications/application/NotificationSettings';
import { useNotificationSettings } from '@root/modules/notifications/presentation/useNotificationSettings';
import { RestaurantArt } from './RestaurantArt';
import {
  InterestTime,
  RequestButton,
  WatchButton,
  WatchUpdate,
} from './WatchButton';

const Panel = styled.View`
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radii.xl}px;
  border-top-right-radius: 0px;
  background-color: ${({ theme }) => theme.colors.surface};
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme }) => theme.colors.rule};
`;
const Banner = styled.Pressable`
  flex-direction: row;
  align-items: center;
  background-color: ${({ theme }) => theme.colors.brand};
`;
const Name = styled.View`
  flex: 1;
  padding: ${({ theme }) => theme.spacing.lg}px 0px
    ${({ theme }) => theme.spacing.lg}px ${({ theme }) => theme.spacing.lg}px;
  gap: ${({ theme }) => theme.spacing.xs}px;
`;
const Content = styled.View`
  padding: ${({ theme }) => theme.spacing.md}px;
  gap: ${({ theme }) => theme.spacing.md}px;
`;
const Line = styled.View`
  flex-direction: row;
  gap: ${({ theme }) => theme.spacing.sm}px;
  align-items: center;
`;
const Footer = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  border-top-width: ${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme }) => theme.colors.rule};
  margin-bottom: -6px;
`;
const Copy = styled.View`
  flex: 1;
  gap: ${({ theme }) => theme.spacing.xxs}px;
`;
const Actions = styled.View`
  flex-direction: row;
  gap: 6px;
  flex-wrap: wrap;
`;
const Choice = styled.Pressable<{ $wide: boolean; $selected: boolean }>`
  flex-grow: 1;
  flex-basis: ${({ $wide }) => ($wide ? '42%' : '0%')};
  padding: 9px 2px;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border-radius: ${({ theme }) => theme.radii.lg}px;
  min-height: 64px;
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme, $selected }) => ($selected ? theme.colors.accentLine : theme.colors.ruleStrong)};
  background-color: ${({ theme, $selected }) => ($selected ? theme.colors.accentSoft : theme.colors.surface)};
`;

type QuickKind = 'ru' | 'elevators';
type Props = {
  notices: readonly CampusNotice[];
  now: number;
  live?: CampusLive;
  disabled?: boolean;
};
const icons: Partial<Record<NoticeStatus, IconName>> = {
  no_queue: 'check',
  short_queue: 'group',
  long_queue: 'groups',
  closed: 'door_front',
  stopped: 'do_not_disturb_on',
};
function statusLabel(kind: QuickKind, status: NoticeStatus) {
  if (status === 'short_queue') return kind === 'ru' ? 'Pequena' : '~5 min';
  if (status === 'long_queue')
    return kind === 'ru' ? 'Grande' : '10 min ou mais';
  if (status === 'stopped') return 'Parados';
  return optionText(kind, status);
}

function Choices({
  kind,
  notices,
  live,
  disabled,
  now,
}: Props & { kind: QuickKind }) {
  const actions = useCampusActions();
  const [busy, setBusy] = useState<NoticeStatus | 'undo' | null>(null);
  const { width, fontScale } = useWindowDimensions();
  const theme = useTheme();
  const { pending, confirmed } = situation(notices, kind, now);
  const mine = pending?.mine ? pending : confirmed?.mine ? confirmed : null;
  async function report(status: NoticeStatus) {
    if (busy) return;
    setBusy(status);
    try {
      const result = await actions.report({
        kind,
        status,
        place: { type: kind },
      });
      if (result.notice.confirmed)
        snackbar.success(
          result.merged ? 'Obrigado por confirmar' : 'Aviso enviado',
          'A situação já aparece para os colegas.',
        );
    } catch (error) {
      snackbar.error(campusNowErrorMessage(error));
    } finally {
      setBusy(null);
    }
  }
  async function undo(id: string) {
    setBusy('undo');
    try {
      await actions.answer(id, 'end');
      snackbar.info('Aviso retirado');
    } catch (error) {
      snackbar.error(campusNowErrorMessage(error));
    } finally {
      setBusy(null);
    }
  }
  if (mine && !mine.confirmed) {
    return (
      <Line>
        <Icon name="check_circle" color={theme.status.good.ink} size={18} />
        <Copy>
          <Text variant="meta" weight="semibold">
            Seu relato foi enviado.
          </Text>
        </Copy>
        <Button
          label="Desfazer"
          variant="text"
          size="xs"
          loading={busy === 'undo'}
          disabled={disabled}
          onPress={() => {
            void undo(mine.id);
          }}
        />
      </Line>
    );
  }
  return (
    <Actions>
      {STATUSES_BY_KIND[kind]
        .filter(status => live || status !== 'no_queue')
        .map(status => {
          const existing = [pending, confirmed].find(n => n?.status === status);
          const answered = Boolean(existing?.mine || existing?.answer);
          const blocked = Boolean(disabled || busy || answered);
          const title = optionText(kind, status);
          return (
            <Choice
              key={status}
              $wide={width < 365 || fontScale > 1.12}
              $selected={Boolean(existing)}
              accessibilityRole="button"
              accessibilityState={{
                busy: busy === status,
                disabled: blocked,
                selected: answered,
              }}
              accessibilityLabel={`${kind === 'ru' ? 'Bandejão' : 'Elevadores'}, ${title}${answered ? ', você já informou' : existing ? ', confirmar' : ''}`}
              disabled={blocked}
              style={({ pressed }) =>
                pressed
                  ? { backgroundColor: theme.colors.accentSoft }
                  : undefined
              }
              onPress={() => {
                void report(status);
              }}
            >
              <Icon
                name={
                  busy === status
                    ? 'progress_activity'
                    : answered
                      ? 'check_circle'
                      : (icons[status] ?? 'campaign')
                }
                size={22}
                filled
                color={disabled ? theme.colors.inkMuted : theme.colors.accent}
              />
              <Text
                variant="caption"
                weight="semibold"
                tone={disabled ? 'muted' : 'accent'}
                align="center"
              >
                {statusLabel(kind, status)}
              </Text>
            </Choice>
          );
        })}
    </Actions>
  );
}

function freshness(notice: CampusNotice, now: number) {
  const at = notice.lastConfirmedAt ?? notice.createdAt;
  const when = now - at < 60_000 ? 'agora' : sinceText(at, now);
  if (!notice.confirmed) return 'Falta uma confirmação';
  if (!notice.confirmations) return `Publicado ${when} · nível ${notice.level}`;
  return `Confirmado ${when}`;
}

function countText(count: number) {
  return count === 1 ? '1 pessoa' : `${count} pessoas`;
}

/** Onde a resposta do pedido chega: o aviso só é prometido quando vai aparecer. */
function AnswerPlace() {
  const { snapshot } = useNotificationSettings();
  return (
    <Text variant="meta" tone="muted">
      {campusNotifies(snapshot)
        ? 'Você recebe um aviso se alguém confirmar a tempo.'
        : 'A resposta aparece aqui se alguém confirmar a tempo.'}
    </Text>
  );
}

export function RestaurantCard({
  onWait,
  onDetails,
  home = false,
  ...props
}: Props & {
  onWait: () => void;
  onDetails: (notice: CampusNotice) => void;
  home?: boolean;
}) {
  const { notices, now, live, disabled } = props;
  const { confirmed, pending, canRequest } = situation(notices, 'ru', now);
  const request = live?.watches.find(item => item.reason === 'request');
  const waiting =
    request && pendingInterest(request, now) ? request : undefined;
  const [skipped, setSkipped] = useState(false);
  const number = live?.requesters ?? 0;
  const asking =
    home &&
    !skipped &&
    !waiting &&
    !pending &&
    !confirmed &&
    number > 0 &&
    !disabled;
  const theme = useTheme();
  const recent = live?.watches
    .filter(
      w =>
        (w.reason === 'request' || w.reason === 'queue') &&
        !pendingInterest(w, now),
    )
    .sort(
      (a, b) => (b.answeredAt ?? b.expiresAt) - (a.answeredAt ?? a.expiresAt),
    )[0];
  const latest = pending ?? confirmed;
  const detail = !waiting && !asking ? latest : undefined;
  const status = latest
    ? optionText('ru', latest.status)
    : 'Sem relato recente';
  const title = waiting
    ? 'Pedido enviado'
    : asking
      ? countText(number)
      : status;
  const subtitle = waiting
    ? `Até ${clockText(waiting.expiresAt)}`
    : asking
      ? number === 1
        ? 'quer saber da fila'
        : 'querem saber da fila'
      : latest
        ? freshness(latest, now)
        : null;
  const hasUpdate = Boolean(
    recent &&
    (!latest || !recent.answeredAt || recent.answeredAt >= latest.createdAt),
  );
  const showRequest = Boolean(
    live && !waiting && canRequest && !pending?.mine && !disabled && !asking,
  );
  return (
    <Panel>
      <Banner
        disabled={!detail}
        accessible={!!detail}
        accessibilityRole={detail ? 'button' : undefined}
        accessibilityLabel={
          detail
            ? `Bandejão, ${title}. ${subtitle}. Ver detalhes do aviso`
            : undefined
        }
        onPress={() => {
          if (detail) onDetails(detail);
        }}
      >
        <Name accessibilityLiveRegion="polite">
          <Text variant="meta" weight="semibold" tone="onBrandMuted">
            Bandejão
          </Text>
          <Text variant="titleL" tone="onBrand">
            {title}
          </Text>
          {subtitle ? (
            <Line>
              <Text variant="caption" tone="onBrand" style={{ flexShrink: 1 }}>
                {subtitle}
              </Text>
              {detail ? (
                <Icon
                  name="chevron_right"
                  size={15}
                  color={theme.colors.onBrandMuted}
                />
              ) : null}
            </Line>
          ) : null}
        </Name>
        <RestaurantArt asking={Boolean(waiting || asking)} />
      </Banner>
      <Content>
        {waiting ? (
          <>
            <Line>
              <IconTile icon="schedule" tone="accent" />
              <Copy>
                <Text weight="semibold">
                  {countText(Math.max(1, number))} aguardando
                </Text>
                <AnswerPlace />
              </Copy>
            </Line>
            <InterestTime item={waiting} now={now} />
            <RequestButton active={waiting} disabled={disabled} />
          </>
        ) : null}
        {hasUpdate && recent ? (
          <WatchUpdate
            item={recent}
            notice={notices.find(n => n.id === recent.noticeId)}
            now={now}
            disabled={disabled}
          />
        ) : null}
        {(pending || waiting) && confirmed ? (
          <Line>
            <Icon name="history" color={theme.colors.inkMuted} size={18} />
            <Copy>
              <Text variant="caption" tone="muted">
                Última situação confirmada
              </Text>
              <Text weight="semibold" variant="meta">
                {optionText('ru', confirmed.status)} ·{' '}
                {sinceText(
                  confirmed.lastConfirmedAt ?? confirmed.createdAt,
                  now,
                )}
              </Text>
            </Copy>
          </Line>
        ) : confirmed && confirmed.confirmations > 0 && !hasUpdate ? (
          <Line>
            <Icon name="verified" size={18} color={theme.status.good.ink} />
            <Copy>
              <Text variant="meta" tone="muted">
                {countText(confirmed.confirmations)}{' '}
                {confirmed.confirmations === 1 ? 'confirmou' : 'confirmaram'}
              </Text>
            </Copy>
          </Line>
        ) : null}
        {showRequest ? (
          <>
            <Text variant="meta" tone="muted">
              Quer saber da fila? Peça uma atualização anônima. O pedido vale
              por 15 min.
            </Text>
            <RequestButton />
          </>
        ) : null}
        {waiting && pending ? (
          <Text variant="meta" weight="semibold">
            {optionText('ru', pending.status)} · Falta uma confirmação
          </Text>
        ) : null}
        {!disabled && !pending?.mine && (!skipped || latest) ? (
          <Text variant="meta" weight="semibold">
            {asking
              ? 'Está no bandejão? Como está a fila?'
              : 'Está lá agora? Avise em um toque.'}
          </Text>
        ) : null}
        {!skipped || latest ? <Choices kind="ru" {...props} /> : null}
        {live ? (
          <Footer>
            {asking ? (
              <Button
                variant="text"
                size="xs"
                icon="visibility_off"
                label="Não estou lá"
                onPress={() => setSkipped(true)}
              />
            ) : null}
            {!pending && confirmed && canFollow(confirmed, now) ? (
              <WatchButton
                notice={confirmed}
                live={live}
                now={now}
                disabled={disabled}
              />
            ) : null}
            <Button
              variant="text"
              size="xs"
              icon="timer"
              label="Ver espera"
              onPress={onWait}
            />
          </Footer>
        ) : null}
      </Content>
    </Panel>
  );
}

export function ElevatorCard(props: Props) {
  const { notices, now, live, disabled } = props;
  const { confirmed, pending } = situation(notices, 'elevators', now);
  const latest = pending ?? confirmed;
  const detail = latest
    ? `${optionText('elevators', latest.status)} · ${freshness(latest, now)}`
    : 'Sem relato recente';
  return (
    <Panel>
      <Content>
        <Line>
          <IconTile icon="elevator" tone="accent" />
          <Copy>
            <Text weight="semibold">Elevadores do bloco C</Text>
            <Text variant="meta" tone="muted">
              {detail}
            </Text>
          </Copy>
        </Line>
        {pending && confirmed ? (
          <Text variant="meta" tone="muted">
            Última confirmação · {optionText('elevators', confirmed.status)}{' '}
            {sinceText(confirmed.lastConfirmedAt ?? confirmed.createdAt, now)}
          </Text>
        ) : null}
        <Choices kind="elevators" {...props} />
        {confirmed && live && canFollow(confirmed, now) ? (
          <WatchButton
            notice={confirmed}
            live={live}
            now={now}
            disabled={disabled}
          />
        ) : null}
      </Content>
    </Panel>
  );
}
