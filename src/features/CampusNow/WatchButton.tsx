import React, { useState } from 'react';
import styled, { useTheme } from 'styled-components/native';
import { Button, Icon, Text, snackbar } from '@components/ui';
import { attempt } from '@root/shared/attempt';
import { useAppServices } from '@root/app/providers/AppServicesProvider';
import {
  isLive,
  type CampusInterest,
  type CampusLive,
  type CampusNotice,
} from '@root/modules/campus-now/domain/campusNow';
import {
  canFollow,
  pendingInterest,
} from '@root/modules/campus-now/domain/live';
import {
  campusNowErrorMessage,
  clockText,
  sinceText,
} from '@root/modules/campus-now/presentation/campusNowText';
import { useCampusActions } from '@root/modules/campus-now/presentation/useCampusNow';
import type { CampusDelivery } from '@root/modules/notifications/application/NotificationSettings';

const Copy = styled.View`
  flex-shrink: 1;
  gap: ${({ theme }) => theme.spacing.xs}px;
`;
const Line = styled.View`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;
const Update = styled.View`
  gap: ${({ theme }) => theme.spacing.sm}px;
  padding: ${({ theme }) => theme.spacing.md}px;
  background-color: ${({ theme }) => theme.colors.surfaceMuted};
  border-radius: ${({ theme }) => theme.radii.lg}px;
`;
const Track = styled.View`
  height: 5px;
  overflow: hidden;
  border-radius: 4px;
  background-color: ${({ theme }) => theme.colors.surfaceStrong};
`;
const Fill = styled.View`
  height: 100%;
  background-color: ${({ theme }) => theme.colors.accent};
`;
const Options = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
`;

/** O app só promete o aviso que vai mesmo aparecer no celular. */
function resultText(delivery: CampusDelivery, until: string) {
  switch (delivery) {
    case 'notification':
      return `Você recebe um aviso se alguém confirmar até ${until}.`;
    case 'denied':
      return `Notificações desligadas: se alguém confirmar até ${until}, o resultado aparece só no app.`;
    case 'off':
      return `Avisos do campus desligados: se alguém confirmar até ${until}, o resultado aparece só no app.`;
    case 'app':
      return `Se alguém confirmar até ${until}, o resultado aparece no app.`;
  }
}

const showError = (error: unknown) =>
  snackbar.error(campusNowErrorMessage(error));

function useWatchAction() {
  const { watch } = useCampusActions();
  const { notifications } = useAppServices();
  const [busy, setBusy] = useState(false);
  const change = async (source: string, enable: boolean, quiet = false) => {
    if (busy) return;
    setBusy(true);
    await attempt(async () => {
      const live = await watch(source, enable);
      const entry = live.watches.find(item => item.source === source);
      if (!quiet) {
        const request = source === 'ru';
        if (enable && entry) {
          // o pedido já vale: recusar a permissão não o cancela
          const delivery = await notifications.settings
            .allowCampusAlerts(entry.startedAt)
            .catch(() => 'app' as const);
          snackbar.success(
            request ? 'Pedido enviado' : 'Alerta ativado',
            resultText(delivery, clockText(entry.expiresAt)),
          );
        } else snackbar.info(request ? 'Pedido cancelado' : 'Alerta cancelado');
      }
    }, showError).finally(() => setBusy(false));
  };
  return { busy, change };
}

function labelFor(notice: CampusNotice) {
  switch (notice.kind) {
    case 'ru':
      return 'Me avise se diminuir';
    case 'power':
      return 'Me avise se a luz voltar';
    case 'access':
      return 'Me avise se reabrir';
    default:
      return 'Me avise se voltarem';
  }
}

type Props = { live?: CampusLive; now: number; disabled?: boolean };
export function WatchButton({
  notice,
  live,
  now,
  disabled,
  display = 'inline',
}: Props & {
  notice: CampusNotice;
  display?: 'inline' | 'compact' | 'featured';
}) {
  const { busy, change } = useWatchAction();
  if (!live || !canFollow(notice, now)) return null;
  const active = live.watches.find(
    item => item.source === notice.id && pendingInterest(item, now),
  );
  const compact = display === 'compact';
  const label = active
    ? `Até ${clockText(active.expiresAt)} · Cancelar`
    : labelFor(notice);
  return (
    <Button
      icon={active ? 'check_circle' : 'notifications'}
      size="xs"
      block={display === 'featured'}
      variant={
        display === 'featured'
          ? active
            ? 'outline'
            : 'primary'
          : compact
            ? 'outline'
            : 'text'
      }
      selected={compact && !!active}
      label={
        compact
          ? active
            ? `Até ${clockText(active.expiresAt)}`
            : 'Me avise'
          : label
      }
      accessibilityLabel={
        active
          ? `Cancelar alerta de ${active.label} até ${clockText(active.expiresAt)}`
          : `${label}. Um aviso nos próximos 30 minutos`
      }
      disabled={disabled}
      loading={busy}
      onPress={() => {
        void change(notice.id, !active);
      }}
    />
  );
}

export function RequestButton({
  active,
  disabled,
}: {
  active?: CampusInterest;
  disabled?: boolean;
}) {
  const { busy, change } = useWatchAction();
  return (
    <Button
      icon={active ? undefined : 'campaign'}
      size="sm"
      block
      variant={active ? 'outline' : 'primary'}
      label={active ? 'Cancelar pedido' : 'Pedir atualização'}
      disabled={disabled}
      loading={busy}
      onPress={() => {
        void change('ru', !active);
      }}
    />
  );
}

/** O fim do prazo, sem resposta, não é sinal de que a situação mudou. */
export function InterestTime({
  item,
  now,
}: {
  item: CampusInterest;
  now: number;
}) {
  const time = Math.max(0, item.expiresAt - Math.max(now, item.startedAt));
  const minutes = Math.ceil(time / 60_000);
  const fraction = Math.min(
    1,
    time / Math.max(1, item.expiresAt - item.startedAt),
  );
  return (
    <Copy>
      <Track>
        <Fill style={{ width: `${fraction * 100}%` }} />
      </Track>
      <Options>
        <Text tone="muted" variant="caption">
          Até {clockText(item.expiresAt)}
        </Text>
        <Text variant="caption" weight="semibold" tabular>
          {minutes} min {minutes === 1 ? 'restante' : 'restantes'}
        </Text>
      </Options>
    </Copy>
  );
}

export function WatchUpdate({
  item,
  notice,
  now,
  disabled,
}: {
  item: CampusInterest;
  notice?: CampusNotice;
  now: number;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const { busy, change } = useWatchAction();
  const { thank } = useCampusActions();
  const [thanking, setThanking] = useState(false);
  const request = item.reason === 'request';
  const answered = item.answeredAt !== null;
  const active = pendingInterest(item, now);
  const title = active
    ? item.label
    : answered
      ? request
        ? 'Pedido respondido'
        : item.reason === 'queue'
          ? 'A fila diminuiu'
          : 'Mudança confirmada'
      : request
        ? 'Pedido encerrado'
        : `${item.label} · Alerta encerrado`;
  const message = active
    ? {
        request: 'Aguardando notícias do bandejão.',
        queue: 'Quando a fila diminuir.',
        gate: 'Quando o portão reabrir.',
        power: 'Quando a luz voltar.',
        elevators: 'Quando os elevadores voltarem.',
      }[item.reason]
    : (item.message ?? 'O prazo terminou sem uma confirmação.');
  const acknowledge = async (id: string) => {
    setThanking(true);
    await attempt(async () => {
      await thank(id);
      snackbar.success(
        'Valeu enviado',
        'Quem avisou recebe seu agradecimento.',
      );
    }, showError).finally(() => setThanking(false));
  };
  return (
    <Update>
      <Line accessibilityLiveRegion="polite">
        <Icon
          name={
            active ? 'notifications' : answered ? 'check_circle' : 'schedule'
          }
          color={answered ? theme.status.good.ink : theme.colors.accent}
        />
        <Copy>
          <Text variant="callout" weight="semibold">
            {title}
          </Text>
          <Text variant="meta" tone="muted">
            {message}
          </Text>
        </Copy>
      </Line>
      {active ? <InterestTime item={item} now={now} /> : null}
      {answered && request ? (
        <Copy>
          <Text variant="caption" tone="muted">
            {clockText(item.startedAt)} · Você pediu uma atualização
          </Text>
          {notice &&
          notice.createdAt >= item.startedAt &&
          notice.createdAt < item.answeredAt! ? (
            <Text variant="caption" tone="muted">
              {clockText(notice.createdAt)} · Primeiro relato
            </Text>
          ) : null}
          <Text variant="caption" tone="muted">
            {clockText(item.answeredAt!)} · Confirmação de outro aluno
          </Text>
        </Copy>
      ) : answered ? (
        <Text variant="caption" tone="muted">
          Confirmado {sinceText(item.answeredAt!, now)}
        </Text>
      ) : null}
      <Options>
        {answered && notice && !notice.mine && isLive(notice, now) ? (
          <Button
            size="xs"
            variant="text"
            icon="thumb_up"
            label={notice.thanked ? 'Valeu enviado' : 'Agradecer'}
            disabled={disabled || notice.thanked || busy}
            loading={thanking}
            onPress={() => {
              void acknowledge(notice.id);
            }}
          />
        ) : null}
        <Button
          size="xs"
          variant="text"
          label={
            active
              ? request
                ? 'Cancelar pedido'
                : 'Cancelar alerta'
              : 'Dispensar'
          }
          disabled={disabled || thanking}
          loading={busy}
          onPress={() => {
            void change(item.source, false, !active);
          }}
        />
      </Options>
    </Update>
  );
}
