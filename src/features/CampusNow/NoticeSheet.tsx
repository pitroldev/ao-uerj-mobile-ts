import React, { useState } from 'react';
import styled from 'styled-components/native';

import {
  BottomSheet,
  Button,
  FootNote,
  List,
  ListRow,
  PropertyList,
  IconTile,
  Text,
  snackbar,
} from '@components/ui';
import { attempt } from '@root/shared/attempt';
import { useCampusActions } from '@root/modules/campus-now/presentation/useCampusNow';
import { WatchButton } from './WatchButton';
import type {
  CampusNotice,
  NoticeAnswer,
  CampusLive,
} from '@root/modules/campus-now/domain/campusNow';
import {
  campusNowErrorMessage,
  clockText,
  noticeHeading,
  GATE_TEXT,
  mapTarget,
  sinceText,
  placeText,
  stateText,
} from '@root/modules/campus-now/presentation/campusNowText';

const GateContent = styled.View`
  gap: ${({ theme }) => theme.spacing.lg}px;
`;
const GateLine = styled.View`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;
const Place = styled.View`
  flex: 1;
  gap: ${({ theme }) => theme.spacing.xs}px;
`;
const Timeline = styled.View`
  padding: ${({ theme }) => theme.spacing.md}px;
  gap: ${({ theme }) => theme.spacing.sm}px;
  border-radius: ${({ theme }) => theme.radii.lg}px;
  background-color: ${({ theme }) => theme.colors.surfaceMuted};
`;
const Decision = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;
const Notes = styled.View`
  margin-top: ${({ theme }) => theme.spacing.lg}px;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

const showError = (error: unknown) =>
  snackbar.error(campusNowErrorMessage(error));

/**
 * O aviso por dentro: onde, desde quando, até quando, quantos responderam, e
 * as ações que não cabem na linha: "Ver no Mapa" (no Maracanã, cujo mapa
 * mostra os avisos) e "Não é verdade" (três tiram o aviso do ar; quem avisou
 * perde pontos).
 */
export function NoticeSheet({
  notice,
  now,
  onClose,
  onMap,
  live,
  disabled,
}: {
  live?: CampusLive;
  disabled?: boolean;
  notice: CampusNotice | null;
  now: number;
  onClose: () => void;
  onMap: (notice: CampusNotice) => void;
}) {
  const actions = useCampusActions();
  const [flagging, setFlagging] = useState(false);
  const [answering, setAnswering] = useState(false);
  const busy = answering || flagging;
  // a folha segue desenhada com o último aviso enquanto desce
  const [shown, setShown] = useState(notice);
  if (notice && notice !== shown) setShown(notice);
  const current = notice ?? shown;
  const gate =
    current?.place.type === 'gate' ? GATE_TEXT[current.place.gate] : null;
  const doubt = current?.flagged
    ? {
        title: 'Você disse que não é verdade',
        subtitle: 'Com três, o aviso sai do ar.',
      }
    : {
        title: 'Não é verdade',
        subtitle: gate
          ? 'Denunciar um relato falso.'
          : 'Para aviso falso ou de brincadeira. Se só acabou, use "Acabou".',
      };

  const onAnswer = async (target: CampusNotice, value: NoticeAnswer) => {
    if (busy || disabled) return;
    setAnswering(true);
    await attempt(async () => {
      const { notice: updated } = await actions.answer(target.id, value);
      onClose();
      if (value === 'confirm')
        snackbar.success(
          'Fechamento confirmado',
          'Você atualizou o aviso para os colegas.',
        );
      else if (updated.state === 'active')
        snackbar.success(
          'Você avisou que o portão abriu',
          'Aguardando a confirmação dos colegas.',
        );
      else snackbar.success('Aviso encerrado', 'O fechamento saiu do mapa.');
    }, showError).finally(() => setAnswering(false));
  };
  const flag = async (target: CampusNotice) => {
    setFlagging(true);
    await attempt(async () => {
      await actions.flag(target.id);
      snackbar.success(
        'Obrigado',
        'Com três "Não é verdade", o aviso sai do ar e quem avisou perde pontos.',
      );
      onClose();
    }, showError).finally(() => setFlagging(false));
  };

  return (
    <BottomSheet
      visible={notice !== null}
      onClose={onClose}
      title={current ? noticeHeading(current) : 'Aviso'}
      swipeToClose={!busy}
      footer={
        current && mapTarget(current) ? (
          <Button
            variant="outline"
            icon="location_on"
            label="Ver no Mapa"
            disabled={busy}
            onPress={() => onMap(current)}
          />
        ) : null
      }
    >
      {current ? (
        <>
          {gate ? (
            <GateContent>
              <GateLine>
                <IconTile icon="lock" tone="warn" />
                <Place>
                  <Text weight="semibold">{gate.street}</Text>
                  <Text variant="meta" tone="muted">
                    {current.lastConfirmedAt
                      ? `Confirmado ${sinceText(current.lastConfirmedAt, now)}`
                      : current.confirmed
                        ? `Publicado ${sinceText(current.createdAt, now)}`
                        : 'Aguardando confirmação'}
                  </Text>
                </Place>
              </GateLine>
              <Timeline>
                <GateLine>
                  <Text variant="meta" tabular weight="semibold">
                    {clockText(current.createdAt)}
                  </Text>
                  <Place>
                    <Text variant="meta">Primeiro relato de fechamento</Text>
                  </Place>
                </GateLine>
                {current.lastConfirmedAt ? (
                  <GateLine>
                    <Text variant="meta" tabular weight="semibold">
                      {clockText(current.lastConfirmedAt)}
                    </Text>
                    <Place>
                      <Text variant="meta">
                        {current.confirmations === 1
                          ? 'Outro aluno confirmou'
                          : `Última de ${current.confirmations} confirmações`}
                      </Text>
                    </Place>
                  </GateLine>
                ) : null}
                {current.ends > 0 ? (
                  <Text variant="meta" tone="muted">
                    {current.ends === 1
                      ? 'Uma pessoa disse'
                      : 'Duas pessoas disseram'}{' '}
                    que já abriu. São necessárias três respostas para encerrar o
                    aviso.
                  </Text>
                ) : null}
                <Text variant="caption" tone="muted">
                  Sem nova confirmação, o aviso expira às{' '}
                  {clockText(current.expiresAt)}. Esse prazo não indica a hora
                  da reabertura.
                </Text>
              </Timeline>
              <WatchButton
                display="featured"
                notice={current}
                live={live}
                now={now}
                disabled={disabled || busy}
              />
              {current.mine ? (
                <Button
                  label="O portão reabriu"
                  variant="outline"
                  disabled={disabled || busy}
                  onPress={() => {
                    void onAnswer(current, 'end');
                  }}
                />
              ) : current.answer === 'end' ? (
                <Text variant="meta" tone="muted">
                  Você avisou que o portão já abriu.
                </Text>
              ) : (
                <>
                  <Text weight="semibold">Você está no portão?</Text>
                  <Decision>
                    <Button
                      style={{ flexGrow: 1 }}
                      size="sm"
                      variant="outline"
                      label={
                        current.answer === 'confirm'
                          ? 'Você confirmou'
                          : 'Segue fechado'
                      }
                      disabled={disabled || busy || !!current.answer}
                      onPress={() => {
                        void onAnswer(current, 'confirm');
                      }}
                    />
                    <Button
                      style={{ flexGrow: 1 }}
                      size="sm"
                      variant="outline"
                      label="Já abriu"
                      disabled={disabled || busy}
                      onPress={() => {
                        void onAnswer(current, 'end');
                      }}
                    />
                  </Decision>
                </>
              )}
            </GateContent>
          ) : (
            <>
              <PropertyList
                items={[
                  { label: 'Onde', value: placeText(current) },
                  {
                    label: 'Avisado às',
                    value: clockText(current.createdAt),
                    tabular: true,
                  },
                  {
                    label: 'Última confirmação',
                    value: current.lastConfirmedAt
                      ? clockText(current.lastConfirmedAt)
                      : current.confirmations
                        ? 'Horário indisponível'
                        : 'Ainda sem confirmação',
                  },
                  {
                    label: 'Some sozinho',
                    value: `às ${clockText(current.expiresAt)}`,
                    tabular: true,
                  },
                  { label: 'Agora', value: stateText(current, now) },
                ]}
              />
              <WatchButton
                notice={current}
                live={live}
                now={now}
                disabled={disabled}
              />
            </>
          )}
          {!current.mine ? (
            <List>
              <ListRow
                leadingIcon="flag"
                title={doubt.title}
                subtitle={doubt.subtitle}
                disabled={disabled || current.flagged || busy}
                onPress={() => {
                  void flag(current);
                }}
                accessibilityRole="button"
                accessibilityState={{
                  disabled: disabled || current.flagged || busy,
                  busy: flagging,
                }}
                // sem o nome aqui, o Android o troca por "ocupado" e não o
                // devolve quando a resposta chega
                accessibilityLabel={`${doubt.title}. ${doubt.subtitle}`}
              />
            </List>
          ) : null}
          {!gate ? (
            <Notes>
              <FootNote
                icon="schedule"
                text='Cada "Continua" empurra o fim do aviso. Três "Acabou" encerram antes.'
              />
              <FootNote icon="lock" text="Ninguém vê quem avisou." />
            </Notes>
          ) : null}
        </>
      ) : null}
    </BottomSheet>
  );
}
