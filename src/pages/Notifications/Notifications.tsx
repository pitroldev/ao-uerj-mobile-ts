import React, { useState } from 'react';
import { View } from 'react-native';
import styled from 'styled-components/native';

import {
  ChipGroup,
  EmptyState,
  FilterChip,
  FootNote,
  Notice,
  Switch,
  Text,
  snackbar,
} from '@components/ui';
import { ScreenPanel } from '@templates/ScreenPanel';
import { useNow } from '@features/AttendedClassesSchedule/useNow';
import {
  REMINDER_LEADS,
  hasAnyNotification,
  usesPortalChecks,
  type EvaluationDefaults,
  type NotificationPreferences,
} from '@root/modules/notifications/domain/preferences';
import type { UpdateResult } from '@root/modules/notifications/application/NotificationSettings';
import { checkStatusText } from '@root/modules/notifications/presentation/checkStatus';
import { systemTexts } from '@root/modules/notifications/presentation/systemTexts';
import { useNotificationSettings } from '@root/modules/notifications/presentation/useNotificationSettings';
import { useAppServices } from '@root/app/providers/AppServicesProvider';

import { DefaultsSheet } from './DefaultsSheet';
import { NoticePreview } from './NoticePreview';
import {
  campusPreview,
  classPreview,
  companionPreview,
  defaultsLabel,
  documentPreview,
  evaluationPreview,
  gradePreview,
  ridPreview,
  type Preview,
} from './previews';

type Toggle = Exclude<
  keyof NotificationPreferences,
  'reminderLead' | 'promptAnswered' | 'evaluationDefaults' | 'gradeValues'
>;

const NoticeSlot = styled.View`
  margin-bottom: ${({ theme }) => theme.layout.gutter}px;
`;

const Items = styled.View`
  gap: ${({ theme }) => theme.spacing.xl}px;
  margin-top: ${({ theme }) => theme.spacing.md}px;
`;

const Head = styled.Pressable`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.lg}px;
  min-height: ${({ theme }) => theme.sizes.touch}px;
`;

const Title = styled(Text)`
  flex: 1;
`;

/** O que muda o aviso, logo abaixo dele. */
const Options = styled.View`
  gap: ${({ theme }) => theme.spacing.md}px;
  margin-top: ${({ theme }) => theme.spacing.md}px;
`;

const Checks = styled.View`
  gap: ${({ theme }) => theme.spacing.xs}px;
  margin-top: ${({ theme }) => theme.layout.sectionGap}px;
`;

const Foot = styled.View`
  margin-top: ${({ theme }) => theme.layout.sectionGap}px;
`;

/**
 * Notificações: cada chave seguida do próprio aviso, como ele chega ao
 * celular (`previews.ts`), cheio quando está ligado. Lembrete antes da aula
 * (grade salva, sem portal), das avaliações anotadas (com os padrões das
 * novas) e avisos do Aluno Online (nota, RID e documento). Os do Aluno Online
 * dependem da verificação em segundo plano: no Android, a cada
 * `CHECK_INTERVAL_HOURS` horas; no iPhone, quando o iOS deixar, e a tela diz
 * isso (`systemTexts`).
 */
export function NotificationsPage() {
  const { snapshot, settings } = useNotificationSettings();
  // a Companhia agora existe só onde o app entra como aluno (Android da loja)
  const services = useAppServices();
  const companionSupported = services.companion.supported;
  // o Agora no campus também, e só com a leitura a cada 15 minutos (Android)
  const campusSupported = services.campusNow.supported;
  const { preferences, permission, exactAlarms, check, ready } = snapshot;
  // a tela continua montada no menu: "hoje" e a pausa acompanham o relógio
  const now = useNow();
  const texts = systemTexts();
  const [editingDefaults, setEditingDefaults] = useState(false);

  if (!snapshot.supported) {
    return (
      <ScreenPanel>
        <EmptyState
          icon="notifications"
          text="Os avisos do AO UERJ ainda não estão disponíveis neste aparelho."
        />
      </ScreenPanel>
    );
  }

  const explain = (result: UpdateResult) => {
    if (result === 'denied')
      snackbar.info('Aviso não ligado', texts.deniedHint);
    if (result === 'blocked')
      snackbar.info(texts.blockedTitle, texts.blockedHint);
  };

  const save = (change: Parameters<typeof settings.update>[0]) => {
    settings
      .update(change)
      .then(explain)
      .catch(() => snackbar.error('Não foi possível salvar a escolha.'));
  };

  const openSettings = () => {
    void settings.openSettings();
  };

  const openExactAlarmSettings = () => {
    void settings.openExactAlarmSettings();
  };

  const allowNotifications = () => {
    void settings.requestPermission().then(result => {
      if (result === 'blocked') void settings.openSettings();
    });
  };

  /** A chave, o aviso e, ligado, o que muda nele. */
  const item = (
    key: Toggle,
    title: string,
    preview: Preview,
    options?: React.ReactNode,
  ) => {
    const on = preferences[key];
    return (
      <View key={key}>
        <Head
          disabled={!ready}
          accessibilityRole="switch"
          accessibilityLabel={title}
          accessibilityState={{ checked: on, disabled: !ready }}
          onPress={() => save({ [key]: !on })}
        >
          <Title variant="body" weight="medium">
            {title}
          </Title>
          <Switch value={on} />
        </Head>
        <NoticePreview {...preview} on={on} />
        {on && options ? <Options>{options}</Options> : null}
      </View>
    );
  };

  const blocked =
    permission === 'blocked' ||
    (permission === 'denied' && hasAnyNotification(preferences));

  const defaults = preferences.evaluationDefaults;
  const saveDefaults = (
    change: (current: EvaluationDefaults) => Partial<EvaluationDefaults>,
  ) => {
    if (!ready) return;
    save(current => ({
      evaluationDefaults: {
        ...current.evaluationDefaults,
        ...change(current.evaluationDefaults),
      },
    }));
  };
  // a chave das avaliações começa ligada: sem a permissão, nada chega e
  // nenhum outro aviso abriu o pedido no topo
  const evaluationsNeedPermission =
    preferences.evaluationReminders && permission === 'denied' && !blocked;

  const exactAlarmNotice =
    exactAlarms === false ? (
      <Notice
        tone="info"
        icon="schedule"
        text="Para o lembrete chegar na hora, mesmo com o celular parado, permita “Alarmes e lembretes” para o AO UERJ."
        action={{
          label: 'Permitir',
          accessibilityLabel: 'Permitir alarmes e lembretes',
          onPress: openExactAlarmSettings,
        }}
      />
    ) : null;

  return (
    <ScreenPanel>
      {blocked ? (
        <NoticeSlot>
          <Notice
            tone="warn"
            icon="notifications"
            text={
              permission === 'blocked'
                ? texts.blockedNotice
                : texts.deniedNotice
            }
            action={{
              label: permission === 'blocked' ? texts.openSettings : 'Permitir',
              accessibilityLabel:
                permission === 'blocked'
                  ? texts.openSettingsLabel
                  : 'Permitir avisos',
              onPress:
                permission === 'blocked' ? openSettings : allowNotifications,
            }}
          />
        </NoticeSlot>
      ) : null}

      <Text variant="meta" tone="muted">
        Exemplos de como cada aviso chega.
      </Text>

      <Items>
        {item(
          'classReminders',
          'Antes da aula',
          classPreview(
            settings.nextClassReminder(now),
            preferences.reminderLead,
          ),
          <>
            <ChipGroup accessibilityLabel="Quanto antes da aula">
              {REMINDER_LEADS.map(lead => (
                <FilterChip
                  key={lead}
                  label={`${lead} min`}
                  accessibilityLabel={`${lead} minutos antes`}
                  selected={lead === preferences.reminderLead}
                  onPress={() => save({ reminderLead: lead })}
                />
              ))}
            </ChipGroup>
            {exactAlarmNotice}
          </>,
        )}

        {item(
          'evaluationReminders',
          'Provas e trabalhos',
          evaluationPreview(defaults, now),
          <>
            <ChipGroup>
              <FilterChip
                menu
                label={defaultsLabel(defaults.reminders)}
                accessibilityLabel={`Lembretes das próximas avaliações: ${defaultsLabel(defaults.reminders)}. Mudar`}
                disabled={!ready}
                onPress={() => setEditingDefaults(true)}
              />
            </ChipGroup>
            {evaluationsNeedPermission ? (
              <Notice
                tone="warn"
                icon="notifications"
                text="Sem a sua permissão, os lembretes das avaliações não chegam."
                action={{
                  label: 'Permitir',
                  accessibilityLabel: 'Permitir avisos',
                  onPress: allowNotifications,
                }}
              />
            ) : null}
            {preferences.classReminders ? null : exactAlarmNotice}
          </>,
        )}

        {companionSupported
          ? item('companionReminders', 'Volta em grupo', companionPreview)
          : null}

        {campusSupported && snapshot.campusInBackground
          ? item('campusAlerts', 'No caminho da aula', campusPreview)
          : null}

        {snapshot.backgroundChecks ? (
          <>
            {item(
              'grades',
              'Nota nova',
              gradePreview(preferences),
              <ChipGroup>
                <FilterChip
                  label="Mostrar a nota"
                  selected={preferences.gradeValues}
                  onPress={() =>
                    save(current => ({ gradeValues: !current.gradeValues }))
                  }
                />
              </ChipGroup>,
            )}
            {item('rid', 'RID e inscrição', ridPreview)}
            {item('documents', 'Documento vencendo', documentPreview(now))}
          </>
        ) : null}
      </Items>

      {snapshot.backgroundChecks && usesPortalChecks(preferences) ? (
        <Checks>
          {[
            checkStatusText(check, now.getTime()),
            texts.checkSchedule,
            texts.checkNote,
          ]
            .filter(Boolean)
            .map(line => (
              <Text key={line} variant="meta" tone="muted">
                {line}
              </Text>
            ))}
        </Checks>
      ) : null}

      <Foot>
        <FootNote
          icon="lock"
          text="Os avisos são montados no próprio aparelho. Suas notas e sua senha não vão para nenhum servidor além do Aluno Online."
        />
      </Foot>

      <DefaultsSheet
        visible={editingDefaults}
        onClose={() => setEditingDefaults(false)}
        value={defaults}
        onChange={saveDefaults}
      />
    </ScreenPanel>
  );
}
