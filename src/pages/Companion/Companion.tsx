import React, { useState } from 'react';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import styled from 'styled-components/native';

import {
  Button,
  EmptyState,
  ErrorState,
  List,
  ListRow,
  Notice,
  Section,
  SkeletonList,
  Text,
} from '@components/ui';
import { ScreenPanel } from '@templates/ScreenPanel';
import { useHeaderBack } from '@templates/Header/headerStore';
import { useBackHandler } from '@hooks/useBackHandler';
import { useNow } from '@features/AttendedClassesSchedule/useNow';
import { DepartureOffer } from '@features/Companion/DepartureOffer';
import {
  HowItWorksSheet,
  proofWaitText,
  type HowItWorksItem,
} from '@features/HowItWorks/HowItWorksSheet';
import { useSchedule } from '@root/modules/academics/presentation/queries';
import { useRoomSchedule } from '@root/modules/rooms/presentation/useRooms';
import { maracanaClasses } from '@root/modules/campus/domain/presence';
import { useCampus } from '@root/modules/campus/presentation/useCampus';
import { isCurrent } from '@root/modules/companion/domain/companion';
import {
  canAnswer,
  departureOptions,
} from '@root/modules/companion/domain/departure';
import { freeWindow } from '@root/modules/companion/domain/window';
import {
  clockText,
  companionErrorMessage,
  SPOT_TEXT,
} from '@root/modules/companion/presentation/companionText';
import { useMemberships } from '@root/modules/companion/presentation/useCompanion';
import { useDeparture } from '@root/modules/companion/presentation/useDeparture';
import { useCanInvite } from '@root/modules/delivery/presentation/DeliveryProvider';
import { InviteLine } from '@root/modules/delivery/presentation/InviteLine';
import { InviteSheet } from '@root/modules/delivery/presentation/InviteSheet';
import { COMPANION_INVITE } from '@root/modules/delivery/presentation/inviteText';
import type { RootDrawerParamList } from '@root/routes';
import { AppError } from '@root/shared/errors/AppError';
import { CallScreen } from './CallScreen';
import { DepartureDetails } from './DepartureDetails';

const Body = styled.View`
  gap: 16px;
`;
const fill = { flexGrow: 1 } as const;
const HOW_IT_WORKS: readonly HowItWorksItem[] = [
  {
    icon: 'verified',
    text: 'Só alunos com conta confirmada entram. O ponto de encontro fica dentro do campus.',
  },
  {
    icon: 'groups',
    text: 'Toque em “Topo ir junto” para entrar no grupo ou esperar outra pessoa. O trecho e a hora precisam ser iguais.',
  },
  {
    icon: 'schedule',
    text: 'Se ninguém topar até cinco minutos antes da saída, o pedido expira. Para tentar outro horário, você escolhe de novo.',
  },
  {
    icon: 'lock',
    text: 'Só o grupo vê seu primeiro nome. Dez minutos depois da saída, os nomes e o sinal saem da tela.',
  },
  {
    icon: 'location_on',
    text: 'O app não acompanha sua localização. O sinal ajuda a reconhecer o grupo, sem verificar identidades.',
  },
  {
    icon: 'flag',
    text: 'Você pode sair, bloquear ou denunciar. Se houver denúncia, a moderação pode identificar os participantes.',
  },
];

/** Uma única volta. Participações de volta feitas antes da atualização ainda abrem com a chave do aparelho. */
export function CompanionPage() {
  const now = useNow();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootDrawerParamList, 'Companhia agora'>>();
  const legacy = useMemberships().filter(
    item => item.kind === 'home' && isCurrent(item, now.getTime()),
  );
  const selected = legacy.find(item => item.callId === route.params?.callId);
  const close = () => navigation.setParams({ callId: undefined });
  useBackHandler(close, !!selected);
  useHeaderBack(selected ? close : null, 'Voltar à Companhia');
  if (selected) return <CallScreen callId={selected.callId} onBack={close} />;
  return <DeparturePage now={now} previous={legacy} />;
}

function DeparturePage({
  now,
  previous,
}: {
  now: Date;
  previous: ReturnType<typeof useMemberships>;
}) {
  const navigation = useNavigation();
  const schedule = useRoomSchedule(useSchedule().data);
  const { campus } = useCampus();
  const { slots } = departureOptions(
    freeWindow(maracanaClasses(schedule ?? [], campus), now),
    now,
  );
  const controller = useDeparture(now);
  const { query, departure } = controller;
  const afterWalk =
    departure?.phase === 'feedback' || departure?.phase === 'done';
  const reviewing =
    afterWalk || (!!departure && (canAnswer(departure) || !!departure.reply));
  const [explaining, setExplaining] = useState(false);
  const [inviting, setInviting] = useState(false);
  const canInvite = useCanInvite();
  const refresh = () => {
    void query.refetch();
  };
  const proofMissing =
    query.error instanceof AppError &&
    query.error.code === 'STUDENT_PROOF_UNAVAILABLE';
  let content: React.ReactNode;

  if (!query.data && query.isPending) {
    content = (
      <SkeletonList count={3} accessibilityLabel="Conferindo sua saída…" />
    );
  } else if (!query.data && proofMissing) {
    content = (
      <EmptyState
        icon="lock"
        title="Confirmando que você é aluno"
        text={proofWaitText()}
        action={{ label: 'Tentar de novo', icon: 'refresh', onPress: refresh }}
      />
    );
  } else if (!query.data && query.error) {
    content = (
      <ErrorState
        message={companionErrorMessage(query.error)}
        onRetry={refresh}
      />
    );
  } else if (departure) {
    content = (
      <DepartureDetails
        key={departure.request}
        departure={departure}
        controller={controller}
        slots={slots}
      />
    );
  } else if (!previous.length) {
    content = (
      <Body>
        <Text variant="titleXL" accessibilityRole="header">
          Voltar junto
        </Text>
        <DepartureOffer
          slots={slots}
          controller={controller}
          onAccepted={() => undefined}
        />
        <Text variant="meta" tone="muted">
          Se ninguém tiver topado ainda, o pedido fica só com você. O grupo se
          forma com duas pessoas e pode ter até oito.
        </Text>
      </Body>
    );
  }

  return (
    <>
      <ScreenPanel
        onRefresh={refresh}
        refreshing={false}
        contentContainerStyle={afterWalk ? fill : undefined}
      >
        <Body style={afterWalk ? fill : undefined}>
          {query.error && query.data && !(reviewing && controller.failure) ? (
            <Notice
              tone="warn"
              icon="cloud_off"
              text={
                afterWalk
                  ? 'Não deu para atualizar esta saída.'
                  : 'Não deu para atualizar. Confira o grupo antes de sair.'
              }
              onRetry={refresh}
            />
          ) : null}
          {content}
          {previous.length ? (
            <Section title="Seus grupos anteriores" first>
              <List>
                {previous.map(item => (
                  <ListRow
                    key={item.callId}
                    leadingIcon="directions_walk"
                    title={`Saída às ${clockText(item.at)}`}
                    subtitle={SPOT_TEXT[item.spot].name}
                    onPress={() =>
                      navigation.setParams({ callId: item.callId })
                    }
                  />
                ))}
              </List>
            </Section>
          ) : null}
          {canInvite && (!departure || departure.phase === 'waiting') ? (
            <InviteLine
              text="Convide colegas que fazem o mesmo caminho."
              onPress={() => setInviting(true)}
            />
          ) : null}
          {!reviewing ? (
            <Button
              variant="text"
              size="sm"
              icon="info"
              label="Como funciona"
              onPress={() => setExplaining(true)}
            />
          ) : null}
        </Body>
      </ScreenPanel>
      <InviteSheet
        invite={inviting ? COMPANION_INVITE : null}
        onClose={() => setInviting(false)}
      />
      <HowItWorksSheet
        visible={explaining}
        onClose={() => setExplaining(false)}
        items={HOW_IT_WORKS}
      />
    </>
  );
}
