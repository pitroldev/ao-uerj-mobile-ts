import { SignInError } from '@root/modules/identity/application/ports';
import { AppError, type ErrorCode } from '@root/shared/errors/AppError';
import type { CheckOutcome } from '../domain/checkState';

/** Recusas do portal: a leitura sem tela para e só volta depois da pausa. */
const REFUSALS: readonly ErrorCode[] = ['POSSIBLY_BLOCKED', 'RATE_LIMITED'];
/** Portal fora do ar ou sem rede: para agora e tenta no próximo ciclo. */
const UNAVAILABLE: readonly ErrorCode[] = [
  'SERVICE_UNAVAILABLE',
  'PORTAL_UNSTABLE',
  'ACCOUNT_UNAVAILABLE',
];
const ACCESS: readonly ErrorCode[] = ['LOGIN_FAILED', 'NOT_LOGGED_IN'];
/**
 * Sessão perdida mesmo depois do novo login do adaptador: seguir faria cada
 * página entrar de novo no portal.
 */
const SESSION: readonly ErrorCode[] = ['SESSION_EXPIRED', 'SESSION_CHANGED'];

/**
 * O que para a rodada inteira. `null`: só a página falhou (formato
 * inesperado, página fora do menu) e as outras seguem.
 */
function stopOutcome(code: ErrorCode | null): CheckOutcome | null {
  if (!code) return null;
  if (REFUSALS.includes(code)) return 'blocked';
  if (UNAVAILABLE.includes(code)) return 'unavailable';
  if (code === 'NETWORK' || code === 'CAPTIVE_PORTAL') return 'offline';
  if (ACCESS.includes(code)) return 'signed-out';
  if (code === 'CANCELLED' || SESSION.includes(code)) return 'failed';
  return null;
}

/**
 * Login que falhou (o da restauração ou o novo login de uma página): sempre
 * para a rodada, porque a página seguinte entraria de novo. HTTP 4xx ou
 * página de login desconhecida (PORTAL_LAYOUT_CHANGED no login) contam como
 * recusa, com a pausa.
 */
export function signInOutcome(code: ErrorCode | null): CheckOutcome {
  if (code === 'PORTAL_LAYOUT_CHANGED') return 'blocked';
  if (code === 'INVALID_INPUT') return 'signed-out';
  return stopOutcome(code) ?? 'failed';
}

/** O que a falha de uma página do portal faz com a rodada (ver acima). */
export function pageOutcome(error: unknown): CheckOutcome | null {
  const code = error instanceof AppError ? error.code : null;
  return error instanceof SignInError ? signInOutcome(code) : stopOutcome(code);
}
