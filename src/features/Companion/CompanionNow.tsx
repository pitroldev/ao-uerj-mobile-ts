import React, { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import styled from 'styled-components/native';
import {
  BottomSheet,
  Button,
  IconTile,
  List,
  ListRow,
  OptionList,
  Section,
  Text,
} from '@components/ui';
import { useAppServices } from '@root/app/providers/AppServicesProvider';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { isCurrent } from '@root/modules/companion/domain/companion';
import {
  closesAt,
  departureOptions,
  type DeclineReason,
} from '@root/modules/companion/domain/departure';
import { freeWindow } from '@root/modules/companion/domain/window';
import {
  clockText,
  SPOT_TEXT,
} from '@root/modules/companion/presentation/companionText';
import {
  DECLINE_TEXT,
  ROUTE_TEXT,
} from '@root/modules/companion/presentation/departureText';
import { useMemberships } from '@root/modules/companion/presentation/useCompanion';
import { useCompanionInvite } from '@root/modules/companion/presentation/useCompanionInvite';
import { useDeparture } from '@root/modules/companion/presentation/useDeparture';
import { isFeatureDisabled } from '@root/modules/delivery/domain/appStatus';
import { useRemoteStatus } from '@root/modules/delivery/presentation/DeliveryProvider';
import { DepartureOffer } from './DepartureOffer';

type Props = { schedule: readonly AttendedClassesSchedule[]; now: Date };

export function CompanionNow(props: Props) {
  const { companion } = useAppServices();
  const { status } = useRemoteStatus();
  if (!companion.supported || isFeatureDisabled(status, 'companion'))
    return null;
  return <CompanionSlot {...props} />;
}

function CompanionSlot({ schedule, now }: Props) {
  const navigation = useNavigation();
  const memberships = useMemberships();
  const legacy = memberships.find(
    item => item.kind === 'home' && isCurrent(item, now.getTime()),
  );
  const { slots, invite } = departureOptions(freeWindow(schedule, now), now);
  const { seen, dismiss, dismissed, ready } = useCompanionInvite(now);
  const show = invite && ready && !dismissed && !legacy;
  const controller = useDeparture(now, show);
  const { departure, query, focused, checking, hasHint } = controller;
  const [asking, setAsking] = useState(false);
  const open = () => navigation.navigate('Companhia agora');
  const offer = show && !departure && !hasHint && !query.isLoading;
  useEffect(() => {
    if (focused && offer) seen();
  }, [focused, offer, seen]);

  if (departure && departure.phase !== 'done') {
    const { gate, title } = ROUTE_TEXT[departure.route];
    const labels = {
      waiting: checking
        ? 'Conferir o grupo'
        : `Esperando companhia até ${clockText(closesAt(departure.at))}`,
      formed: 'Grupo formado',
      expired: 'O grupo não se formou',
      ended: 'O grupo foi encerrado',
      feedback: 'Encontrou alguém do grupo?',
    };
    return (
      <Section title="Voltar junto">
        <List>
          <ListRow
            title={
              query.isError ? 'Conferir sua saída' : labels[departure.phase]
            }
            leading={
              <IconTile
                icon={departure.phase === 'formed' ? 'groups' : 'schedule'}
                tone="accent"
              />
            }
            subtitle={
              query.isError
                ? 'Não foi possível atualizar a saída.'
                : `${clockText(departure.at)} · ${gate} · ${title}`
            }
            onPress={open}
          />
        </List>
      </Section>
    );
  }
  if (legacy)
    return (
      <Section title="Voltar junto">
        <List>
          <ListRow
            title="Seu grupo de volta"
            subtitle={`${SPOT_TEXT[legacy.spot].short} · ${clockText(legacy.at)}`}
            leadingIcon="directions_walk"
            onPress={() =>
              navigation.navigate('Companhia agora', { callId: legacy.callId })
            }
          />
        </List>
      </Section>
    );
  if (!departure && hasHint && query.isError)
    return (
      <Section title="Voltar junto">
        <List>
          <ListRow
            title="Conferir seu pedido"
            subtitle="Não foi possível atualizar a saída."
            leadingIcon="cloud_off"
            onPress={open}
          />
        </List>
      </Section>
    );
  if (!offer && !asking) return null;
  return (
    <>
      {offer ? (
        <Section
          title="Voltar junto"
          action={
            <Button
              variant="link"
              size="sm"
              label="Hoje não"
              disabled={controller.busy}
              onPress={() => {
                controller.record('declined');
                setAsking(true);
                void dismiss();
              }}
            />
          }
        >
          <DepartureOffer
            controller={controller}
            slots={slots}
            onAccepted={open}
          />
        </Section>
      ) : null}
      {asking ? (
        <DeclineSheet
          onClose={() => setAsking(false)}
          answer={reason => {
            controller.record(reason);
            setAsking(false);
          }}
        />
      ) : null}
    </>
  );
}

const Body = styled.View`
  gap: 12px;
  padding-top: 8px;
`;
function DeclineSheet({
  onClose,
  answer,
}: {
  onClose: () => void;
  answer: (reason: DeclineReason) => void;
}) {
  const [reason, setReason] = useState<DeclineReason | null>(null);
  return (
    <BottomSheet
      visible
      title="Sobre a volta de hoje"
      onClose={onClose}
      footer={[
        <Button key="skip" variant="text" label="Pular" onPress={onClose} />,
        <Button
          key="reply"
          label="Responder"
          disabled={!reason}
          onPress={() => {
            if (reason) answer(reason);
          }}
        />,
      ]}
    >
      <Body>
        <Text>Por que você decidiu não ir com o grupo?</Text>
        <Text variant="meta" tone="muted">
          Responder é opcional. Você ainda pode combinar a volta pelo menu.
        </Text>
        <OptionList
          accessibilityLabel="Motivo"
          options={DECLINE_TEXT}
          value={reason}
          onSelect={setReason}
        />
        <Text variant="meta" tone="muted">
          A resposta entra só na contagem, sem seu nome.
        </Text>
      </Body>
    </BottomSheet>
  );
}
