import type { Message } from '@root/modules/community/domain/models';
import { firstNameOf } from '@root/modules/companion/domain/companion';

/** Formatação das conversas do mural (datas, horas, agrupamento por dia). */

const WEEKDAYS = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];
const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

export function messageDate(createdAt: string): Date | null {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "21:14" (hora local). */
export function timeLabel(date: Date | null): string {
  return date ? `${pad(date.getHours())}:${pad(date.getMinutes())}` : '';
}

function startOfDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

const daysBetween = (date: Date, now: Date) =>
  Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);

/** "Hoje", "Ontem", "Sexta, 9 de outubro" (com o ano quando não é o atual). */
export function dayLabel(date: Date | null, now: Date): string {
  if (!date) return 'Data desconhecida';
  const diff = daysBetween(date, now);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  const label = `${WEEKDAYS[date.getDay()]}, ${date.getDate()} de ${
    MONTHS[date.getMonth()]
  }`;
  return date.getFullYear() === now.getFullYear()
    ? label
    : `${label} de ${date.getFullYear()}`;
}

function dayKey(date: Date | null): string {
  return date
    ? `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
    : 'sem-data';
}

export type DayGroup = {
  key: string;
  label: string;
  messages: Message[];
};

/**
 * Agrupa mensagens consecutivas do mesmo dia, sem mudar a ordem recebida:
 * cada grupo vira um separador de data seguido das suas mensagens.
 */
export function groupByDay(messages: Message[], now: Date): DayGroup[] {
  const groups: (DayGroup & { day: string })[] = [];
  for (const message of messages) {
    const date = messageDate(message.createdAt);
    const day = dayKey(date);
    const last = groups[groups.length - 1];
    if (last && last.day === day) {
      last.messages.push(message);
    } else {
      groups.push({
        key: `${day}#${groups.length}`,
        day,
        label: dayLabel(date, now),
        messages: [message],
      });
    }
  }
  return groups;
}

const normalizeName = (name: string) =>
  name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

/** As mensagens do aluno saem com o nome da conta (veja `Community.postMessage`). */
export function isOwnMessage(
  message: Pick<Message, 'authorName'>,
  accountName: string | null | undefined,
): boolean {
  if (!accountName?.trim()) return false;
  return normalizeName(message.authorName) === normalizeName(accountName);
}

/** Quando chegou a última mensagem: "14:30", "ontem", "terça" ou "10/12". */
export function whenLabel(createdAt: string, now: Date): string {
  const date = messageDate(createdAt);
  if (!date) return '';
  const diff = daysBetween(date, now);
  if (diff <= 0) return timeLabel(date);
  if (diff === 1) return 'ontem';
  if (diff < 7) return WEEKDAYS[date.getDay()].toLocaleLowerCase('pt-BR');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
}

/** "Bia: Valeu pelo aviso!", numa linha só; a do próprio aluno, "Você: …". */
export function messagePreview(
  message: Pick<Message, 'authorName' | 'text'>,
  accountName: string | null | undefined,
): string {
  const author = isOwnMessage(message, accountName)
    ? 'Você'
    : firstNameOf(message.authorName);
  const text = message.text.trim().replace(/\s+/g, ' ');
  return author ? `${author}: ${text}` : text;
}

/** "2 mensagens novas"; `null` sem nenhuma. */
export function unreadLabel(count: number): string | null {
  if (count <= 0) return null;
  if (count === 1) return '1 mensagem nova';
  return `${count > 99 ? 'mais de 99' : count} mensagens novas`;
}

/** Primeiro link http(s) do texto, para a ação acessível "Abrir link". */
export function firstLink(text: string): string | null {
  const match = /https?:\/\/[^\s]+/i.exec(text);
  return match ? match[0] : null;
}
