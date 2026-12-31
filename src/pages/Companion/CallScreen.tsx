import React, { useEffect, useRef, useState } from 'react';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import styled, { useTheme } from 'styled-components/native';

import {
  Avatar,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  List,
  ListRow,
  Notice,
  Section,
  Skeleton,
  Tag,
  Text,
  snackbar,
} from '@components/ui';
import { ScreenPanel } from '@templates/ScreenPanel';
import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import {
  CompanionError,
  PHRASES_BY_KIND,
  seatsLeft,
  type CallMember,
  type MemberCall,
  type PhraseId,
} from '@root/modules/companion/domain/companion';
import {
  callTitle,
  clockText,
  companionErrorMessage,
  DESTINATION_TEXT,
  goingText,
  LEAVE_PHRASE,
  PHRASE_TEXT,
  seatsText,
  SPOT_TEXT,
} from '@root/modules/companion/presentation/companionText';
import {
  companionKeys,
  useMemberCall,
  useMemberships,
} from '@root/modules/companion/presentation/useCompanion';
import { attempt } from '@root/shared/attempt';
import { useNotificationSettings } from '@root/modules/notifications/presentation/useNotificationSettings';
import { MeetingMap } from './MeetingMap';
import { mapPlaceOf, meetingPins } from './meetingPoints';
import { ReportSheet } from './ReportSheet';

const Head = styled.View`
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

const Below = styled.View`
  margin-top: ${({ theme }) => theme.spacing.md}px;
`;

const Step = styled.View`
  flex-direction: row;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing.md}px;
  padding: ${({ theme }) => theme.spacing.sm}px 0px;
`;

const StepNumber = styled.View`
  width: ${({ theme }) => theme.sizes.tag}px;
  height: ${({ theme }) => theme.sizes.tag}px;
  border-radius: ${({ theme }) => theme.sizes.tag / 2}px;
  align-items: center;
  justify-content: center;
  background-color: ${({ theme }) => theme.colors.fill};
`;

const StepBody = styled.View`
  flex: 1;
  gap: ${({ theme }) => theme.spacing.xxs}px;
`;

const People = styled.View`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md}px;
`;

const Faces = styled.View`
  flex-direction: row;
`;

const Face = styled.View<{ $first: boolean }>`
  margin-left: ${({ $first }) => ($first ? 0 : -8)}px;
  border-radius: 14px;
  border-width: 2px;
  border-color: ${({ theme }) => theme.colors.background};
`;

/** Os recados prontos: botões que quebram em linhas. */
const Phrases = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

const Grow = styled.View`
  flex: 1;
`;

/** O tamanho dos rostos de "Quem vai" e do recado. */
const FACE = 24;

type Props = {
  callId: string;

  onBack: () => void;
};

/** "Júlia, Lucas e você"; "Você e Lucas" quando quem chamou é o aluno. */
function namesText(call: MemberCall): string {
  const names = call.members.map(member => (member.you ? 'você' : member.name));
  const text =
    names.length < 2
      ? names.join('')
      : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
  return text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1);
}

/** Só abre uma participação de volta iniciada antes da atualização. */
export function CallScreen({
  callId,

  onBack,
}: Props) {
  const theme = useTheme();
  const navigation = useNavigation();
  const focused = useIsFocused();
  const queryClient = useQueryClient();
  const { companion, campusMap } = useAppServices();
  const { account } = useIdentity();
  const scope = account?.scope ?? 'signed-out';
  const memberships = useMemberships();
  const membership = memberships.find(item => item.callId === callId);
  const query = useMemberCall(membership ? callId : null, { poll: focused });
  const { snapshot: notices, settings } = useNotificationSettings();
  const [busy, setBusy] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  // quem chamou tira alguém: a confirmação, com o nome
  const [removing, setRemoving] = useState<CallMember | null>(null);

  const member = query.data?.kind === 'home' ? query.data : undefined;
  const call = member;

  // alguém entrou: o aviso aparece com o app aberto (não há push)
  const seen = useRef<string[] | null>(null);
  useEffect(() => {
    if (!member) return;
    const names = member.members
      .filter(item => !item.you)
      .map(item => item.name);
    const previous = seen.current;
    seen.current = names;
    if (!previous) return;
    // quem não estava antes (dois com o mesmo nome contam como dois)
    const before = [...previous];
    const arrived = names.filter(item => {
      const index = before.indexOf(item);
      if (index < 0) return true;
      before.splice(index, 1);
      return false;
    });
    if (arrived.length)
      snackbar.info(
        `${arrived.join(', ')} ${arrived.length === 1 ? 'entrou' : 'entraram'}`,
        `${callTitle(member)}: agora são ${member.going}.`,
      );
  }, [member]);

  const gone =
    query.error instanceof CompanionError &&
    (query.error.refusal === 'gone' || query.error.refusal === 'not_member');

  if (!call) {
    if (membership && query.isLoading)
      return (
        <ScreenPanel>
          <Skeleton width="40%" height={24} />
          <Below>
            <Skeleton width="80%" height={28} />
          </Below>
          <Below>
            <Skeleton height={196} radius={theme.radii.xl} cut />
          </Below>
        </ScreenPanel>
      );
    // dentro da chamada, uma falha de rede não é a chamada que acabou
    if (membership && query.error && !gone)
      return (
        <ScreenPanel>
          <ErrorState
            message={companionErrorMessage(query.error, 'home')}
            onRetry={() => {
              void query.refetch();
            }}
          />
        </ScreenPanel>
      );
    return (
      <ScreenPanel>
        <EmptyState
          icon="groups"
          title="Isso não está mais aqui"
          text="Passou do horário, quem abriu encerrou ou saiu do ar."
          action={{ label: 'Voltar à Companhia', onPress: onBack }}
        />
      </ScreenPanel>
    );
  }

  const spot = SPOT_TEXT[call.spot];
  const destination = call.destination
    ? DESTINATION_TEXT[call.destination]
    : null;
  const title = callTitle(call);
  const host = Boolean(membership?.host);
  const ended = Boolean(call.endedAt);
  const left = seatsLeft(call);
  const pins = meetingPins(campusMap.atlas, call);
  const place = mapPlaceOf(call);
  const exit =
    destination && destination.exit !== call.spot
      ? SPOT_TEXT[destination.exit]
      : null;

  const refresh = (next: MemberCall) =>
    queryClient.setQueryData(companionKeys.call(scope, callId), next);

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    await attempt(action, error =>
      snackbar.error(companionErrorMessage(error, 'home')),
    ).finally(() => setBusy(null));
  }

  const say = (phrase: PhraseId) => {
    void run(phrase, async () => {
      refresh(await companion.say(callId, phrase));
      snackbar.success(
        'Recado enviado',
        `“${PHRASE_TEXT[phrase]}” para quem vai.`,
      );
    });
  };

  const leave = () => {
    void run('leave', async () => {
      await companion.leave(callId);
      setConfirmLeave(false);

      snackbar.success(
        host ? 'Grupo encerrado' : 'Você saiu',
        host
          ? 'Quem ia vê que você encerrou.'
          : `${call.host} vê só a contagem diminuir.`,
      );
      onBack();
    });
  };

  const close = () => {
    void companion.forget(callId).then(() => {
      onBack();
    });
  };

  const remove = (person: CallMember) => {
    void run('remove', async () => {
      refresh(await companion.remove(callId, person.ref));

      setRemoving(null);
      snackbar.success(
        `${person.name} saiu do grupo`,
        'Não vê mais os nomes nem os recados. Se foi algo grave, denuncie também.',
      );
    });
  };

  const steps = destination ? (
    <>
      <Step>
        <StepNumber>
          <Text variant="caption" tone="onFill">
            1
          </Text>
        </StepNumber>
        <StepBody>
          <Text weight="semibold">
            {spot.name}, {clockText(call.at)}
          </Text>
          <Text variant="meta" tone="muted">
            {spot.detail}
          </Text>
        </StepBody>
      </Step>
      {exit ? (
        <Step>
          <StepNumber>
            <Text variant="caption" tone="onFill">
              2
            </Text>
          </StepNumber>
          <StepBody>
            <Text weight="semibold">Saída pelo {exit.short}</Text>
            <Text variant="meta" tone="muted">
              {exit.detail}
            </Text>
          </StepBody>
        </Step>
      ) : null}
      <Step>
        <StepNumber>
          <Text variant="caption" tone="onFill">
            {exit ? 3 : 2}
          </Text>
        </StepNumber>
        <StepBody>
          <Text weight="semibold">{destination.name}</Text>
          <Text variant="meta" tone="muted">
            Cada um segue o seu caminho dali
          </Text>
        </StepBody>
      </Step>
    </>
  ) : (
    <Step>
      <Icon
        name="location_on"
        size={theme.sizes.icon.xxl}
        color={theme.colors.accent}
      />
      <StepBody>
        <Text weight="semibold">
          {spot.name}, {clockText(call.at)}
        </Text>
        <Text variant="meta" tone="muted">
          {spot.detail}
        </Text>
      </StepBody>
    </Step>
  );

  const phrases = PHRASES_BY_KIND[call.kind];
  const notify =
    membership &&
    notices.supported &&
    notices.permission !== null &&
    notices.permission !== 'granted';

  const footer = [
    <Button
      key="report"
      variant="outline"
      icon="report"
      label="Denunciar"
      disabled={busy !== null}
      onPress={() => setReporting(true)}
    />,
    ended ? (
      <Button key="close" label="Fechar" onPress={close} />
    ) : (
      <Button
        key="leave"
        variant="outline"
        label={host ? 'Encerrar' : 'Sair'}
        disabled={busy !== null}
        onPress={() => setConfirmLeave(true)}
      />
    ),
  ];

  return (
    <>
      <ScreenPanel
        footer={footer}
        refreshing={query.isRefetching && !query.isLoading}
        onRefresh={() => {
          void query.refetch();
        }}
      >
        <Head>
          <Tag tone="neutral" icon="directions_walk" label="Voltar junto" />
          <Text variant="titleL" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="meta" tone="muted">
            {host ? 'Você abriu' : `${call.host} abriu`} · some às{' '}
            {clockText(call.expiresAt)} · {seatsText(left)}
          </Text>
        </Head>

        {ended ? (
          <Below>
            <Notice
              tone="neutral"
              icon="info"
              text="Quem abriu encerrou este grupo. Ninguém mais entra e ele sai do ar no horário."
            />
          </Below>
        ) : null}

        <Section title="Onde" dense>
          <MeetingMap
            pins={pins}
            accessibilityLabel={`Mapa: ${spot.name}${
              destination
                ? `, saída pelo ${exit?.short}, ${destination.name}`
                : ''
            }`}
          />
          <Below>{steps}</Below>
          {place ? (
            <Button
              variant="text"
              size="sm"
              icon="location_on"
              label="Ver no Mapa"
              onPress={() => navigation.navigate('Mapa', { place })}
            />
          ) : null}
        </Section>

        {call.note ? (
          <Below>
            <Card muted>
              <Text variant="caption" tone="muted">
                {host ? 'Seu recado' : `Recado de ${call.host}`}
              </Text>
              <Text>{call.note}</Text>
            </Card>
          </Below>
        ) : null}

        <Section title="Quem vai" note={goingText(call.going)}>
          {host && !ended ? (
            // quem chamou vê cada pessoa e pode tirar quem incomodar
            <List>
              {call.members.map((item, index) => (
                <ListRow
                  key={item.ref || `${item.name}-${index}`}
                  dense
                  leading={
                    <Avatar name={item.name} tone="accent" size={FACE} />
                  }
                  title={item.you ? 'Você' : item.name}
                  titleWeight="regular"
                  meta={item.host ? 'Abriu' : undefined}
                  trailing={
                    !item.host && item.ref ? (
                      <Button
                        variant="text"
                        size="xs"
                        label="Tirar"
                        accessibilityLabel={`Tirar ${item.name} do grupo`}
                        disabled={busy !== null}
                        onPress={() => setRemoving(item)}
                      />
                    ) : undefined
                  }
                />
              ))}
            </List>
          ) : (
            <People>
              <Faces>
                {call.members.slice(0, 5).map((item, index) => (
                  <Face key={`${item.name}-${index}`} $first={index === 0}>
                    <Avatar name={item.name} tone="accent" size={FACE} />
                  </Face>
                ))}
              </Faces>
              <Grow>
                <Text>{namesText(call)}</Text>
              </Grow>
            </People>
          )}
        </Section>

        {!ended ? (
          <Section title="Recados" note="só frases prontas">
            <Phrases accessibilityLabel="Mandar recado">
              {phrases.map(phrase => (
                <Button
                  key={phrase}
                  variant="outline"
                  size="xs"
                  label={PHRASE_TEXT[phrase]}
                  loading={busy === phrase}
                  disabled={busy !== null}
                  onPress={() => say(phrase)}
                />
              ))}
              <Button
                variant="outline"
                size="xs"
                label={LEAVE_PHRASE}
                disabled={busy !== null}
                onPress={() => setConfirmLeave(true)}
              />
            </Phrases>
            {call.feed.length ? (
              <Below>
                <List>
                  {[...call.feed].reverse().map((entry, index) => (
                    <ListRow
                      key={`${entry.at}-${index}`}
                      dense
                      leading={
                        <Avatar name={entry.name} tone="accent" size={FACE} />
                      }
                      title={`${entry.you ? 'Você' : entry.name}: ${PHRASE_TEXT[entry.phrase]}`}
                      titleWeight="regular"
                      aside={clockText(entry.at)}
                    />
                  ))}
                </List>
              </Below>
            ) : (
              <Below>
                <Text variant="meta" tone="muted">
                  Nenhum recado ainda.
                </Text>
              </Below>
            )}
          </Section>
        ) : null}

        {notify ? (
          <Below>
            <Notice
              tone="info"
              icon="notifications"
              text="Ative os avisos para lembrar 10 minutos antes da saída e, depois, avisar que chegou."
              action={
                notices.permission === 'blocked'
                  ? {
                      label: 'Abrir configurações',
                      onPress: () => {
                        void settings.openSettings();
                      },
                    }
                  : {
                      label: 'Ativar avisos',
                      onPress: () => {
                        void settings.requestPermission();
                      },
                    }
              }
            />
          </Below>
        ) : null}

        {membership && !ended ? (
          <Below>
            <Text variant="meta" tone="muted">
              40 minutos depois da saída, o app pergunta se você quer avisar que
              chegou. Recados e quem entra aparecem com o app aberto.
            </Text>
          </Below>
        ) : null}
      </ScreenPanel>

      <ReportSheet
        visible={reporting}
        callId={callId}
        title={title}

        host={host}
        onClose={() => setReporting(false)}
        onReported={() => setReporting(false)}
      />

      <BottomSheet
        visible={removing !== null}
        onClose={() => setRemoving(null)}
        title={removing ? `Tirar ${removing.name} do grupo?` : ''}
        swipeToClose={busy === null}
        footer={[
          <Button
            key="back"
            variant="outline"
            label="Voltar"
            disabled={busy !== null}
            onPress={() => setRemoving(null)}
          />,
          <Button
            key="remove"
            label="Tirar"
            loading={busy === 'remove'}
            loadingLabel="Tirando…"
            onPress={() => {
              if (removing) remove(removing);
            }}
          />,
        ]}
      >
        <Text tone="muted">
          {removing?.name} sai e deixa de ver os nomes e os recados. A vaga
          volta para a lista. Se foi algo grave, denuncie também: a moderação
          vê.
        </Text>
      </BottomSheet>

      <BottomSheet
        visible={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        title={host ? `Encerrar o grupo?` : `Sair do grupo?`}
        swipeToClose={busy === null}
        footer={[
          <Button
            key="back"
            variant="outline"
            label="Voltar"
            disabled={busy !== null}
            onPress={() => setConfirmLeave(false)}
          />,
          <Button
            key="leave"
            label={host ? 'Encerrar' : 'Sair'}
            loading={busy === 'leave'}
            loadingLabel={host ? 'Encerrando…' : 'Saindo…'}
            onPress={leave}
          />,
        ]}
      >
        <Text tone="muted">
          {host
            ? 'Ninguém mais entra, e quem ia vê que você encerrou.'
            : `Sua vaga volta para a lista, e ${call.host} vê só a contagem diminuir. Você deixa de ver os recados e os participantes.`}
        </Text>
      </BottomSheet>
    </>
  );
}
