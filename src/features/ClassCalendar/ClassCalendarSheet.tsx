import React from 'react';
import { AccessibilityInfo, Linking } from 'react-native';
import styled, { useTheme } from 'styled-components/native';

import {
  BottomSheet,
  Button,
  Icon,
  Notice,
  Text,
  snackbar,
  type IconName,
} from '@components/ui';
import { toIsoDate } from '@root/modules/attendance/domain/attendance';
import { upcomingEvents } from '@root/modules/calendar/domain/classCalendar';
import { planFacts } from '@root/modules/calendar/presentation/calendarText';
import { openCalendar } from '@root/modules/calendar/presentation/openCalendar';
import { useClassCalendar } from '@root/modules/calendar/presentation/useClassCalendar';
import { systemTexts } from '@root/modules/notifications/presentation/systemTexts';

const Body = styled.View`
  gap: ${({ theme }) => theme.spacing.md}px;
  padding-top: ${({ theme }) => theme.spacing.xs}px;
`;

const Line = styled.View`
  flex-direction: row;
  gap: 10px;
`;

const LineText = styled(Text)`
  flex: 1;
`;

/** O texto dos botões encosta na margem, como a ação de uma seção. */
const Actions = styled.View`
  align-items: flex-start;
  margin: -8px 0px -12px -12px;
`;

function Fact({ icon = 'check', text }: { icon?: IconName; text: string }) {
  const theme = useTheme();
  return (
    <Line>
      <Icon
        name={icon}
        size={theme.sizes.icon.lg}
        color={theme.colors.accent}
      />
      <LineText variant="body">{text}</LineText>
    </Line>
  );
}

/**
 * `take`: as aulas ainda vão. `turnOn`: foram, e o Google Agenda as esconde até
 * o aluno ligar a conta do app nele. `added`: estão lá.
 */
export type CalendarPage = 'take' | 'turnOn' | 'added';

const TITLES: Record<CalendarPage, string> = {
  take: 'Levar para o calendário',
  turnOn: 'Ligue no Google Agenda',
  added: 'Aulas no calendário',
};

type Props = {
  visible: boolean;
  page: CalendarPage;
  now: Date;
  onPage: (page: CalendarPage) => void;
  onClose: () => void;
};

/**
 * Levar as aulas para o calendário do celular: o que vai, em três linhas, e um
 * botão. Depois, a mesma folha diz o que falta no Google Agenda, abre o
 * calendário ou tira as aulas de lá.
 */
export function ClassCalendarSheet({
  visible,
  page,
  now,
  onPage,
  onClose,
}: Props) {
  const { snapshot, classCalendar } = useClassCalendar();
  const { available, plan, blocked, google, busy } = snapshot;
  const today = toIsoDate(now);
  const facts = plan ? planFacts(plan, today) : [];
  const added = page === 'added';

  const add = async () => {
    const result = await classCalendar.add();
    if (result === 'added') {
      const hidden = classCalendar.getSnapshot().google === 'main';
      const next = hidden ? 'turnOn' : 'added';
      onPage(next);
      AccessibilityInfo.announceForAccessibility(TITLES[next]);
    } else if (result === 'denied')
      snackbar.info('Sem o acesso, as aulas não entram no calendário.');
    else if (result === 'failed')
      snackbar.error(
        'Não foi possível adicionar as aulas.',
        'Tente novamente.',
      );
  };

  const remove = async () => {
    if (await classCalendar.remove()) {
      onClose();
      snackbar.success('Aulas tiradas do calendário');
    } else
      snackbar.error(
        'Não foi possível tirar as aulas.',
        classCalendar.getSnapshot().blocked
          ? 'Libere o acesso ao calendário.'
          : 'Tente novamente.',
      );
  };

  const open = () => {
    const next = plan ? upcomingEvents(plan.classes, today)[0] : undefined;
    openCalendar(next?.start ?? now.getTime());
  };

  const turnOn = async () => {
    // na volta, a folha já é a das aulas no calendário
    if (await classCalendar.openGoogleCalendar()) onPage('added');
    else
      snackbar.error(
        'Não foi possível abrir o Google Agenda.',
        'Nele, abra o menu e toque em Configurações.',
      );
  };

  const footers: Record<CalendarPage, React.ReactNode> = {
    take: (
      <Button
        icon="calendar_month"
        label="Adicionar aulas"
        loading={busy}
        loadingLabel="Adicionando…"
        onPress={() => {
          void add();
        }}
      />
    ),
    turnOn: (
      <Button
        icon="open_in_new"
        label="Abrir o Google Agenda"
        onPress={() => {
          void turnOn();
        }}
      />
    ),
    added: (
      <Button
        icon="open_in_new"
        label="Ver no calendário"
        accessibilityHint="Abre o calendário do celular"
        onPress={open}
      />
    ),
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={TITLES[page]}
      footer={footers[page]}
    >
      {page === 'turnOn' ? (
        <Body>
          <Text variant="body" tone="muted">
            Para as aulas aparecerem lá:
          </Text>
          <Fact icon="touch_app" text="Toque em “Gerenciar contas”" />
          <Fact icon="toggle_on" text="Ligue “AO UERJ”" />
        </Body>
      ) : (
        <Body>
          {facts.map(text => (
            <Fact key={text} text={text} />
          ))}
          {available && !(added && blocked) ? (
            <Fact icon="sync" text="Acompanha mudança de sala e de horário" />
          ) : null}
          {blocked ? (
            <Notice
              tone="warn"
              text={
                added
                  ? 'Sem acesso ao calendário, o app não corrige as aulas que estão lá.'
                  : 'O app está sem acesso ao calendário do celular.'
              }
              action={{
                label: systemTexts().openSettings,
                onPress: () => {
                  void Linking.openSettings().catch(() => undefined);
                },
              }}
            />
          ) : null}
          {added ? (
            <Actions>
              {google === 'none' ? null : (
                <Button
                  variant="text"
                  icon="help"
                  label="Não achou as aulas?"
                  onPress={() => onPage('turnOn')}
                />
              )}
              <Button
                variant="text"
                icon="event_busy"
                label="Tirar do calendário"
                loading={busy}
                onPress={() => {
                  void remove();
                }}
              />
            </Actions>
          ) : (
            <Text variant="meta" tone="muted">
              O app só mexe nas aulas e não vê os seus outros compromissos.
            </Text>
          )}
        </Body>
      )}
    </BottomSheet>
  );
}
