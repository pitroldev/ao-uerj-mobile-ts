import type { UiTone } from '@components/ui/tones';
import {
  BOTTLENECK_MIN_DEPENDENTS,
  type PlanSubject,
} from '@root/modules/graduation/domain/plan';

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "Trava 7 disciplinas" (quem depende dela, direta ou indiretamente). */
export function blocksText(blocks: number): string {
  return blocks
    ? `Trava ${plural(blocks, 'disciplina', 'disciplinas')}`
    : 'Não trava outras disciplinas';
}

/** Tom do gargalo: crítico a partir de 5 disciplinas travadas. */
export function blocksTone(blocks: number): Extract<UiTone, 'bad' | 'warn'> {
  return blocks >= BOTTLENECK_MIN_DEPENDENTS + 2 ? 'bad' : 'warn';
}

/** "FEN04-10401 · 4 créditos · 60 h", ou "a escolher · 4 créditos". */
export function subjectMeta(subject: PlanSubject): string {
  const credits = plural(subject.credits, 'crédito', 'créditos');
  if (subject.placeholder) return `a escolher · ${credits}`;
  const workload = subject.workload ? ` · ${subject.workload} h` : '';
  return `${subject.id} · ${credits}${workload}`;
}

/** O prazo da Síntese diante da formatura. */
export function slackTag(slack: number): {
  tone: Extract<UiTone, 'good' | 'warn' | 'bad'>;
  icon: 'check_circle' | 'warning';
  label: string;
} {
  if (slack > 0) {
    return {
      tone: 'good',
      icon: 'check_circle',
      label: `${plural(slack, 'período', 'períodos')} de folga`,
    };
  }
  if (slack === 0)
    return { tone: 'warn', icon: 'warning', label: 'No limite do prazo' };
  return {
    tone: 'bad',
    icon: 'warning',
    label: `${plural(-slack, 'período', 'períodos')} além do prazo`,
  };
}

/** Por que não dá para se formar antes: uma disciplina espera a outra. */
export function chainText(chain: readonly string[]): string {
  return `Mais cedo não dá: ${chain.join(' → ')}, uma depois da outra.`;
}

/** Por que a disciplina está naquele período do plano. */
export function reasonText({
  subject,
  postponed,
  waitedForCredits,
  lastPrerequisite,
  bottleneck,
}: {
  subject: PlanSubject;
  postponed: boolean;
  /** Ela só entrou quando os créditos obrigatórios chegaram à trava. */
  waitedForCredits: boolean;
  /** O pré-requisito planejado mais tarde, com o período dele. */
  lastPrerequisite: { name: string; period: string } | null;
  bottleneck: boolean;
}): string {
  if (postponed) return 'Fica onde você a adiou; o resto do plano se ajustou.';
  if (waitedForCredits) {
    return `Entra quando você chega a ${subject.minimumCredits} créditos obrigatórios aprovados.`;
  }
  if (lastPrerequisite) {
    return `Entra depois de ${lastPrerequisite.name}, planejada para ${lastPrerequisite.period}.`;
  }
  if (bottleneck) return 'Vem logo porque trava outras disciplinas.';
  if (subject.placeholder) {
    return 'Eletiva: completa os créditos exigidos onde sobra espaço na carga do período.';
  }
  return 'Encaixada pelo período recomendado no currículo e pela carga escolhida.';
}

/** O efeito de adiar: o período seguinte e o novo fim do plano. */
export function postponeText(
  next: string,
  delta: number,
  end: string,
): { tone: Extract<UiTone, 'good' | 'warn'>; text: string } {
  if (delta > 0) {
    return {
      tone: 'warn',
      text: `Adiar para ${next} leva a formatura para ${end} (+${plural(delta, 'período', 'períodos')}).`,
    };
  }
  return {
    tone: 'good',
    text: `Adiar para ${next} não muda a formatura (${end}).`,
  };
}
