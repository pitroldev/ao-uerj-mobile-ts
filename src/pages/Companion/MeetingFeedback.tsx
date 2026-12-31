import React, { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import styled, { useTheme } from 'styled-components/native';

import { Button, Card, Divider, Icon, Spinner, Text } from '@components/ui';
import { DepartureFailure } from '@features/Companion/DepartureOffer';
import type {
  Departure,
  DepartureReply,
} from '@root/modules/companion/domain/departure';
import { clockText } from '@root/modules/companion/presentation/companionText';
import { ROUTE_TEXT } from '@root/modules/companion/presentation/departureText';
import type { DepartureController } from '@root/modules/companion/presentation/useDeparture';
import { MeetingArt } from './MeetingArt';

const Body = styled.View`
  gap: ${({ theme }) => theme.spacing.xxl}px;
`;
const Page = styled(Body)`
  flex-grow: 1;
  justify-content: space-between;
`;
const Heading = styled.View`
  gap: ${({ theme }) => theme.spacing.sm}px;
`;
const Privacy = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.xs}px;
`;
const Note = styled(Text)`
  flex-shrink: 1;
`;
const Options = styled.View<{ $stack: boolean }>`
  flex-direction: ${({ $stack }) => ($stack ? 'column' : 'row')};
  gap: ${({ theme }) => theme.spacing.md}px;
`;
const Option = styled.View<{ $stack: boolean }>`
  ${({ $stack }) => ($stack ? '' : 'flex: 1;')}
`;
const Label = styled.View<{ $stack: boolean }>`
  flex-direction: ${({ $stack }) => ($stack ? 'row' : 'column')};
  justify-content: center;
  align-items: center;
  padding: ${({ theme, $stack }) => ($stack ? theme.spacing.md : theme.spacing.xl)}px
    ${({ theme }) => theme.spacing.sm}px;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

const choices = [
  { value: 'yes', icon: 'group', label: 'Sim, encontrei' },
  { value: 'no', icon: 'person_search', label: 'Não encontrei' },
] as const;

type Props = {
  departure: Departure;
  controller: DepartureController;
};

/** A mesma pergunta no grupo ainda aberto e depois da saída. */
export function MeetingQuestion({ departure, controller }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const theme = useTheme();
  const { busy, send } = controller;
  const [sending, setSending] = useState<DepartureReply | null>(null);
  const inline = departure.phase === 'formed';
  const stack = width - 2 * theme.layout.gutter < 300 * fontScale;

  async function answer(reply: DepartureReply) {
    setSending(reply);
    // `.finally` da promessa: o React Compiler 1.0 não compila try/finally.
    await send({
      action: 'answer',
      request: departure.request,
      reply,
    }).finally(() => setSending(null));
  }

  return (
    <Body>
      <Heading>
        <Text
          variant={inline ? 'headline' : 'titleXL'}
          accessibilityRole="header"
          align="center"
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="standard"
        >
          Encontrou alguém do grupo?
        </Text>
        <Privacy>
          <Icon
            name="lock"
            size={theme.sizes.icon.sm}
            color={theme.colors.inkMuted}
          />
          <Note variant="meta" tone="muted" align="center">
            Só você vê sua resposta.
          </Note>
        </Privacy>
      </Heading>
      <Heading>
        <Options $stack={stack}>
          {choices.map(({ value, icon, label }) => (
            <Option key={value} $stack={stack}>
              <Card
                padding={0}
                style={{ borderColor: theme.colors.accentLine }}
                accessibilityLabel={label}
                accessibilityState={{ disabled: busy, busy: sending === value }}
                disabled={busy}
                onPress={() => {
                  void answer(value);
                }}
              >
                <Label $stack={stack}>
                  {sending === value ? (
                    <Spinner size={theme.sizes.icon.empty} />
                  ) : (
                    <Icon
                      name={icon}
                      color={theme.colors.accent}
                      size={theme.sizes.icon.empty}
                    />
                  )}
                  <Note align="center" weight="semibold" tone="accent">
                    {label}
                  </Note>
                </Label>
              </Card>
            </Option>
          ))}
        </Options>
        <Button
          variant="link"
          label="Pular"
          loading={sending === 'skip'}
          disabled={busy}
          onPress={() => {
            void answer('skip');
          }}
        />
      </Heading>
    </Body>
  );
}

export function MeetingFeedback({
  departure,
  controller,
  onReport,
  reporting,
}: Props & { onReport: () => void; reporting: boolean }) {
  const theme = useTheme();
  const navigation = useNavigation();
  const { width, height, fontScale } = useWindowDimensions();
  const { gate, title } = ROUTE_TEXT[departure.route];
  const { reply } = departure;
  const showScene = height >= 460 * fontScale && height >= width;
  const twoLines = width - 2 * theme.layout.gutter < 235 * fontScale;
  return (
    <Page>
      <Heading>
        {showScene ? <MeetingArt /> : null}
        <Text variant="meta" weight="medium" tone="muted" align="center">
          {gate} · {clockText(departure.at)}
          {twoLines ? '\n' : ' · '}
          {title}
        </Text>
      </Heading>
      <Body>
        {!reporting ? <DepartureFailure controller={controller} /> : null}
        {reply ? (
          <>
            <Heading>
              <Text
                align="center"
                variant="titleXL"
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
              >
                {reply === 'skip' ? 'Saída encerrada' : 'Valeu por responder!'}
              </Text>
              <Text align="center" tone="muted">
                {reply === 'skip'
                  ? 'Você pulou a pergunta.'
                  : 'Sua resposta ajuda a melhorar as próximas saídas.'}
              </Text>
            </Heading>
            <Button
              block
              icon="home"
              label="Voltar ao Início"
              onPress={() => navigation.navigate('Início')}
            />
          </>
        ) : (
          <MeetingQuestion departure={departure} controller={controller} />
        )}
      </Body>
      <Heading>
        <Divider />
        <Button
          icon="flag"
          variant="link"
          size="sm"
          color={theme.colors.inkMuted}
          disabled={controller.busy}
          label="Denunciar um problema"
          onPress={onReport}
        />
      </Heading>
    </Page>
  );
}
