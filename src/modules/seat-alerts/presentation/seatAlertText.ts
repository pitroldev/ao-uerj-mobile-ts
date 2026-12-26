import { errorMessage } from '@root/shared/errors/AppError';
import {
  isFull,
  MAX_SEAT_ALERTS,
  SeatAlertLimitError,
  type SeatAlert,
} from '../domain/seatAlerts';

const pad = (value: number) => String(value).padStart(2, '0');

/** "09/01", no fuso do aparelho. */
function dayText(ms: number): string {
  const date = new Date(ms);
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
}

/** Embaixo do interruptor ligado. `full`: a turma está lotada na página. */
export const switchNote = (
  { expiresAt }: Pick<SeatAlert, 'expiresAt'>,
  full: boolean,
): string =>
  full
    ? `Até ${dayText(expiresAt)}. O aviso pode demorar uns 30 minutos.`
    : 'Tem vaga agora: peça no Aluno Online.';

/** "Turma 2 · até 09/01". */
export const alertDetail = ({
  classNumber,
  expiresAt,
}: Pick<SeatAlert, 'classNumber' | 'expiresAt'>): string =>
  `Turma ${classNumber} · até ${dayText(expiresAt)}`;

/** A leitura mais velha que isso não garante mais que a vaga está lá. */
const FRESH_SEATS_MS = 60 * 60 * 1000;

/** A turma na última leitura; `null` quando ela não diz nada sobre agora. */
export function seatStatus(
  { seats }: Pick<SeatAlert, 'seats'>,
  now: number,
): { tone: 'good' | 'bad'; label: string } | null {
  if (!seats) return null;
  if (isFull(seats)) return { tone: 'bad', label: 'Lotada' };
  return seats.openedAt !== null && now - seats.readAt <= FRESH_SEATS_MS
    ? { tone: 'good', label: 'Tem vaga agora' }
    : null;
}

export const seatErrorText = (error: unknown): string =>
  error instanceof SeatAlertLimitError
    ? `Você já tem ${MAX_SEAT_ALERTS} avisos de vaga ligados. Desligue um para ligar outro.`
    : errorMessage(error);
