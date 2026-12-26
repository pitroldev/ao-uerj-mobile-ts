import type { SeatAlert, SeatAlertList } from '../domain/seatAlerts';
import type { SeatAlertsStorePort } from './ports';
import {
  normalizeSeatState,
  SEAT_ALERTS_KEY,
  withAlerts,
  type SeatAlertsState,
} from './seatState';

export type SeatAlertsSnapshot = {
  /** A conta dos avisos lidos (`null`: ainda não lidos). */
  scope: string | null;
  alerts: readonly SeatAlert[];
};

type Dependencies = {
  store: SeatAlertsStorePort;
  /** A conta de agora; na rodada sem tela, antes do login, a salva. */
  currentScope: () => Promise<string | null>;
  now: () => number;
};

type Change = (state: SeatAlertsState) => SeatAlertsState;

const NOTHING: SeatAlertsSnapshot = { scope: null, alerts: [] };

/**
 * A cópia dos avisos de vaga no aparelho: o que a tela mostra sem rede e o
 * que a rodada sem tela sabe antes de qualquer pedido. Quem manda é o
 * servidor: a lista de cada resposta substitui a daqui.
 */
export class SavedSeatAlerts {
  private snapshot = NOTHING;
  private listeners = new Set<() => void>();
  /** A última lista do servidor: as disciplinas que alguém espera. */
  private latest: { scope: string; at: number; watched: string[] } | null =
    null;
  /** Os pedidos ao servidor, na ordem em que saíram. */
  private sent = 0;
  private applied = 0;

  constructor(private readonly dependencies: Dependencies) {}

  getSnapshot = (): SeatAlertsSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  async read(scope: string): Promise<SeatAlertsState> {
    const { store, now } = this.dependencies;
    const raw = await store
      .read<unknown>(scope, SEAT_ALERTS_KEY)
      .catch(() => null);
    const state = normalizeSeatState(raw, now());
    this.publish(scope, state.alerts);
    return state;
  }

  /** Muda a cópia, enquanto a conta for a mesma (o logout já a apagou). */
  async change(scope: string, change: Change): Promise<void> {
    const { store, currentScope, now } = this.dependencies;
    if ((await currentScope().catch(() => null)) !== scope) return;
    const next = await store
      .update<unknown>(scope, SEAT_ALERTS_KEY, raw =>
        change(normalizeSeatState(raw, now())),
      )
      .catch(() => null);
    if (next) this.publish(scope, (next as SeatAlertsState).alerts);
  }

  /**
   * Faz o pedido ao servidor e guarda a lista da resposta. A resposta que
   * chega depois da de um pedido mais novo não desfaz o que ele mudou.
   */
  async keep<T extends SeatAlertList>(
    scope: string,
    request: () => Promise<T>,
    change: Change = state => state,
  ): Promise<T> {
    const order = ++this.sent;
    const response = await request();
    if (order > this.applied) {
      this.applied = order;
      this.latest = {
        scope,
        at: this.dependencies.now(),
        watched: response.watched,
      };
      await this.change(scope, state =>
        change(withAlerts(state, response.alerts)),
      );
    }
    return response;
  }

  /** A última lista do servidor tem no máximo `age`. */
  isFresh(scope: string, age: number): boolean {
    return (
      this.latest?.scope === scope &&
      this.dependencies.now() - this.latest.at < age
    );
  }

  /** Alguém espera vaga nesta disciplina. */
  isWatched(scope: string, subjectId: string): boolean {
    return (
      this.latest?.scope === scope && this.latest.watched.includes(subjectId)
    );
  }

  /** A saída da conta: nada dela fica na memória. */
  forget() {
    this.latest = null;
    this.snapshot = NOTHING;
    this.listeners.forEach(listener => listener());
  }

  private publish(scope: string, alerts: SeatAlert[]) {
    if (
      this.snapshot.scope === scope &&
      JSON.stringify(this.snapshot.alerts) === JSON.stringify(alerts)
    )
      return;
    this.snapshot = { scope, alerts };
    this.listeners.forEach(listener => listener());
  }
}
