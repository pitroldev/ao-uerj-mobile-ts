import type { PreferencesStore } from '@root/modules/identity/application/PreferencesStore';
import {
  forgetAt,
  type DepartureHint,
  type DepartureAction,
  type DepartureEvent,
  type DepartureStatus,
} from '../domain/departure';
import type { DepartureServerPort, RequestOptions } from './ports';

export const DEPARTURE_KEY = 'companion-departure';

type Snapshot = { scope: string; hint: DepartureHint | null };

type Dependencies = {
  server: DepartureServerPort;
  preferences: Pick<PreferencesStore, 'read' | 'write'>;
  account: () => { scope: string } | null | undefined;
  now: () => number;
};

/** Os detalhes ficam só na consulta em memória da conta, nunca no cache em disco. */
export class Departures {
  private snapshot: Snapshot | null = null;
  private listeners = new Set<() => void>();
  private revision = 0;

  constructor(private readonly deps: Dependencies) {}

  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(value: Snapshot | null) {
    this.snapshot = value;
    this.listeners.forEach(listener => listener());
  }

  async load() {
    const { account, preferences, now } = this.deps;
    const scope = account()?.scope;
    if (!scope || this.snapshot?.scope === scope) return;
    const revision = this.revision;
    const hint = await preferences
      .read<DepartureHint>(scope, DEPARTURE_KEY)
      .catch(() => null);
    if (account()?.scope !== scope || revision !== this.revision) return;
    this.publish({
      scope,
      hint:
        hint &&
        typeof hint.request === 'string' &&
        Number.isFinite(hint.at) &&
        forgetAt(hint.at, hint.phase) > now()
          ? hint
          : null,
    });
  }

  private remember(scope: string | undefined, { departure }: DepartureStatus) {
    if (!scope || this.deps.account()?.scope !== scope) return;
    const hint = departure
      ? {
          request: departure.request,
          at: departure.at,
          phase: departure.phase,
          answered: !!departure.reply,
        }
      : null;
    const previous = this.snapshot;
    if (
      previous?.scope === scope &&
      previous.hint?.request === hint?.request &&
      previous.hint?.phase === hint?.phase &&
      previous.hint?.answered === hint?.answered
    )
      return;
    this.revision++;
    this.publish({ scope, hint });
    void this.deps.preferences
      .write(scope, DEPARTURE_KEY, hint)
      .catch(() => undefined);
  }

  async status(options?: RequestOptions) {
    const revision = this.revision;
    const scope = this.deps.account()?.scope;
    const value = await this.deps.server.status(options);
    if (!options?.signal?.aborted && revision === this.revision)
      this.remember(scope, value);
    return value;
  }

  async act(action: DepartureAction) {
    const scope = this.deps.account()?.scope;
    const value = await this.deps.server.act(action);
    this.remember(scope, value);
    return value;
  }

  record(event: DepartureEvent) {
    void this.deps.server.record(event).catch(() => undefined);
  }

  /** O servidor também confere o pedido da conta, inclusive se outra conta entrar no meio. */
  async clear() {
    const hint = this.snapshot?.hint;
    this.revision++;
    this.publish(null);
    if (
      hint &&
      (hint.phase === 'waiting' || hint.phase === 'formed') &&
      forgetAt(hint.at, hint.phase) > this.deps.now()
    ) {
      await this.deps.server
        .act({ action: 'leave', request: hint.request })
        .catch(() => undefined);
    }
  }
}
