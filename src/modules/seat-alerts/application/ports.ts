import type { PreferencesStore } from '@root/modules/identity/application/PreferencesStore';
import type {
  ClassSeats,
  SeatAlertList,
  SeatAlertTarget,
} from '../domain/seatAlerts';

/**
 * O aviso de vaga no servidor (pitrol.dev/aouerj/v2/seat-alerts). Todo pedido
 * leva a sessão de aluno. Avisos demais chegam como `SeatAlertLimitError`;
 * rede e servidor fora, como `AppError`.
 */
export interface SeatAlertsServerPort {
  list(): Promise<SeatAlertList>;
  /** Liga (ou renova) o aviso; `token`: o de push do iPhone. */
  ask(
    request: SeatAlertTarget & { subjectName: string; token: string | null },
  ): Promise<SeatAlertList>;
  cancel(target: SeatAlertTarget): Promise<SeatAlertList>;
  /** Desliga todos (a saída da conta). */
  leave(): Promise<void>;
  /** O token novo do iPhone. */
  setDevice(token: string): Promise<void>;
  /**
   * As vagas que este celular leu no Aluno Online. `seen`: com a disciplina
   * na tela, então o aluno já sabe delas.
   */
  report(reading: {
    subjectId: string;
    classes: readonly ClassSeats[];
    seen: boolean;
  }): Promise<SeatAlertList>;
  /**
   * A rodada sem tela: os avisos e, com `read`, as disciplinas que é a vez
   * deste celular ler agora (uma disciplina, um celular de cada vez).
   */
  takeTurn(read: boolean): Promise<SeatAlertList & { read: string[] }>;
}

export type SeatAlertsStorePort = Pick<PreferencesStore, 'read' | 'update'>;
