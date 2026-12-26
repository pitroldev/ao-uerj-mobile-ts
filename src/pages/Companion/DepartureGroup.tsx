import { CampusContext, GateNotice } from '@features/CampusNow/CampusContext';
import React, { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import styled, { useTheme } from 'styled-components/native';

import {
  Avatar,
  BottomSheet,
  Button,
  Icon,
  IconTile,
  List,
  ListRow,
  Notice,
  OptionList,
  Section,
  Tag,
  Text,
  snackbar,
} from '@components/ui';
import { DepartureFailure } from '@features/Companion/DepartureOffer';
import {
  REPORT_REASONS,
  type PhraseId,
  type ReportReason,
} from '@root/modules/companion/domain/companion';
import {
  canAnswer,
  type Departure,
  type DepartureMember,
} from '@root/modules/companion/domain/departure';
import {
  clockText,
  PHRASE_TEXT,
  REASON_TEXT,
} from '@root/modules/companion/presentation/companionText';
import { ROUTE_TEXT } from '@root/modules/companion/presentation/departureText';
import type { DepartureController } from '@root/modules/companion/presentation/useDeparture';
import { MeetingFeedback, MeetingQuestion } from './MeetingFeedback';

const Stack = styled.View`
  gap: 14px;
`;
const Head = styled.View`
  gap: 7px;
`;
const Line = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
`;
const Cell = styled.View`
  flex-grow: 1;
`;
const SignalPanel = styled.View`
  align-items: center;
  gap: 12px;
  padding: 36px 18px;
  background-color: #092f5c;
  border-radius: ${({ theme }) => theme.radii.xl}px;
  border-top-right-radius: 0px;
`;
const SignalBar = styled.View`
  background-color: ${({ theme }) => theme.colors.accentSoft};
  border-radius: ${({ theme }) => theme.radii.xl}px;
  border-top-right-radius: 0px;
`;
const Actions = styled.View`
  gap: 6px;
`;

type Props = {
  departure: Departure;
  controller: DepartureController;
  map: React.ReactNode;
};
type Sheet =
  | { kind: 'signal' | 'report' | 'leave' }
  | { kind: 'member' | 'block'; ref: DepartureMember['ref'] };

export function DepartureGroup({ departure, controller, map }: Props) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const stackReport = width - theme.layout.gutter * 2 < 320 * fontScale;
  const { send, busy, clearFailure } = controller;
  const { request, at, route, phase, members, signal, reply } = departure;
  const info = ROUTE_TEXT[route];
  const own = members.find(m => m.you);
  const time = clockText(at);
  const heading = `${info.gate} · ${time}`;
  const formed = phase === 'formed';
  const ask = canAnswer(departure);
  const member =
    sheet && 'ref' in sheet
      ? members.find(m => m.ref === sheet.ref && !m.you)
      : undefined;
  const danger = theme.status.bad.ink;
  const close = () => {
    if (!busy) {
      setSheet(null);
      setReason(null);
      clearFailure();
    }
  };
  const open = (next: Sheet) => {
    clearFailure();
    setSheet(next);
  };
  const report = () => open({ kind: 'report' });
  function say(phrase: PhraseId) {
    void send({ action: 'say', request, phrase });
  }
  async function leave() {
    if (await send({ action: 'leave', request }))
      snackbar.info('Você saiu do grupo');
  }
  async function block() {
    if (member && (await send({ action: 'block', request, ref: member.ref })))
      snackbar.info(
        'Pessoa bloqueada',
        'Vocês não vão entrar juntos em outros grupos.',
      );
  }
  async function submitReport() {
    if (reason && (await send({ action: 'report', request, reason })))
      snackbar.success(
        'Denúncia enviada',
        formed
          ? 'Você saiu do grupo. A moderação vai analisar o caso.'
          : 'A moderação vai analisar o caso.',
      );
  }
  const reportButton = (
    <Button
      icon="flag"
      variant="text"
      size="sm"
      disabled={busy}
      label="Denunciar"
      onPress={report}
    />
  );
  const reportActions = [
    <Button
      key="cancel"
      variant="outline"
      label="Cancelar"
      disabled={busy}
      onPress={close}
    />,
    <Button
      key="send"
      label={formed ? 'Enviar e sair' : 'Enviar denúncia'}
      disabled={!reason}
      loading={busy}
      onPress={() => {
        void submitReport();
      }}
    />,
  ];

  return (
    <>
      {formed && signal !== null ? (
        <>
          <Stack>
            <Head>
              <Line>
                <Tag tone="good" icon="check_circle" label="Grupo formado" />
                <Text variant="meta" tone="muted">
                  {members.length} pessoas
                </Text>
              </Line>
              <Text
                variant="titleXL"
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
              >
                {heading}
              </Text>
              <Text tone="muted">Do lado de dentro · {info.title}</Text>
            </Head>
            <CampusContext>
              <GateNotice
                gate={route === 'station' ? 'portao-metro' : 'portao-sfx'}
              >
                {map}
              </GateNotice>
            </CampusContext>
            <SignalBar>
              <ListRow
                title={signal}
                subtitle="Mostrar o sinal do grupo"
                dense
                chevron
                divider={false}
                onPress={() => open({ kind: 'signal' })}
                accessibilityLabel={`Mostrar o sinal do grupo, ${signal}`}
              />
            </SignalBar>
          </Stack>

          <Section title="Quem vai" dense action={reportButton}>
            <Stack>
              <List>
                {members.map(person => {
                  const status = person.phrase
                    ? PHRASE_TEXT[person.phrase]
                    : 'Topou ir junto';
                  return (
                    <ListRow
                      key={person.ref}
                      dense
                      leading={
                        <Avatar name={person.name} tone="accent" size={34} />
                      }
                      title={person.you ? `${person.name} (você)` : person.name}
                      subtitle={
                        <Text
                          variant="meta"
                          tone={person.phrase === 'at_spot' ? 'good' : 'muted'}
                        >
                          {status}
                        </Text>
                      }
                      trailing={
                        person.you ? undefined : (
                          <Icon name="more_vert" color={theme.colors.accent} />
                        )
                      }
                      chevron={false}
                      onPress={
                        person.you
                          ? undefined
                          : () => open({ kind: 'member', ref: person.ref })
                      }
                      accessibilityLabel={
                        person.you
                          ? undefined
                          : `Opções de ${person.name}. ${status}`
                      }
                    />
                  );
                })}
              </List>
              {!sheet ? <DepartureFailure controller={controller} /> : null}
              {ask ? (
                <MeetingQuestion
                  departure={departure}
                  controller={controller}
                />
              ) : reply ? (
                <Notice
                  tone="info"
                  icon="lock"
                  text={
                    reply === 'skip'
                      ? 'Você pulou a pergunta.'
                      : 'Resposta registrada. Só você vê sua resposta.'
                  }
                />
              ) : null}
              <Actions>
                {!ask && !reply ? (
                  <Line>
                    <Cell>
                      <Button
                        block
                        variant="outline"
                        size="sm"
                        icon="directions_walk"
                        label={PHRASE_TEXT.on_my_way}
                        selected={own?.phrase === 'on_my_way'}
                        disabled={busy}
                        onPress={() => say('on_my_way')}
                      />
                    </Cell>
                    <Cell>
                      <Button
                        block
                        size="sm"
                        icon="location_on"
                        label={PHRASE_TEXT.at_spot}
                        disabled={busy || own?.phrase === 'at_spot'}
                        onPress={() => say('at_spot')}
                      />
                    </Cell>
                  </Line>
                ) : null}
                <Line>
                  {!ask && !reply ? (
                    <Cell>
                      <Button
                        block
                        variant="text"
                        size="sm"
                        label={PHRASE_TEXT.late}
                        disabled={busy}
                        onPress={() => say('late')}
                      />
                    </Cell>
                  ) : null}
                  <Cell>
                    <Button
                      block
                      variant="text"
                      size="sm"
                      color={danger}
                      label={ask || reply ? 'Sair do grupo' : 'Não vou mais'}
                      disabled={busy}
                      onPress={() => open({ kind: 'leave' })}
                    />
                  </Cell>
                </Line>
              </Actions>
            </Stack>
          </Section>
        </>
      ) : (
        <MeetingFeedback
          departure={departure}
          controller={controller}
          onReport={report}
          reporting={sheet?.kind === 'report'}
        />
      )}

      {sheet?.kind === 'signal' && formed && signal !== null ? (
        <BottomSheet
          visible
          title="Sinal do grupo"
          onClose={close}
          footer={<Button block label="Voltar ao grupo" onPress={close} />}
        >
          <Stack>
            <SignalPanel>
              <Text
                variant="display"
                align="center"
                color="#ffffff"
                accessibilityRole="header"
              >
                {signal}
              </Text>
              <Text
                variant="callout"
                weight="medium"
                color="#c6e5ff"
                align="center"
              >
                {heading}
              </Text>
            </SignalPanel>
            <Text>
              Mostre esta frase no ponto de encontro. Todo mundo do seu grupo vê
              a mesma frase.
            </Text>
            <Notice
              tone="neutral"
              icon="info"
              text="A frase ajuda a reconhecer o grupo. Ela não confirma a identidade de ninguém."
            />
          </Stack>
        </BottomSheet>
      ) : null}

      {sheet?.kind === 'member' && member ? (
        <BottomSheet
          visible
          title="Convivência"
          meta={member.name}
          onClose={close}
        >
          <Stack>
            <Text>
              Se algo te incomodar, você pode sair, bloquear ou denunciar.
            </Text>
            <List>
              <ListRow
                leading={<IconTile icon="flag" />}
                title="Denunciar"
                subtitle="Enviar o motivo para a moderação."
                onPress={report}
              />
              <ListRow
                leading={<IconTile icon="block" />}
                title="Bloquear e sair"
                subtitle="Evitar novos grupos com esta pessoa."
                onPress={() => open({ kind: 'block', ref: member.ref })}
              />
              <ListRow
                leading={<IconTile icon="logout" />}
                title="Sair agora"
                subtitle="Deixar este grupo."
                onPress={() => open({ kind: 'leave' })}
              />
            </List>
            <Text variant="meta" tone="muted">
              Só alunos com conta confirmada entram. O app não acompanha o
              trajeto.
            </Text>
          </Stack>
        </BottomSheet>
      ) : null}

      {sheet?.kind === 'leave' || (sheet?.kind === 'block' && member) ? (
        <BottomSheet
          visible
          title={
            sheet.kind === 'block'
              ? `Bloquear ${member?.name} e sair?`
              : 'Sair do grupo?'
          }
          onClose={close}
          swipeToClose={!busy}
          footer={[
            <Button
              key="cancel"
              variant="outline"
              label="Cancelar"
              disabled={busy}
              onPress={close}
            />,
            <Button
              key="confirm"
              variant="text"
              color={danger}
              label={
                sheet.kind === 'block' ? 'Bloquear e sair' : 'Sair do grupo'
              }
              loading={busy}
              onPress={() => {
                if (sheet.kind === 'block') void block();
                else void leave();
              }}
            />,
          ]}
        >
          <Stack>
            {sheet.kind === 'block' ? (
              <Text>
                Vocês não vão entrar juntos em outros grupos. A outra pessoa não
                recebe um aviso do bloqueio.
              </Text>
            ) : null}
            <Text>
              {members.length === 2
                ? 'Como só há duas pessoas, o grupo será encerrado.'
                : 'As outras pessoas podem seguir juntas.'}
            </Text>
            <DepartureFailure controller={controller} />
          </Stack>
        </BottomSheet>
      ) : null}

      {sheet?.kind === 'report' ? (
        <BottomSheet
          visible
          title={formed ? 'Denunciar e sair' : 'Denunciar'}
          meta={stackReport ? undefined : heading}
          onClose={close}
          swipeToClose={!busy}
          footer={
            stackReport ? <Actions>{reportActions}</Actions> : reportActions
          }
        >
          <Stack>
            {stackReport ? (
              <Text variant="meta" tone="muted">
                {heading}
              </Text>
            ) : null}
            <Text>
              O grupo não vê sua denúncia. A moderação recebe o motivo e pode
              identificar quem participou. Se for urgente, procure a segurança
              do campus.
            </Text>
            <OptionList
              accessibilityLabel="Motivo"
              options={REPORT_REASONS.map(value => ({
                value,
                label: REASON_TEXT[value],
              }))}
              value={reason}
              onSelect={setReason}
            />
            <DepartureFailure controller={controller} />
          </Stack>
        </BottomSheet>
      ) : null}
    </>
  );
}
