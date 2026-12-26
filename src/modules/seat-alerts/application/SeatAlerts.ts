import type { SubjectInfo } from '@root/modules/academics/domain/models';
import type { PermissionState } from '@root/modules/notifications/application/ports';
import { AppError } from '@root/shared/errors/AppError';
import {
  alertKey,
  classSeats,
  type SeatAlertTarget,
} from '../domain/seatAlerts';
import type { SeatAlertsServerPort } from './ports';
import type { SavedSeatAlerts, SeatAlertsSnapshot } from './SavedSeatAlerts';

/** A lista do servidor serve por este tempo antes de outro pedido. */
const LIST_MAX_AGE = 10 * 60 * 1000;

type Dependencies = {
  server: SeatAlertsServerPort;
  saved: SavedSeatAlerts;
  requestPermission: () => Promise<PermissionState>;
  /** iPhone: o token de push. `null` no Android, que confere sozinho. */
  token: (() => Promise<string | null>) | null;
  /** Liga ou desliga a tarefa do aparelho com o app fechado (SeatWatch). */
  setWatch: (on: boolean) => Promise<void>;
  account: () => { scope: string } | null | undefined;
  /** O aviso remoto desligou o recurso. */
  disabled: () => boolean;
  /** O app está na tela. */
  onScreen: () => boolean;
};

/**
 * O aviso de vaga com o app aberto: ligar, desligar e, para ajudar quem
 * espera, mandar as vagas da disciplina que o app acabou de ler no portal (só
 * os números, e só da disciplina que alguém espera).
 */
export class SeatAlerts {
  /** A disciplina aberta na tela. */
  private open: string | null = null;
  private refreshing: { scope: string; task: Promise<void> } | null = null;
  /** iPhone: a conta que já mandou o token nesta abertura do app. */
  private renewed: string | null = null;

  constructor(private readonly dependencies: Dependencies) {}

  getSnapshot = (): SeatAlertsSnapshot => this.dependencies.saved.getSnapshot();

  subscribe = (listener: () => void): (() => void) =>
    this.dependencies.saved.subscribe(listener);

  private scope(): string | null {
    return this.dependencies.account()?.scope ?? null;
  }

  /** A cópia do aparelho, para a tela. */
  async load(): Promise<void> {
    const scope = this.scope();
    if (scope) await this.dependencies.saved.read(scope);
  }

  /**
   * Liga (ou renova) o aviso. Sem a permissão do sistema, não liga; avisos
   * demais (`SeatAlertLimitError`), rede e servidor sobem como erro.
   */
  async ask(
    request: SeatAlertTarget & { subjectName: string },
  ): Promise<'on' | 'denied'> {
    const { server, saved, requestPermission, setWatch } = this.dependencies;
    const scope = this.scope();
    if (!scope) throw new AppError('NOT_LOGGED_IN');
    if ((await requestPermission()) !== 'granted') return 'denied';
    const token = (await this.dependencies.token?.()) ?? null;
    // o iPhone só recebe por push: sem o token, o aviso nunca chegaria
    if (this.dependencies.token && !token)
      throw new AppError('SERVICE_UNAVAILABLE');
    await saved.keep(scope, () => server.ask({ ...request, token }));
    this.renewed = scope;
    await setWatch(true).catch(() => undefined);
    return 'on';
  }

  async cancel(target: SeatAlertTarget): Promise<void> {
    const { server, saved, setWatch } = this.dependencies;
    const scope = this.scope();
    if (!scope) return;
    const { alerts } = await saved.keep(scope, () => server.cancel(target));
    if (!alerts.length) await setWatch(false).catch(() => undefined);
  }

  /**
   * A disciplina aberta na tela: a vaga que o aluno vê ali não vira aviso.
   * Devolve a função que diz que ela fechou.
   */
  viewing(subjectId: string): () => void {
    this.open = subjectId;
    return () => {
      if (this.open === subjectId) this.open = null;
    };
  }

  /**
   * O app acabou de ler a página da disciplina no portal: se alguém espera
   * vaga nela, os números vão para o servidor. Sem rede ou sem a sessão, fica
   * para a próxima leitura.
   */
  async observe(subjectId: string, subject: SubjectInfo): Promise<void> {
    const { server, saved, disabled, onScreen } = this.dependencies;
    const scope = this.scope();
    const classes = classSeats(subject);
    if (!scope || disabled() || !classes.length) return;
    try {
      await this.refresh(scope);
      if (!saved.isWatched(scope, subjectId)) return;
      const seen = this.open === subjectId && onScreen();
      await saved.keep(
        scope,
        () => server.report({ subjectId, classes, seen }),
        state => {
          if (!seen) return state;
          const told = { ...state.told };
          for (const alert of state.alerts)
            if (alert.subjectId === subjectId && alert.seats?.openedAt)
              told[alertKey(alert)] = alert.seats.openedAt;
          return { ...state, told };
        },
      );
    } catch {
      // só uma ajuda: a tela já tem a disciplina
    }
  }

  /**
   * O app voltou para a tela. Quem espera vaga vê os avisos de agora, com a
   * tarefa do aparelho ligada (a do iPhone vence em 3 dias) e, no iPhone, o
   * token novo no servidor. Quem não espera nada não faz pedido nenhum.
   */
  async opened(): Promise<void> {
    const { saved, disabled, setWatch } = this.dependencies;
    const scope = this.scope();
    if (!scope) return;
    const { alerts } = await saved.read(scope);
    if (!alerts.length) return;
    await setWatch(!disabled()).catch(() => undefined);
    if (disabled()) return;
    await this.renewDevice(scope).catch(() => undefined);
    await this.refresh(scope).catch(() => undefined);
  }

  /**
   * A saída da conta, antes de a sessão de aluno acabar. Numa rodada sem tela
   * (a senha recusada), a cópia pode nem ter sido lida: na dúvida, os avisos
   * saem do servidor, e o iPhone não segue recebendo os de quem saiu.
   */
  async signOut(): Promise<void> {
    const { server, saved, setWatch } = this.dependencies;
    const { scope, alerts } = saved.getSnapshot();
    saved.forget();
    this.renewed = null;
    if (scope && !alerts.length) return;
    await setWatch(false).catch(() => undefined);
    await server.leave().catch(() => undefined);
  }

  /** A lista do servidor, um pedido de cada vez e só com a daqui vencida. */
  private refresh(scope: string): Promise<void> {
    const { server, saved } = this.dependencies;
    if (saved.isFresh(scope, LIST_MAX_AGE)) return Promise.resolve();
    if (this.refreshing?.scope !== scope) {
      const task = saved
        .keep(scope, () => server.list())
        .then(() => undefined)
        .finally(() => {
          if (this.refreshing?.task === task) this.refreshing = null;
        });
      this.refreshing = { scope, task };
    }
    return this.refreshing.task;
  }

  private async renewDevice(scope: string): Promise<void> {
    if (this.renewed === scope) return;
    const token = await this.dependencies.token?.();
    if (!token) return;
    await this.dependencies.server.setDevice(token);
    this.renewed = scope;
  }
}
