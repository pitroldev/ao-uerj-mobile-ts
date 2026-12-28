import type { PartialRID } from '@root/modules/academics/domain/models';
import type { RidStanding } from '@root/modules/academics/domain/rules/partialRid';

/** Com menos folga que isso, a vaga está por um fio: a posição fica em âmbar. */
const TIGHT_SLACK = 4;

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "Atualizado em 26/12, 14:32"; vazio quando o portal não diz. */
export function updatedText(updatedAt: string): string | undefined {
  const text = updatedAt.trim();
  if (!text) return undefined;
  const match = /(\d{2}\/\d{2})\/\d{4}(?:\D+(\d{1,2}:\d{2}))?/.exec(text);
  const when = match ? [match[1], match[2]].filter(Boolean).join(', ') : text;
  return `Atualizado em ${when}`;
}

/** "Faltam 6 lugares", "Falta 1 lugar". */
export function missingText(missing: number | null): string {
  if (missing === null) return 'Fora das vagas';
  return `${missing === 1 ? 'Falta' : 'Faltam'} ${plural(
    missing,
    'lugar',
    'lugares',
  )}`;
}

/** "46 pedidos para 40 vagas". */
export function demandText({
  requested,
  available,
}: Pick<PartialRID, 'requested' | 'available'>): string {
  return `${plural(requested, 'pedido', 'pedidos')} para ${plural(
    available,
    'vaga',
    'vagas',
  )}`;
}

type Inside = Extract<RidStanding, { kind: 'in' }>;

export const isTight = ({ slack }: Inside): boolean =>
  slack !== null && slack < TIGHT_SLACK;

/** Quanto falta até a última vaga; vazio quando a conta não fecha. */
export function slackText(standing: Inside): string {
  const { slack } = standing;
  if (slack === null) return '';
  if (slack === 0) return 'Você está no último lugar com vaga.';
  const seats = plural(slack, 'lugar', 'lugares');
  return isTight(standing)
    ? `Só ${seats} de folga.`
    : `Você está ${seats} antes do limite.`;
}
