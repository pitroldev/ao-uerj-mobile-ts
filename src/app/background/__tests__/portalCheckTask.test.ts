import { RemoteStatus } from '@root/modules/delivery/application/RemoteStatus';
import { createMemoryStore } from '@root/modules/delivery/application/__tests__/fakes';
import type { IdentityState } from '@root/modules/identity/domain/types';
import type { SeatRound } from '@root/modules/seat-alerts/application/SeatWatch';
import type { AppServices } from '../../composition/createAppServices';
import { createPortalCheckTask } from '../portalCheckTask';

const ACCOUNT = {
  scope: 'account-1',
  period: '2026.2',
  matricula: '209912345678',
  name: 'Marina',
};

const SIGNED_IN: IdentityState = {
  status: 'signedIn',
  account: ACCOUNT,
  error: null,
};

const RESTORING: IdentityState = {
  status: 'restoring',
  account: null,
  error: null,
};

/**
 * `answers`: respostas de `canRun`, na ordem (o padrão é verificar).
 * `before`: identidade antes da tarefa; `restored`: depois de `initialize`.
 */
function setup({
  answers = [] as boolean[],
  supported = true,
  before = RESTORING,
  restored = SIGNED_IN,
  /** Este aparelho avisa das vagas; `signsIn`: é a vez dele ler o portal. */
  seats = null as { signsIn: boolean } | null,
  /** O que o teste do portal do "Avisar quando voltar" achou. */
  returned = 'waiting',
} = {}) {
  const calls: string[] = [];
  const step = (name: string) =>
    jest.fn(async () => {
      calls.push(name);
    });
  // o aviso remoto de verdade, com a rede falsa: a busca aparece em `calls`
  const source = {
    fetch: jest.fn(async () => {
      calls.push('fetch');
      return {
        schemaVersion: 1,
        minSupportedVersion: '1.0.0',
        notices: [],
        disabledFeatures: [],
      };
    }),
  };
  const status = new RemoteStatus({
    source,
    store: createMemoryStore(),
    now: () => Date.now(),
  });
  let identity = before;
  const check = {
    canRun: jest.fn(async () => {
      calls.push('can-run');
      return answers.shift() ?? true;
    }),
    run: jest.fn(async () => {
      calls.push('run');
      return 'ok';
    }),
    signInFailed: jest.fn(async () => {
      calls.push('sign-in-failed');
      return 'blocked';
    }),
  };
  const portalReturn = {
    checkInBackground: jest.fn(async () => {
      calls.push('return-check');
      return returned;
    }),
  };
  const seatWatch = seats && {
    checkInBackground: jest.fn(async (round: SeatRound) => {
      calls.push('seat-check');
      if (seats.signsIn) refusals.push(await round.signIn());
      return 'done';
    }),
  };
  /** O que cada login da rodada de vagas devolveu. */
  const refusals: unknown[] = [];
  const companionWatch = {
    checkInBackground: jest.fn(async () => {
      calls.push('companion-check');
      return 'waiting';
    }),
  };
  const current = {
    initialize: jest.fn(async () => {
      calls.push('initialize');
      identity = restored;
      return null;
    }),
    flushCache: step('flush'),
    identity: { getSnapshot: () => identity },
    delivery: { status },
    notifications: {
      portalCheck: supported ? check : null,
      portalReturn: supported ? portalReturn : null,
      companionWatch: supported ? companionWatch : null,
      seatWatch,
    },
  } as unknown as AppServices;
  return {
    task: createPortalCheckTask(() => current),
    calls,
    check,
    source,
    portalReturn,
    companionWatch,
    seatWatch,
    refusals,
  };
}

it('decides with what is on the device before using the network', async () => {
  const { task, calls, check } = setup();
  await task();
  expect(calls).toEqual([
    'can-run',
    'fetch',
    'can-run',
    'initialize',
    'run',
    'flush',
  ]);
  expect(check.run).toHaveBeenCalledWith({ signal: expect.any(AbortSignal) });
});

it('does not touch the network at night, during a pause or with alerts off', async () => {
  const { task, calls, source } = setup({ answers: [false] });
  await task();
  expect(calls).toEqual(['can-run', 'flush']);
  expect(source.fetch).not.toHaveBeenCalled();
});

it('only reads the Companhia agora list in the companion mode, without signing in or the portal', async () => {
  const { task, calls, companionWatch, check } = setup();
  await task({ mode: 'companion' });
  expect(companionWatch.checkInBackground).toHaveBeenCalledTimes(1);
  expect(calls).toEqual(['companion-check']);
  expect(check.run).not.toHaveBeenCalled();
});

it('does not sign in when the remote switch turned the alerts off', async () => {
  const { task, calls, check } = setup({ answers: [true, false] });
  await task();
  expect(calls).not.toContain('initialize');
  expect(check.run).not.toHaveBeenCalled();
});

it('records a failed restore instead of signing in again for the pages', async () => {
  const { task, check } = setup({
    restored: {
      ...SIGNED_IN,
      error: 'Aguarde um pouco antes de tentar novamente.',
      errorCode: 'RATE_LIMITED',
    },
  });
  await task();
  expect(check.signInFailed).toHaveBeenCalledWith('RATE_LIMITED');
  expect(check.run).not.toHaveBeenCalled();
});

it('checks normally when the error is from an earlier restore', async () => {
  // runtime vivo: a conta já foi restaurada, e o erro é de outra abertura
  const stale: IdentityState = {
    ...SIGNED_IN,
    error: 'Verifique sua conexão e tente novamente.',
    errorCode: 'NETWORK',
  };
  const { task, check } = setup({ before: stale, restored: stale });
  await task();
  expect(check.signInFailed).not.toHaveBeenCalled();
  expect(check.run).toHaveBeenCalled();
});

it('ends quietly when the check fails', async () => {
  const { task, calls, check } = setup();
  check.run.mockRejectedValue(new Error('falhou'));
  await expect(task()).resolves.toBeUndefined();
  expect(calls).toContain('flush');
});

it('does nothing where the check is not supported', async () => {
  const { task, calls } = setup({ supported: false });
  await task();
  expect(calls).toEqual([]);
});

it('joins a check already running instead of starting another', async () => {
  const { task, check } = setup();
  let finish = () => {};
  check.run.mockImplementationOnce(
    () =>
      new Promise<string>(resolve => {
        finish = () => resolve('ok');
      }),
  );
  const first = task();
  const second = task();
  expect(second).toBe(first);
  await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
  finish();
  await Promise.all([first, second]);
  expect(check.run).toHaveBeenCalledTimes(1);

  await task();
  expect(check.run).toHaveBeenCalledTimes(2);
});

it('stops the pages when the caller aborts, as the end of an iPhone round does', async () => {
  const { task, calls, check } = setup();
  const round = new AbortController();
  let seen: AbortSignal | undefined;
  check.run.mockImplementationOnce(async (options?: unknown) => {
    seen = (options as { signal: AbortSignal }).signal;
    round.abort();
    return 'failed';
  });
  await task(null, round.signal);
  expect(seen?.aborted).toBe(true);
  // o que já foi lido fica salvo
  expect(calls).toContain('flush');

  // uma rodada que já chegou sem tempo não deixa as páginas consultarem
  const late = new AbortController();
  late.abort();
  check.run.mockImplementationOnce(async (options?: unknown) => {
    seen = (options as { signal: AbortSignal }).signal;
    return 'failed';
  });
  await task(null, late.signal);
  expect(seen?.aborted).toBe(true);
});

it('only tests the portal in the return mode, without signing in', async () => {
  const { task, calls, source, portalReturn } = setup();
  await task({ mode: 'return' });
  expect(calls).toEqual(['return-check']);
  expect(portalReturn.checkInBackground).toHaveBeenCalledTimes(1);
  expect(source.fetch).not.toHaveBeenCalled();
});

it('asks about the seats after the portal test, without signing in out of turn', async () => {
  const { task, calls, seatWatch } = setup({ seats: { signsIn: false } });
  await task({ mode: 'return' });
  // a cópia salva do aviso remoto basta para perguntar ao servidor
  expect(calls).toEqual(['return-check', 'seat-check', 'flush']);
  expect(seatWatch?.checkInBackground).toHaveBeenCalledWith({
    portalDown: true,
    signal: expect.any(AbortSignal),
    signIn: expect.any(Function),
  });
});

it('signs in to read the seats in the turn of this phone', async () => {
  const { task, calls, seatWatch, refusals } = setup({
    seats: { signsIn: true },
    returned: 'stopped',
  });
  await task({ mode: 'return' });
  expect(calls).toEqual([
    'return-check',
    'seat-check',
    'fetch',
    'initialize',
    'flush',
  ]);
  expect(seatWatch?.checkInBackground).toHaveBeenCalledWith(
    expect.objectContaining({ portalDown: false }),
  );
  expect(refusals).toEqual([null]);
});

it('tells the seat round why the sign-in failed', async () => {
  const { task, refusals } = setup({
    seats: { signsIn: true },
    restored: { ...SIGNED_IN, error: 'Recusada.', errorCode: 'LOGIN_FAILED' },
  });
  await task({ mode: 'return' });
  expect(refusals).toEqual([{ code: 'LOGIN_FAILED' }]);
});

it('still asks about the seats when the portal test fails', async () => {
  const { task, seatWatch, portalReturn } = setup({
    seats: { signsIn: false },
  });
  portalReturn.checkInBackground.mockRejectedValue(new Error('falhou'));
  await task({ mode: 'return' });
  expect(seatWatch?.checkInBackground).toHaveBeenCalledWith(
    expect.objectContaining({ portalDown: false }),
  );
});

it('runs the tasks the system wakes together one after the other', async () => {
  const { task, calls, check } = setup({ seats: { signsIn: false } });
  let finish = () => {};
  check.run.mockImplementationOnce(
    () =>
      new Promise<string>(resolve => {
        finish = () => resolve('ok');
      }),
  );
  const verification = task();
  const seats = task({ mode: 'return' });
  const sameSeats = task({ mode: 'return' });
  expect(sameSeats).toBe(seats);
  await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
  // o portal recebe uma de cada vez
  expect(calls).not.toContain('seat-check');
  finish();
  await Promise.all([verification, seats]);
  expect(calls.filter(call => call === 'seat-check')).toHaveLength(1);
});

it('runs the next task even when the one before breaks', async () => {
  const { task, calls, companionWatch } = setup();
  companionWatch.checkInBackground.mockImplementationOnce(() => {
    throw new Error('quebrou');
  });
  const broken = task({ mode: 'companion' });
  const next = task({ mode: 'return' });
  await expect(broken).rejects.toThrow('quebrou');
  await next;
  expect(calls).toEqual(['return-check']);
});
