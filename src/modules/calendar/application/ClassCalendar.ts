import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import {
  termOf,
  type AcademicTerm,
} from '@root/modules/academics/domain/rules/term';
import { toIsoDate } from '@root/modules/attendance/domain/attendance';
import type { PreferencesStore } from '@root/modules/identity/application/PreferencesStore';
import {
  buildClassCalendar,
  calendarChanges,
  type CalendarClass,
  type CalendarText,
  type ClassCalendarPlan,
} from '../domain/classCalendar';
import type {
  CalendarAccount,
  CalendarPermission,
  CalendarStatus,
  ClassCalendarDevicePort,
  GoogleCalendar,
} from './ports';

/** Chave nas preferências da conta (o logout a apaga). */
export const CLASS_CALENDAR_KEY = 'class-calendar';

/**
 * O que está no calendário do celular; sem isto, o aluno não adicionou as
 * aulas (ou já as tirou). O app não lê o calendário: compara com o que gravou.
 */
type SavedCalendar = {
  version: 1;
  classes: CalendarClass[];
  term: AcademicTerm | null;
};

export type ClassCalendarSnapshot = {
  /** O módulo existe (não numa build anterior à 2.21) e não foi desligado. */
  available: boolean;
  /** As aulas que vão, ou já estão, no calendário; `null` sem a grade lida. */
  plan: ClassCalendarPlan | null;
  /** O aluno pôs as aulas no calendário. */
  enabled: boolean;
  /**
   * O sistema recusou o acesso, e só as configurações liberam. As aulas que já
   * estão lá param de se atualizar.
   */
  blocked: boolean;
  /** Com as aulas lá: ele só as mostra depois que o aluno liga a conta do app. */
  google: GoogleCalendar;
  busy: boolean;
};

export type AddResult =
  'added' | 'failed' | Exclude<CalendarPermission, 'granted'>;

type Dependencies = {
  /** `null` onde não há o módulo do calendário: nada acontece. */
  device: ClassCalendarDevicePort | null;
  store: PreferencesStore;
  /** `undefined` enquanto a identidade é restaurada; `null` sem conta. */
  account: () => CalendarAccount | null | undefined;
  /** Grade salva da conta (a mesma do Início). */
  schedule: (account: CalendarAccount) => AttendedClassesSchedule[] | null;
  /**
   * Espera a cópia salva do aviso remoto: sem as datas do período, as aulas
   * dos meses seguintes sairiam do calendário a cada abertura do app.
   */
  status: () => Promise<CalendarStatus>;
  text: (item: AttendedClassesSchedule) => CalendarText;
  now: () => number;
};

const SIGNED_OUT = { plan: null, enabled: false, blocked: false };

function savedOf(value: unknown): SavedCalendar | null {
  const saved = value as SavedCalendar | null;
  return saved?.version === 1 && Array.isArray(saved.classes) ? saved : null;
}

/**
 * As aulas no calendário do celular. O aluno adiciona uma vez, e daí em diante
 * elas acompanham a grade e as datas do período. O logout as tira. Se o aluno
 * apagar o calendário, o app não o recria.
 */
export class ClassCalendar {
  private snapshot: ClassCalendarSnapshot = {
    ...SIGNED_OUT,
    available: false,
    google: 'none',
    busy: false,
  };
  private listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly dependencies: Dependencies) {}

  getSnapshot = (): ClassCalendarSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** A conta, a grade, as datas ou a permissão podem ter mudado. */
  refresh = (): Promise<void> =>
    // uma falha tenta de novo na próxima mudança
    this.enqueue(() => this.sync()).catch(() => undefined);

  /** "Adicionar aulas": pede a permissão e grava. */
  add = (): Promise<AddResult> =>
    this.act(async () => {
      const { device, store, account, status } = this.dependencies;
      const owner = account();
      if (!device || !owner) return 'failed';
      const permission = await device.requestPermission();
      this.publish({ blocked: permission === 'blocked' });
      if (permission !== 'granted') return permission;
      const plan = this.planFor(owner, (await status()).terms);
      const google = await device.googleCalendar();
      if (!plan || !this.isActive(owner)) return 'failed';
      await device.create();
      const { add } = calendarChanges([], plan.classes, this.today());
      if (!(await device.apply({ add, update: [], remove: [] })))
        return 'failed';
      await store.write(owner.scope, CLASS_CALENDAR_KEY, stateOf(plan));
      this.publish({ plan, google, enabled: true });
      return 'added';
    }, 'failed');

  /** "Tirar do calendário". `false`: sem a permissão, ou o aparelho falhou. */
  remove = (): Promise<boolean> =>
    this.act(async () => {
      const { device, store, account } = this.dependencies;
      const owner = account();
      if (!device || !owner) return false;
      // tirado nas configurações, o acesso volta a ser pedido; sem ele, o
      // aparelho recusa
      const permission = await device.requestPermission();
      this.publish({ blocked: permission !== 'granted' });
      await device.remove();
      await store.remove(owner.scope, CLASS_CALENDAR_KEY);
      this.publish({ enabled: false });
      return true;
    }, false);

  /** Abre onde o aluno liga a conta do app no Google Agenda. */
  openGoogleCalendar = async (): Promise<boolean> => {
    try {
      return (await this.dependencies.device?.openGoogleCalendar()) ?? false;
    } catch {
      return false;
    }
  };

  private async sync(): Promise<void> {
    const { device, store, account, status } = this.dependencies;
    if (!device) return;
    const owner = account();
    if (owner === undefined) return;
    if (!owner) {
      this.publish(SIGNED_OUT);
      await device.remove();
      return;
    }
    const { terms, disabled } = await status();
    const saved = savedOf(await store.read(owner.scope, CLASS_CALENDAR_KEY));
    if (!this.isActive(owner)) return;
    // as datas da última vez valem se o período sair do aviso remoto: as
    // aulas que faltam continuam no calendário
    const plan = this.planFor(
      owner,
      saved?.term ? [...terms, saved.term] : terms,
    );
    this.publish({ available: !disabled, plan, enabled: Boolean(saved) });
    // sem aulas lá, o app só sabe da recusa depois de pedir
    const blocked =
      (saved !== null || this.snapshot.blocked) &&
      (await device.permission()) !== 'granted';
    this.publish({ blocked });
    if (!saved) {
      // sobra de uma falha no meio, ou de uma saída da conta sem a permissão
      await device.remove();
      return;
    }
    this.publish({ google: await device.googleCalendar() });
    if (blocked || disabled || !plan) return;
    const changes = calendarChanges(saved.classes, plan.classes, this.today());
    if (!Object.values(changes).some(events => events.length)) return;
    if (await device.apply(changes)) {
      await store.write(owner.scope, CLASS_CALENDAR_KEY, stateOf(plan));
      return;
    }
    // o aluno apagou o calendário
    await store.remove(owner.scope, CLASS_CALENDAR_KEY);
    this.publish({ enabled: false });
  }

  private planFor(
    account: CalendarAccount,
    terms: readonly AcademicTerm[],
  ): ClassCalendarPlan | null {
    const { schedule, text } = this.dependencies;
    const classes = schedule(account);
    if (!classes) return null;
    const today = this.today();
    const term = termOf(terms, account.period, today);
    return buildClassCalendar(classes, { today, term, text });
  }

  private today(): string {
    return toIsoDate(new Date(this.dependencies.now()));
  }

  /** A conta não trocou enquanto o app esperava o aparelho. */
  private isActive(owner: CalendarAccount): boolean {
    return this.dependencies.account()?.scope === owner.scope;
  }

  private publish(change: Partial<ClassCalendarSnapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach(listener => listener());
  }

  /** Uma operação por vez, na ordem dos pedidos. */
  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const task = this.queue.then(operation);
    this.queue = task.catch(() => undefined);
    return task;
  }

  /** Um toque do aluno: a tela espera o fim e recebe `failed` no erro. */
  private act<T>(operation: () => Promise<T>, failed: T): Promise<T> {
    this.publish({ busy: true });
    return this.enqueue(operation)
      .catch(() => {
        // o que ficou pela metade sai (ou se acerta) na volta
        void this.refresh();
        return failed;
      })
      .finally(() => this.publish({ busy: false }));
  }
}

function stateOf({ classes, term }: ClassCalendarPlan): SavedCalendar {
  return { version: 1, classes, term };
}
