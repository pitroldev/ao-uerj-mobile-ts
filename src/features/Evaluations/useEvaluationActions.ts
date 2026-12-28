import { snackbar } from '@components/ui';
import {
  comingReminders,
  remindsLater,
  type Evaluation,
  type ReminderKey,
} from '@root/modules/evaluations/domain/evaluations';
import { remindersPromise } from '@root/modules/evaluations/presentation/evaluationText';
import { useEvaluations } from '@root/modules/evaluations/presentation/useEvaluations';
import { systemTexts } from '@root/modules/notifications/presentation/systemTexts';
import { useNotificationSettings } from '@root/modules/notifications/presentation/useNotificationSettings';

const RETRY = 'Tente de novo.';

/**
 * Anotar e apagar uma avaliação, com o aviso que diz se os lembretes vão
 * mesmo chegar. A folha completa e o dia tocado no calendário da disciplina
 * fazem o mesmo caminho.
 */
export function useEvaluationActions(now: Date) {
  const texts = systemTexts();
  const { evaluations, save, remove } = useEvaluations();
  const { snapshot, settings } = useNotificationSettings();
  const defaults = snapshot.preferences.evaluationDefaults;

  /** Os lembretes padrão que ainda vão chegar nesta data e neste horário. */
  const defaultReminders = (
    evaluation: Pick<Evaluation, 'date' | 'time' | 'earlyTime' | 'dayTime'>,
  ): ReminderKey[] =>
    defaults.reminders.filter(key =>
      remindsLater({ ...evaluation, reminders: [] }, key, now),
    );

  /** O que esperar dos lembretes; pede a permissão se faltar. */
  const remindersDetail = async (evaluation: Evaluation): Promise<string> => {
    const coming = comingReminders(evaluation, now);
    if (!coming.length) return 'Sem lembretes.';
    if (!snapshot.supported)
      return 'Os lembretes ainda não estão disponíveis neste aparelho.';
    if (snapshot.remoteDisabled)
      return 'Os avisos do app estão desligados por enquanto.';
    if (!snapshot.preferences.evaluationReminders)
      return 'Os lembretes de avaliações estão desligados em Notificações.';
    if (
      snapshot.permission !== 'granted' &&
      (await settings.requestPermission()) !== 'granted'
    )
      return `Sem a sua permissão, os lembretes não chegam. ${texts.deniedHint}`;
    return remindersPromise(coming);
  };

  /** Grava e fecha a folha; o pedido de permissão e o aviso vêm depois. */
  const write = async (
    evaluation: Evaluation,
    title: string,
    close: () => Promise<void>,
  ): Promise<void> => {
    if (!(await save(evaluation))) {
      snackbar.error('Não foi possível salvar a avaliação.', RETRY);
      return;
    }
    await close();
    snackbar.success(title, await remindersDetail(evaluation));
  };

  const erase = async (
    evaluation: Evaluation,
    title: string,
    close: () => Promise<void>,
  ): Promise<void> => {
    if (!(await remove(evaluation.id))) {
      snackbar.error('Não foi possível excluir a avaliação.', RETRY);
      return;
    }
    await close();
    const { length } = comingReminders(evaluation, now);
    const many = length > 1;
    const detail = many
      ? 'Os lembretes também saíram.'
      : 'O lembrete também saiu.';
    snackbar.success(title, length ? detail : undefined);
  };

  return { evaluations, defaults, defaultReminders, write, erase };
}

export function createEvaluationId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
