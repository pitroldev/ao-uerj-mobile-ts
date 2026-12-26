import { useManualRefresh } from './useManualRefresh';
import React, { useEffect, useState } from 'react';
import { ScrollView, useWindowDimensions } from 'react-native';
import styled, { useTheme } from 'styled-components/native';

import {
  Button,
  ErrorState,
  FootNote,
  Icon,
  Section,
  SegmentedControl,
  SkeletonList,
  Tag,
  Text,
  snackbar,
} from '@components/ui';
import { ScreenPanel } from '@templates/ScreenPanel';
import { QueryNotice } from '@root/modules/academics/presentation/QueryNotice';
import { useOnlineStatus } from '@root/modules/academics/presentation/useOnlineStatus';
import type {
  WaitCommand,
  WaitSummary,
} from '@root/modules/campus-now/domain/campusNow';
import {
  campusNowErrorMessage,
  clockText,
  minuteText,
} from '@root/modules/campus-now/presentation/campusNowText';
import { useWaitTime } from '@root/modules/campus-now/presentation/useCampusNow';

const Stack = styled.View`
  gap: ${({ theme }) => theme.spacing.md}px;
`;
const Card = styled(Stack)`
  padding: ${({ theme }) => theme.spacing.lg}px;
  border-radius: ${({ theme }) => theme.radii.xl}px;
  border-top-right-radius: 0px;
  background-color: ${({ theme }) => theme.colors.surface};
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme }) => theme.colors.rule};
`;
const Line = styled.View`
  flex-direction: row;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;
const Copy = styled.View`
  gap: ${({ theme }) => theme.spacing.xs}px;
`;
const Column = styled.Pressable`
  flex: 1;
  justify-content: flex-end;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs}px;
  padding-top: 8px;
  min-height: 140px;
`;
const Bar = styled.View`
  width: 58%;
  border-top-left-radius: 5px;
  border-top-right-radius: 5px;
`;
const Result = styled.View`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs}px;
`;

const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const pad = (value: number) => String(value).padStart(2, '0');
const MINUTE = 60_000;

function History({
  history,
  now,
}: {
  history: WaitSummary['history'];
  now: Date;
}) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const [day, setDay] = useState(String(now.getDay()));
  const [meal, setMeal] = useState<'lunch' | 'dinner'>(
    now.getHours() < 16 ? 'lunch' : 'dinner',
  );
  const [choice, setChoice] = useState<number | null>(null);
  const days = [1, 2, 3, 4, 5, 6, 0].filter(
    i =>
      i === Number(day) ||
      (i <= 5 && i > 0) ||
      history.some(s => s.weekday === i),
  );
  const slots = history
    .filter(
      s =>
        s.weekday === Number(day) &&
        (meal === 'lunch' ? s.minute < 16 * 60 : s.minute >= 16 * 60),
    )
    .sort((a, b) => a.minute - b.minute);
  const max = Math.max(1, ...slots.map(s => s.minutes));
  const best = slots.reduce<(typeof slots)[number] | undefined>(
    (b, s) => (!b || s.minutes < b.minutes ? s : b),
    undefined,
  );
  const current = now.getHours() * 60 + now.getMinutes();
  const selected =
    slots.find(s => s.minute === choice) ??
    slots.find(s => s.minute <= current && current < s.minute + 15) ??
    best;
  return (
    <Section title="Quando a fila é menor?">
      <Stack>
        <SegmentedControl
          accessibilityLabel="Refeição"
          options={[
            { label: 'Almoço', value: 'lunch' },
            { label: 'Jantar', value: 'dinner' },
          ]}
          value={meal}
          onChange={setMeal}
        />
        <SegmentedControl
          accessibilityLabel="Dia da semana"
          options={days.map(i => ({ label: DAYS[i], value: String(i) }))}
          value={day}
          onChange={setDay}
        />
        {best && selected ? (
          <Stack>
            <ScrollView
              key={meal + day}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ flexGrow: 1, alignItems: 'flex-end' }}
            >
              {slots.map((slot, index) => {
                const marked = slot === selected;
                const small = slot === best;
                const color = small
                  ? theme.status.good.ink
                  : marked
                    ? theme.colors.accent
                    : theme.colors.accentLine;
                return (
                  <Column
                    key={slot.minute}
                    accessibilityRole="button"
                    accessibilityState={{ selected: marked }}
                    accessibilityLabel={`${minuteText(slot.minute)}, ${slot.minutes} minutos, ${slot.samples} medições${small ? ', menor espera' : ''}`}
                    style={{
                      minWidth: Math.max(42, Math.ceil(fontScale * 38)),
                    }}
                    onPress={() => setChoice(slot.minute)}
                  >
                    <Text
                      variant="caption"
                      tone={small ? 'good' : marked ? 'accent' : 'ink'}
                      weight={marked ? 'semibold' : 'medium'}
                      tabular
                    >
                      {slot.minutes}
                    </Text>
                    <Bar
                      style={{
                        height: Math.max(6, (92 * slot.minutes) / max),
                        backgroundColor: color,
                      }}
                    />
                    <Text
                      variant="caption"
                      tabular
                      tone={marked ? 'accent' : 'muted'}
                    >
                      {index % 2 === 0 || marked
                        ? minuteText(slot.minute)
                        : ' '}
                    </Text>
                  </Column>
                );
              })}
            </ScrollView>
            <Line>
              <Text
                weight="semibold"
                tone="accent"
                variant="meta"
                accessibilityLiveRegion="polite"
              >
                {minuteText(selected.minute)} · {selected.minutes} min
              </Text>
              <Result>
                <Icon
                  name="trending_down"
                  color={theme.status.good.ink}
                  size={17}
                />
                <Text variant="caption" tone="good">
                  Menor às {minuteText(best.minute)}
                </Text>
              </Result>
            </Line>
            <Text variant="meta" tone="muted">
              Espera típica de quem entrou nesse horário nas últimas 4 semanas.{' '}
              {selected.samples} medições no intervalo selecionado.
            </Text>
          </Stack>
        ) : (
          <Text variant="meta" tone="muted">
            Ainda faltam medições para este período. Cada horário precisa de
            pelo menos 3 nas últimas 4 semanas.
          </Text>
        )}
      </Stack>
    </Section>
  );
}

function Elapsed({ start }: { start: number }) {
  const [time, setTime] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((time - start) / 1000));
  return (
    <Copy>
      <Text
        variant="display"
        tabular
        accessibilityLabel={`${Math.floor(seconds / 60)} minutos e ${seconds % 60} segundos`}
      >
        {pad(Math.floor(seconds / 60))}:{pad(seconds % 60)}
      </Text>
      <Text variant="meta" tone="muted">
        Você entrou às {clockText(start)}. Pode sair desta tela e voltar quando
        for atendido.
      </Text>
    </Copy>
  );
}

export function WaitView({ now }: { now: Date }) {
  const { query, change } = useWaitTime();
  const refresh = useManualRefresh(query.refetch);
  const online = useOnlineStatus();
  const { data } = query;
  const disabled = Boolean(
    !online || query.isPaused || query.error || change.isPending,
  );
  const { startedAt, finishedAt, estimate } = data ?? {};
  async function submit(command: WaitCommand) {
    try {
      await change.mutateAsync(command);
      if (command === 'finish')
        snackbar.success(
          'Tempo registrado',
          'Valeu por ajudar quem ainda vai ao bandejão.',
        );
      if (command === 'withdraw') snackbar.info('Medição removida');
    } catch (error) {
      snackbar.error(campusNowErrorMessage(error));
    }
  }
  const progress = (command: WaitCommand) =>
    change.isPending && change.variables === command;
  return (
    <ScreenPanel {...refresh}>
      <Stack>
        <Text variant="titleL" accessibilityRole="header">
          Tempo de espera
        </Text>
        <QueryNotice
          portal={false}
          isPaused={query.isPaused}
          isFetching={false}
          error={query.error}
          hasData={Boolean(data)}
          retry={query.refetch}
          dataUpdatedAt={query.dataUpdatedAt}
        />
        {!data ? (
          query.isLoading ? (
            <SkeletonList
              count={3}
              accessibilityLabel="Consultando a espera…"
            />
          ) : (
            <ErrorState
              message={campusNowErrorMessage(query.error)}
              onRetry={() => {
                void query.refetch();
              }}
            />
          )
        ) : (
          <Card>
            <Line>
              <Tag tone="accent" label="Bandejão" />
              <Text variant="meta" tone="muted">
                {startedAt ? (finishedAt ? 'Sua medição' : 'Na fila') : 'Agora'}
              </Text>
            </Line>
            {startedAt && finishedAt ? (
              <Copy>
                <Text variant="titleXL" tabular>
                  {Math.round((finishedAt - startedAt) / MINUTE)} min na fila
                </Text>
                <Text variant="meta" tone="muted">
                  De {clockText(startedAt)} a {clockText(finishedAt)}. Sua
                  medição já ajuda na estimativa.
                </Text>
                <Button
                  variant="text"
                  size="sm"
                  label="Remover minha medição"
                  loading={progress('withdraw')}
                  disabled={disabled}
                  onPress={() => {
                    void submit('withdraw');
                  }}
                />
              </Copy>
            ) : startedAt ? (
              <Stack>
                <Elapsed start={startedAt} />
                <Button
                  label="Fui atendido"
                  icon="check"
                  disabled={disabled}
                  loading={progress('finish')}
                  onPress={() => {
                    void submit('finish');
                  }}
                />
                <Button
                  label="Cancelar medição"
                  variant="text"
                  size="sm"
                  disabled={disabled}
                  loading={progress('cancel')}
                  onPress={() => {
                    void submit('cancel');
                  }}
                />
              </Stack>
            ) : null}
            <Copy>
              {estimate ? (
                <>
                  <Text variant={startedAt ? 'headline' : 'titleXL'} tabular>
                    {estimate.low === estimate.high
                      ? `${estimate.low} min`
                      : `${estimate.low} a ${estimate.high} min`}
                  </Text>
                  <Text variant="meta" tone="muted">
                    Estimativa com base em {estimate.samples} alunos atendidos
                    nos últimos 30 min.
                  </Text>
                </>
              ) : (
                <>
                  <Text variant="titleS">Sem estimativa recente</Text>
                  <Text variant="meta" tone="muted">
                    A estimativa aparece com pelo menos 3 medições nos últimos
                    30 min.
                  </Text>
                </>
              )}
            </Copy>
            {!startedAt ? (
              <Button
                label="Entrei na fila"
                icon="timer"
                disabled={disabled}
                loading={progress('start')}
                onPress={() => {
                  void submit('start');
                }}
              />
            ) : null}
            <FootNote
              text={
                startedAt && !finishedAt
                  ? 'Medições de 1 a 90 min entram na estimativa.'
                  : 'Participação opcional. Seu nome não aparece.'
              }
              icon="visibility_off"
            />
          </Card>
        )}
      </Stack>
      {data ? <History history={data.history} now={now} /> : null}
    </ScreenPanel>
  );
}
