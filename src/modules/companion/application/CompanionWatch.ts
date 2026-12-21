import type { PreferencesStore } from '@root/modules/identity/application/PreferencesStore';
import type { NotificationDevicePort } from '@root/modules/notifications/application/ports';
import { closesAt, type Departure } from '../domain/departure';
import type { CompanionWatchServerPort, DepartureServerPort } from './ports';

export const COMPANION_WATCH_KEY = 'companion-watch';

type Watch = { request: string; until: number };
type Snapshot = { scope: string; watch: Watch | null };
type Dependencies = {
  device: Pick<
    NotificationDevicePort,
    'requestPermission' | 'setCompanionWatch' | 'notify'
  >;
  push: {
    token: () => Promise<string | null>;
    server: Pick<CompanionWatchServerPort, 'remove'>;
  } | null;
  departures: Pick<DepartureServerPort, 'act' | 'status'>;
  store: Pick<PreferencesStore, 'read' | 'write'>;
  account: () => { scope: string } | null | undefined;
  savedScope: () => Promise<string | null>;
  disabled: () => boolean;
  now: () => number;
};

function valid(value: unknown, time: number): value is Watch {
  if (!value || typeof value !== 'object') return false;
  const watch = value as Partial<Watch>;
  return (
    typeof watch.request === 'string' &&
    typeof watch.until === 'number' &&
    watch.until > time
  );
}

/** Um aviso opcional e sem nomes, vinculado ao pedido e não à procura de outros grupos. */
export class CompanionWatch {
  private snapshot: Snapshot | null = null;
  private revision = 0;
  private listeners = new Set<() => void>();
  constructor(private readonly deps: Dependencies) {}
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  get byPush() {
    return !!this.deps.push;
  }

  private publish(value: Snapshot | null) {
    this.snapshot = value;
    this.listeners.forEach(listener => listener());
  }

  async load() {
    const { store, account, now, push } = this.deps;
    const scope = account()?.scope;
    if (!scope) return;
    const revision = this.revision;
    const raw = await store
      .read<unknown>(scope, COMPANION_WATCH_KEY)
      .catch(() => null);
    if (this.revision !== revision || account()?.scope !== scope) return;
    if (raw && !valid(raw, now())) {
      // Uma versão antiga podia vigiar a lista pública. Ela não vira um pedido de saída.
      if (typeof raw === 'object' && 'kind' in raw)
        await push?.server.remove().catch(() => undefined);
      if (this.revision === revision) await this.forget(scope);
      return;
    }
    this.publish({ scope, watch: valid(raw, now()) ? raw : null });
  }

  async request(
    departure: Departure,
  ): Promise<'requested' | 'denied' | 'failed'> {
    const { device, store, account, push, departures, now, disabled } =
      this.deps;
    const scope = account()?.scope;
    if (
      !scope ||
      disabled() ||
      departure.phase !== 'waiting' ||
      now() >= closesAt(departure.at)
    )
      return 'failed';
    if ((await device.requestPermission().catch(() => 'denied')) !== 'granted')
      return 'denied';
    const token = push ? await push.token().catch(() => null) : null;
    if (
      (push && !token) ||
      account()?.scope !== scope ||
      now() >= closesAt(departure.at)
    )
      return 'failed';
    const watch = { request: departure.request, until: departure.at };
    const revision = ++this.revision;
    try {
      await store.write(scope, COMPANION_WATCH_KEY, watch);
      if (account()?.scope !== scope || revision !== this.revision)
        return 'failed';
      if (push)
        await departures.act({
          action: 'notify',
          request: watch.request,
          token,
        });
      else await device.setCompanionWatch(true, closesAt(watch.until));
      if (account()?.scope !== scope || revision !== this.revision)
        return 'failed';
      this.publish({ scope, watch });
      return 'requested';
    } catch {
      if (revision === this.revision) await this.forget(scope);
      return 'failed';
    }
  }

  async cancel(request: string) {
    const { push, account, departures } = this.deps;
    const scope = account()?.scope;
    if (!scope) return;
    if (push) await departures.act({ action: 'notify', request, token: null });
    if (
      this.snapshot?.scope === scope &&
      this.snapshot.watch?.request === request
    )
      await this.forget(scope);
  }

  /** O app já viu a formação, a troca ou o fim do pedido. */
  async satisfied(request: string) {
    const scope = this.deps.account()?.scope;
    if (
      scope &&
      this.snapshot?.scope === scope &&
      this.snapshot.watch?.request === request
    )
      await this.forget(scope);
  }

  async signOut() {
    this.revision++;
    this.publish(null);
    if (this.deps.push)
      await this.deps.push.server.remove().catch(() => undefined);
    else await this.deps.device.setCompanionWatch(false).catch(() => undefined);
  }

  private async forget(scope: string) {
    const revision = ++this.revision;
    await this.deps.store
      .write(scope, COMPANION_WATCH_KEY, null)
      .catch(() => undefined);
    if (this.revision !== revision) return;
    if (!this.deps.push)
      await this.deps.device.setCompanionWatch(false).catch(() => undefined);
    if (this.revision === revision) this.publish({ scope, watch: null });
  }

  /** Android. Uma resposta do servidor só vale para a mesma conta e o mesmo pedido. */
  async checkInBackground(): Promise<'notified' | 'waiting' | 'stopped'> {
    const { store, savedScope, now, disabled, departures, device } = this.deps;
    const scope = await savedScope().catch(() => null);
    if (!scope) {
      await device.setCompanionWatch(false).catch(() => undefined);
      return 'stopped';
    }
    const read = () =>
      store.read<unknown>(scope, COMPANION_WATCH_KEY).catch(() => null);
    const raw = await read();
    if (disabled() || !valid(raw, now())) {
      await this.forget(scope);
      return 'stopped';
    }
    const response = await departures.status().catch(() => null);
    if (!response) return 'waiting';
    const latest = await read();
    if (
      (await savedScope().catch(() => null)) !== scope ||
      !valid(latest, now()) ||
      latest.request !== raw.request
    )
      return 'stopped';
    const { departure } = response;
    if (
      departure?.request !== raw.request ||
      !['waiting', 'formed'].includes(departure.phase)
    ) {
      await this.forget(scope);
      return 'stopped';
    }
    if (departure.phase === 'waiting') return 'waiting';
    const title = 'Companhia agora';
    const body =
      'Seu pedido de companhia foi atualizado. Confira antes de sair.';
    await device.notify({
      id: 'companion:watch',
      channel: 'companion',
      title,
      body,
      publicTitle: title,
      publicBody: body,
      target: 'companion',
    });
    await this.forget(scope);
    return 'notified';
  }
}
