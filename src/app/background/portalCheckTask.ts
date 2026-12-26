import type { AppServices } from '../composition/createAppServices';

/** Nome da tarefa sem tela (o PortalCheckWorker do Android usa o mesmo). */
export const PORTAL_CHECK_TASK = 'AoUerjPortalCheck';

/**
 * Dados do PortalCheckWorker: `mode: 'return'` na tarefa de "Avisar quando
 * voltar" e do aviso de vaga; `mode: 'companion'` no aviso da volta em grupo;
 * `mode: 'campus'` no Agora no campus. As rodadas do iPhone usam os mesmos
 * (ver backgroundRounds.ts).
 */
type TaskData = { mode?: string } | null;

/** Prazo da verificação inteira; o Android encerra a tarefa logo depois. */
const DEADLINE = 3 * 60 * 1000;

/**
 * O login da rodada: num runtime novo, a restauração da conta. Devolve o
 * motivo quando ela não entrou no portal (as páginas entrariam de novo);
 * `null` com a conta pronta.
 */
async function signIn(services: AppServices) {
  const { identity } = services;
  const restoring = identity.getSnapshot().status === 'restoring';
  await services.initialize();
  const { error, errorCode } = identity.getSnapshot();
  return restoring && error ? { code: errorCode ?? null } : null;
}

/**
 * As consultas ao portal com prazo: `signal` (o fim da rodada do iPhone) as
 * para antes. O que já foi lido fica salvo.
 */
async function withDeadline(
  services: AppServices,
  signal: AbortSignal | undefined,
  read: (signal: AbortSignal) => Promise<void>,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEADLINE);
  const stop = () => controller.abort();
  signal?.addEventListener('abort', stop);
  if (signal?.aborted) stop();
  try {
    await read(controller.signal);
  } catch {
    // o próximo ciclo tenta de novo; nada a mostrar sem tela
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
    await services.flushCache().catch(() => undefined);
  }
}

/**
 * Verificação de avisos chamada pelo WorkManager (ou, no iPhone, pelo
 * BGTaskScheduler) com o app fora da tela. Antes de qualquer acesso à rede,
 * decide com o que está no aparelho (horário, pausa, avisos ligados da conta
 * salva, cópia salva do aviso remoto); só então busca o aviso remoto, que
 * pode desligar os avisos, restaura a conta (o login da rodada) e consulta as
 * páginas dos avisos ligados. `signal` para as consultas antes do prazo (o
 * fim da rodada do iPhone); o que já foi lido fica.
 */
export function createPortalCheckTask(services: () => AppServices) {
  const verify = async (data?: TaskData, signal?: AbortSignal) => {
    const current = services();
    // "Avisar quando voltar": só o teste leve do portal, sem login. Quem
    // espera vaga numa turma usa a mesma tarefa, e entra no portal só quando
    // é a vez deste celular ler
    if (data?.mode === 'return') {
      const { portalReturn, seatWatch } = current.notifications;
      const returned = await portalReturn
        ?.checkInBackground()
        .catch(() => undefined);
      if (!seatWatch) return;
      await withDeadline(current, signal, async reading => {
        await current.delivery.status.load();
        await seatWatch.checkInBackground({
          portalDown: returned === 'waiting',
          signal: reading,
          // o aviso remoto pode ter desligado o recurso desde a última leitura
          signIn: async () => {
            await current.delivery.status.refresh();
            return signIn(current);
          },
        });
      });
      return;
    }
    // Só o próprio pedido de companhia, sem acesso ao portal
    if (data?.mode === 'companion') {
      await current.delivery.status.load().catch(() => undefined);
      await current.notifications.companionWatch
        ?.checkInBackground()
        .catch(() => undefined);
      return;
    }
    // Agora no campus: a lista, só perto das aulas e sem o portal
    if (data?.mode === 'campus' || data?.mode === 'campus-follow') {
      await current.delivery.status.load().catch(() => undefined);
      await current.notifications.campusWatch
        ?.checkInBackground(data.mode === 'campus-follow')
        .catch(() => undefined);
      return;
    }
    const check = current.notifications.portalCheck;
    if (!check) return;
    await withDeadline(current, signal, async reading => {
      // à noite, na pausa ou com os avisos desligados, nem o aviso remoto é
      // buscado: vale a cópia salva
      await current.delivery.status.load();
      if (!(await check.canRun())) return;
      await current.delivery.status.refresh();
      if (!(await check.canRun())) return;
      const refused = await signIn(current);
      if (refused) {
        // sem consultar páginas: fica só o resultado
        await check.signInFailed(refused.code);
        return;
      }
      await check.run({ signal: reading });
    });
  };
  // Uma verificação de cada modo por vez: o Android pode parar a tarefa (sem
  // rede, por exemplo) com o JS ainda consultando, e uma nova chamada
  // esperaria a anterior em vez de repetir as consultas e os avisos. As de
  // modos diferentes, que o Android costuma acordar juntas, vão uma depois da
  // outra: nenhuma fica sem rodar, e o portal recebe uma de cada vez.
  const running = new Map<string, Promise<void>>();
  let last: Promise<void> = Promise.resolve();
  return (data?: TaskData, signal?: AbortSignal) => {
    // as duas do Agora no campus leem a mesma lista: valem por uma
    const mode =
      data?.mode === 'campus-follow' ? 'campus' : (data?.mode ?? 'check');
    const current = running.get(mode);
    if (current) return current;
    const next = last
      .then(() => verify(data, signal))
      .finally(() => {
        running.delete(mode);
      });
    last = next.catch(() => undefined);
    running.set(mode, next);
    return next;
  };
}

export type PortalCheckTask = ReturnType<typeof createPortalCheckTask>;
