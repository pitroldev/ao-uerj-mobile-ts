import React, { useState } from 'react';
import styled, { useTheme } from 'styled-components/native';
import {
  BottomSheet,
  Button,
  Card,
  Icon,
  IconTile,
  List,
  ListRow,
  Notice,
  Section,
  SkeletonList,
  Text,
} from '@components/ui';
import { NameSheet } from './NameSheet';
import { isValidName } from '@root/modules/companion/domain/companion';
import {
  closesAt,
  DEPARTURE_ROUTES,
  type Departure,
  type DepartureChoice,
  type DepartureRoute,
} from '@root/modules/companion/domain/departure';
import { useCompanionName } from '@root/modules/companion/presentation/useCompanion';
import { clockText } from '@root/modules/companion/presentation/companionText';
import { ROUTE_TEXT } from '@root/modules/companion/presentation/departureText';
import type { DepartureController } from '@root/modules/companion/presentation/useDeparture';
import { DepartureArt } from './DepartureArt';

const Hero = styled.View`
  overflow: hidden;
  background-color: #092f5c;
  min-height: 104px;
  padding: 14px 16px;
  justify-content: center;
`;
const Art = styled.View`
  position: absolute;
  right: 0;
  bottom: 0;
  width: 100%;
  aspect-ratio: 2.876;
  max-width: 450px;
`;
const Details = styled.View`
  padding: 14px;
  gap: 12px;
`;
const Stack = styled.View`
  gap: 6px;
`;
const Line = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 10px;
`;
const LockLine = styled(Line)`
  align-items: flex-start;
`;
const Expand = styled.View`
  flex: 1;
`;
const Fields = styled.View`
  gap: 16px;
  padding-top: 8px;
`;
const Primary = styled.View`
  flex-grow: 1;
`;
const Wide = styled.View`
  flex: 1;
  min-width: 120px;
`;
const WrappingLine = styled(Line)`
  flex-wrap: wrap;
`;

type Props = {
  controller: DepartureController;
  slots: number[];
  onAccepted: () => void;
};

/** O mesmo texto e o mesmo aceite no Início e na tela de Companhia. */
export function DepartureOffer({ controller, slots, onAccepted }: Props) {
  const profile = useCompanionName();
  const theme = useTheme();
  const [adjusting, setAdjusting] = useState(false);
  const [required, setRequired] = useState(false);
  const at = slots[0];
  if (!at)
    return (
      <Notice
        icon="schedule"
        tone="neutral"
        text="Os horários de hoje já passaram. Confira as saídas amanhã."
      />
    );
  if (!profile.ready)
    return (
      <SkeletonList count={1} accessibilityLabel="Preparando sua saída…" />
    );
  const until = clockText(closesAt(at));
  const name = profile.name;
  const valid = isValidName(name);
  const { send, busy } = controller;
  async function accept() {
    if (!valid) {
      setRequired(true);
      return;
    }
    if (await send({ action: 'accept', at, route: 'station', name }))
      onAccepted();
  }

  return (
    <>
      <Card padding={0}>
        <Hero>
          <Art pointerEvents="none">
            <DepartureArt />
          </Art>
          <Text variant="meta" weight="semibold" color="#c6e5ff">
            Saída sugerida
          </Text>
          <Text variant="display" color="#fff" tabular>
            {clockText(at)}
          </Text>
          <Text variant="meta" weight="medium" color="#fff">
            Metrô e trem
          </Text>
        </Hero>
        <Details>
          <Stack>
            <Text variant="headline">Até a Estação Maracanã</Text>
            <Text tone="muted">Encontro no Portão 1, do lado de dentro.</Text>
          </Stack>
          <LockLine>
            <Icon name="lock" size={17} color={theme.colors.inkMuted} />
            <Expand>
              <Text variant="meta" tone="muted">
                Você só entra se alguém topar até{' '}
                <Text variant="meta" weight="semibold">
                  {until}
                </Text>
                .{' '}
                {valid
                  ? 'Só o grupo vê o nome '
                  : 'Só o grupo vê seu primeiro nome'}
                {valid ? (
                  <Text variant="meta" weight="semibold">
                    {name}
                  </Text>
                ) : null}
                .
              </Text>
            </Expand>
          </LockLine>
          <WrappingLine>
            <Primary>
              <Button
                block
                icon="groups"
                label="Topo ir junto"
                loading={busy}
                loadingLabel="Confirmando…"
                onPress={() => {
                  void accept();
                }}
              />
            </Primary>
            <Button
              variant="text"
              icon="tune"
              label="Ajustar"
              disabled={busy}
              onPress={() => {
                controller.record('adjusted');
                controller.clearFailure();
                setAdjusting(true);
              }}
            />
          </WrappingLine>
          {!adjusting ? (
            <DepartureFailure controller={controller} onAccepted={onAccepted} />
          ) : null}
        </Details>
      </Card>
      {adjusting ? (
        <DeparturePicker
          controller={controller}
          slots={slots}
          onAccepted={onAccepted}
          onClose={() => setAdjusting(false)}
        />
      ) : null}
      {required ? (
        <NameSheet
          visible
          required
          name={name}
          fallback={profile.fallback}
          onSave={profile.setName}
          onClose={() => setRequired(false)}
        />
      ) : null}
    </>
  );
}

export function DepartureFailure({
  controller,
  onAccepted,
}: {
  controller: DepartureController;
  onAccepted?: () => void;
}) {
  const { failure, busy, send, clearFailure } = controller;
  if (!failure) return null;
  const { action } = failure;
  const details =
    action.action === 'accept'
      ? `${ROUTE_TEXT[action.route].gate} · ${clockText(action.at)}. `
      : '';
  const retry = async () => {
    if ((await send(action)) && action.action === 'accept') onAccepted?.();
  };
  return (
    <Notice
      tone="warn"
      text={details + failure.message}
      action={
        failure.retry && !busy
          ? {
              label: 'Tentar de novo',
              onPress: () => {
                void retry();
              },
            }
          : { label: 'Fechar', onPress: clearFailure }
      }
    />
  );
}

type PickerProps = Props & {
  pending?: Departure;
  onClose: () => void;
  initial?: Pick<DepartureChoice, 'route' | 'at'>;
};

/** Ao ajustar uma espera, o pedido que já existe continua valendo até salvar. */
export function DeparturePicker({
  controller,
  slots,
  onAccepted,
  onClose,
  pending,
  initial,
}: PickerProps) {
  const profile = useCompanionName();
  const [editing, setEditing] = useState<'route' | 'name' | null>(null);
  const [route, setRoute] = useState<DepartureRoute>(
    pending?.route ?? initial?.route ?? 'station',
  );
  const [at, setAt] = useState(pending?.at ?? initial?.at ?? slots[0]);
  const [ownName, setOwnName] = useState(pending?.name ?? profile.name);
  const info = ROUTE_TEXT[route];
  const { send, busy, clearFailure } = controller;
  const valid = isValidName(ownName);
  const choices =
    pending &&
    !slots.includes(pending.at) &&
    controller.now < closesAt(pending.at)
      ? [pending.at, ...slots.filter(slot => slot > pending.at)].slice(0, 2)
      : slots;
  const available = choices.includes(at) && controller.now < closesAt(at);
  const unchanged =
    !!pending &&
    pending.at === at &&
    pending.route === route &&
    pending.name === ownName;
  const close = () => {
    if (!busy) {
      clearFailure();
      onClose();
    }
  };
  const success = () => {
    onClose();
    onAccepted();
  };
  async function submit() {
    if (!valid) {
      setEditing('name');
      return;
    }
    if (
      await send({
        action: 'accept',
        route,
        at,
        name: ownName,
        ...(pending ? { replace: pending.request } : {}),
      })
    )
      success();
  }
  if (editing === 'name')
    return (
      <NameSheet
        visible
        name={ownName}
        fallback={profile.fallback}
        required={!valid}
        onClose={() => setEditing(null)}
        onSave={async name => {
          if (!(await profile.setName(name))) return false;
          setOwnName(name.trim());
          clearFailure();
          return true;
        }}
      />
    );
  if (editing === 'route')
    return (
      <BottomSheet
        visible
        onClose={() => setEditing(null)}
        title="Até onde vamos juntos?"
      >
        <Fields>
          <List>
            {DEPARTURE_ROUTES.map(value => {
              const item = ROUTE_TEXT[value];
              return (
                <ListRow
                  key={value}
                  title={item.title}
                  subtitle={`${item.gate} · ${item.detail}`}
                  leading={<IconTile icon={item.icon} />}
                  chevron
                  highlighted={value === route}
                  onPress={() => {
                    setRoute(value);
                    setEditing(null);
                    clearFailure();
                  }}
                />
              );
            })}
          </List>
          <Text variant="meta" tone="muted">
            O encontro é do lado de dentro do portão. Depois do trecho em comum,
            cada um segue seu caminho.
          </Text>
        </Fields>
      </BottomSheet>
    );

  return (
    <BottomSheet
      visible
      onClose={close}
      title="Voltar junto"
      swipeToClose={!busy}
      footer={
        <Button
          block
          icon={pending ? 'check' : 'groups'}
          label={pending ? 'Salvar alteração' : 'Topo ir junto'}
          loading={busy}
          disabled={unchanged || !available || !profile.ready}
          onPress={() => {
            void submit();
          }}
        />
      }
    >
      <Fields>
        <Section
          first
          dense
          title="Trecho da volta"
          action={
            <Button
              size="sm"
              variant="text"
              label="Trocar"
              icon="swap_horiz"
              disabled={busy}
              onPress={() => setEditing('route')}
            />
          }
        >
          <ListRow
            title={info.title}
            subtitle={`${info.detail} · ${info.gate}`}
            leading={<IconTile icon={info.icon} />}
            inset={0}
            onPress={() => setEditing('route')}
            disabled={busy}
            chevron={false}
          />
        </Section>
        <Stack>
          <Text variant="callout" weight="semibold">
            Horário de saída
          </Text>
          <WrappingLine>
            {choices.map(slot => (
              <Wide key={slot}>
                <Button
                  block
                  label={clockText(slot)}
                  variant="outline"
                  selected={at === slot}
                  accessibilityState={{ selected: at === slot }}
                  icon={at === slot ? 'check' : undefined}
                  disabled={busy}
                  onPress={() => {
                    setAt(slot);
                    clearFailure();
                  }}
                />
              </Wide>
            ))}
          </WrappingLine>
          <Text variant="meta" tone="muted">
            Encontro no {info.gate}, do lado de dentro.
          </Text>
        </Stack>
        {available ? (
          <Notice
            tone="info"
            icon="lock"
            text={`Você só entra no grupo se mais alguém topar até ${clockText(closesAt(at))}. Só quem entrar vai ver seu nome.`}
          />
        ) : (
          <Notice
            tone="warn"
            text="O prazo desse horário passou. Escolha outra saída."
          />
        )}
        <Line>
          <Expand>
            <Text>
              {valid ? 'Você aparece como ' : 'Escolha seu primeiro nome'}
              {valid ? <Text weight="semibold">{ownName}</Text> : null}
            </Text>
          </Expand>
          <Button
            label="Editar"
            variant="text"
            icon="edit"
            size="sm"
            disabled={busy}
            onPress={() => setEditing('name')}
          />
        </Line>
        {pending ? (
          <Text variant="meta" tone="muted">
            Seu pedido atual vale até você salvar a alteração.
          </Text>
        ) : null}
        <DepartureFailure controller={controller} onAccepted={success} />
      </Fields>
    </BottomSheet>
  );
}
