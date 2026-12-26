import {
  alertKey,
  MAX_SEAT_ALERTS,
  type SeatAlert,
} from '../domain/seatAlerts';

/** A preferência da conta (o logout apaga). */
export const SEAT_ALERTS_KEY = 'seat-alerts';

/** A cópia dos avisos no aparelho, por conta. */
export type SeatAlertsState = {
  alerts: SeatAlert[];
  /** A vaga de cada turma (`alertKey`) de que o aluno já sabe: o `openedAt`. */
  told: Record<string, number>;
  /** A última leitura do portal que este celular fez sem tela. */
  readAt: number | null;
  /** Sem ler o portal até este instante, depois de uma recusa. */
  pausedUntil: number | null;
};

const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

function seats(raw: unknown): SeatAlert['seats'] {
  if (!raw || typeof raw !== 'object') return null;
  const { available, taken, readAt, openedAt } = raw as Record<string, unknown>;
  if (!isCount(available) || !isCount(taken) || !isTime(readAt)) return null;
  return {
    available,
    taken,
    readAt,
    openedAt: isTime(openedAt) ? openedAt : null,
  };
}

function seatAlert(raw: unknown): SeatAlert | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (
    typeof value.subjectId !== 'string' ||
    typeof value.subjectName !== 'string' ||
    !isCount(value.classNumber) ||
    !isTime(value.expiresAt)
  )
    return null;
  return {
    subjectId: value.subjectId,
    subjectName: value.subjectName,
    classNumber: value.classNumber,
    expiresAt: value.expiresAt,
    seats: seats(value.seats),
  };
}

/** O estado com estes avisos: o que não é mais esperado sai de `told`. */
export function withAlerts(
  state: SeatAlertsState,
  alerts: readonly SeatAlert[],
): SeatAlertsState {
  const told = alerts.flatMap(alert => {
    const at = state.told[alertKey(alert)];
    return at === undefined ? [] : [[alertKey(alert), at] as const];
  });
  return { ...state, alerts: [...alerts], told: Object.fromEntries(told) };
}

/** A cópia salva, sem confiar no formato e sem os avisos vencidos. */
export function normalizeSeatState(raw: unknown, now: number): SeatAlertsState {
  const value =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const alerts = Array.isArray(value.alerts)
    ? value.alerts
        .map(seatAlert)
        .filter(
          (alert): alert is SeatAlert =>
            alert !== null && alert.expiresAt > now,
        )
        .slice(0, MAX_SEAT_ALERTS)
    : [];
  const told =
    value.told && typeof value.told === 'object'
      ? Object.fromEntries(
          Object.entries(value.told).filter(entry => isTime(entry[1])),
        )
      : {};
  return withAlerts(
    {
      alerts,
      told,
      readAt: isTime(value.readAt) ? value.readAt : null,
      pausedUntil: isTime(value.pausedUntil) ? value.pausedUntil : null,
    },
    alerts,
  );
}
