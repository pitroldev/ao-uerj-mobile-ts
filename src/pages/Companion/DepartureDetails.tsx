import React, { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import styled, { useTheme } from 'styled-components/native';
import { Button, Icon, Notice, Tag, Text, snackbar } from '@components/ui';
import {
  DepartureFailure,
  DeparturePicker,
} from '@features/Companion/DepartureOffer';
import { attempt } from '@root/shared/attempt';
import { useAppServices } from '@root/app/providers/AppServicesProvider';
import {
  closesAt,
  type Departure,
} from '@root/modules/companion/domain/departure';
import { clockText } from '@root/modules/companion/presentation/companionText';
import { ROUTE_TEXT } from '@root/modules/companion/presentation/departureText';
import type { DepartureController } from '@root/modules/companion/presentation/useDeparture';
import { MeetingMap } from './MeetingMap';
import { departurePins, mapPlaceOf } from './meetingPoints';
import { DepartureGroup } from './DepartureGroup';

const Body = styled.View`
  gap: 16px;
`;
const Heading = styled.View`
  gap: 7px;
`;
const Row = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px;
`;
const Steps = styled.View`
  gap: 14px;
`;
const Step = styled.View`
  flex-direction: row;
  gap: 12px;
  align-items: flex-start;
`;
const Info = styled.View`
  flex: 1;
  gap: 3px;
`;
const Marker = styled.View`
  width: 24px;
  align-items: center;
`;
const MapBox = styled.View`
  position: relative;
`;
const OpenMap = styled.View`
  position: absolute;
  bottom: 8px;
  right: 8px;
  border-radius: ${({ theme }) => theme.radii.md}px;
  background-color: ${({ theme }) => theme.colors.surface};
`;

type Props = {
  departure: Departure;
  controller: DepartureController;
  slots: number[];
};

function RouteMap({
  departure,
  compact = false,
}: {
  departure: Departure;
  compact?: boolean;
}) {
  const { campusMap } = useAppServices();
  const navigation = useNavigation();
  const theme = useTheme();
  const info = ROUTE_TEXT[departure.route];
  const place = mapPlaceOf({ spot: info.spot });
  const pins = departurePins(campusMap.atlas, departure.route);
  return (
    <Steps>
      <MapBox>
        <MeetingMap
          pins={pins}
          connectPins={false}
          accessibilityLabel={`Encontro no ${info.gate}, do lado de dentro, ${info.direction}.`}
        />
        {place ? (
          <OpenMap>
            <Button
              variant="text"
              size="xs"
              icon="location_on"
              label="Ver ponto"
              onPress={() => navigation.navigate('Mapa', { place })}
            />
          </OpenMap>
        ) : null}
      </MapBox>
      {!compact ? (
        <Steps>
          <Step>
            <Marker>
              <Icon name="location_on" size={20} color={theme.colors.accent} />
            </Marker>
            <Info>
              <Text weight="semibold">
                {info.gate} · {clockText(departure.at)}
              </Text>
              <Text variant="meta" tone="muted">
                Do lado de dentro do campus
              </Text>
            </Info>
          </Step>
          <Step>
            <Marker>
              <Icon name={info.icon} size={20} color={theme.colors.accent} />
            </Marker>
            <Info>
              <Text weight="semibold">{info.title}</Text>
              <Text variant="meta" tone="muted">
                {info.detail}
              </Text>
            </Info>
          </Step>
        </Steps>
      ) : null}
    </Steps>
  );
}

export function DepartureDetails({ departure, controller, slots }: Props) {
  const { phase, at, route, request } = departure;
  const { checking, query, watch, busy, send, clearFailure } = controller;
  const navigation = useNavigation();
  const theme = useTheme();
  const [asking, setAsking] = useState(false);
  const [editing, setEditing] = useState(false);
  const until = clockText(closesAt(at));
  const time = clockText(at);
  const waiting = phase === 'waiting';
  const expired = phase === 'expired';
  const closed = expired || phase === 'ended';
  const next = slots.find(slot => slot > at) ?? slots[0];
  const home = () => navigation.navigate('Início');

  async function toggle() {
    setAsking(true);
    await attempt(
      async () => {
        const result = await watch.toggle();
        if (result === 'failed')
          snackbar.error('Não deu para mudar o aviso. Confira seu pedido.');
        if (result === 'denied')
          snackbar.info(
            'Avisos desligados',
            'Você pode acompanhar a formação do grupo aqui.',
          );
        if (result === 'requested')
          snackbar.success(
            'Aviso ativado',
            'Você também pode conferir o grupo aqui.',
          );
        if (result === 'cancelled') snackbar.info('Aviso cancelado');
      },
      () => snackbar.error('Não deu para mudar o aviso. Tente de novo.'),
    );
    setAsking(false);
    await query.refetch();
  }

  function change() {
    clearFailure();
    controller.record('adjusted');
    setEditing(true);
  }

  if (!waiting && !closed)
    return (
      <DepartureGroup
        key={phase}
        controller={controller}
        departure={departure}
        map={<RouteMap departure={departure} compact />}
      />
    );

  return (
    <Body>
      <Heading>
        <Row>
          <Tag
            tone={waiting ? 'warn' : 'neutral'}
            icon="schedule"
            label={waiting ? `Até ${until}` : `Hoje · ${time}`}
          />
          {waiting ? (
            <Text variant="meta" tone="muted">
              Hoje · {time}
            </Text>
          ) : null}
        </Row>
        <Text
          variant="titleXL"
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
        >
          {checking
            ? 'Conferindo a saída…'
            : waiting
              ? 'Esperando companhia'
              : expired
                ? 'O grupo não se formou'
                : 'O grupo foi encerrado'}
        </Text>
        <Text tone="muted">
          {checking
            ? 'O prazo passou. Confira a confirmação antes de sair.'
            : waiting
              ? `Se mais alguém topar até ${until}, o grupo se forma.`
              : expired
                ? `Até ${until}, não houve outro pedido para esse trecho às ${time}.`
                : 'Esta saída não está mais combinada. Você pode escolher outro horário.'}
        </Text>
      </Heading>
      {expired ? (
        <Notice
          tone="info"
          icon="lock"
          text="Seu nome não apareceu para ninguém. Você pode seguir seu plano."
        />
      ) : null}
      {closed ? <Text variant="headline">Seu caminho</Text> : null}
      <RouteMap departure={departure} />
      {waiting && !checking ? (
        <Notice
          tone="info"
          icon="lock"
          text="Seu nome continua oculto. Se ninguém topar, o pedido expira e você segue seu plano."
        />
      ) : null}
      {checking ? (
        <Button
          variant="outline"
          icon="refresh"
          label="Conferir agora"
          loading={query.isFetching}
          onPress={() => {
            void query.refetch();
          }}
        />
      ) : null}
      {waiting && !checking ? (
        <>
          {watch.supported ? (
            <Button
              variant="outline"
              icon="notifications"
              block
              label={
                watch.enabled
                  ? 'Cancelar o aviso'
                  : 'Me avise se o grupo se formar'
              }
              loading={asking}
              disabled={busy}
              onPress={() => {
                void toggle();
              }}
            />
          ) : null}
          <Text variant="meta" tone="muted">
            {watch.enabled
              ? 'O aviso pode atrasar. Confira aqui antes de sair.'
              : 'Você pode voltar aqui para conferir.'}
          </Text>
          <Row>
            <Button
              size="sm"
              variant="text"
              label="Trocar horário"
              disabled={busy || asking}
              onPress={change}
            />
            <Button
              size="sm"
              variant="text"
              color={theme.status.bad.ink}
              label="Desfazer pedido"
              loading={busy && !editing}
              disabled={asking}
              onPress={() => {
                void send({ action: 'cancel', request }).then(ok => {
                  if (ok) snackbar.info('Pedido desfeito');
                });
              }}
            />
          </Row>
        </>
      ) : null}
      {closed ? (
        <>
          {next ? (
            <Button
              variant="outline"
              icon="schedule"
              label={`Ver saída das ${clockText(next)}`}
              onPress={change}
            />
          ) : null}
          <Button
            variant="text"
            icon="home"
            label="Voltar ao Início"
            onPress={home}
          />
        </>
      ) : null}
      {editing && !checking ? (
        <DeparturePicker
          key={phase}
          slots={slots}
          controller={controller}
          pending={waiting ? departure : undefined}
          initial={{ route, at: next }}
          onClose={() => setEditing(false)}
          onAccepted={() => setEditing(false)}
        />
      ) : (
        <DepartureFailure controller={controller} />
      )}
    </Body>
  );
}
