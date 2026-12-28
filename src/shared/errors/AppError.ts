export type ErrorCode =
  | 'LOGIN_FAILED'
  | 'ACCOUNT_UNAVAILABLE'
  | 'NOT_LOGGED_IN'
  | 'SESSION_EXPIRED'
  | 'SESSION_CHANGED'
  | 'POSSIBLY_BLOCKED'
  | 'PORTAL_LAYOUT_CHANGED'
  | 'NETWORK'
  /** A rede conectada interceptou ou ainda não liberou o acesso à internet. */
  | 'CAPTIVE_PORTAL'
  | 'SERVICE_UNAVAILABLE'
  /** O Aluno Online não abre sessão nova (instável): passageiro, não é a conta. */
  | 'PORTAL_UNSTABLE'
  | 'RATE_LIMITED'
  | 'CANCELLED'
  | 'STORAGE_FAILED'
  | 'DOCUMENT_UNAVAILABLE'
  | 'DOCUMENT_CHANGED'
  | 'DOCUMENT_NOT_REMOVED'
  /** O antigo foi excluído, e o novo não chegou. */
  | 'DOCUMENT_NOT_REISSUED'
  | 'PAGE_UNAVAILABLE'
  | 'INVALID_INPUT'
  | 'STUDENT_PROOF_UNAVAILABLE'
  /** O servidor baniu a conta (a mensagem diz até quando e por quê). */
  | 'STUDENT_BANNED';

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string = code,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function isTransientError(error: unknown): boolean {
  return (
    error instanceof AppError &&
    [
      'NETWORK',
      'SERVICE_UNAVAILABLE',
      'PORTAL_UNSTABLE',
      'RATE_LIMITED',
    ].includes(error.code)
  );
}

export function errorMessage(error: unknown): string {
  if (!(error instanceof AppError))
    return 'Não foi possível concluir. Tente novamente.';
  const messages: Record<ErrorCode, string> = {
    LOGIN_FAILED: 'Matrícula ou senha inválida. Confira seus dados.',
    ACCOUNT_UNAVAILABLE:
      'Matrícula inexistente, sem acesso ao Aluno Online ou portal em manutenção. Confira a matrícula ou tente mais tarde.',
    NOT_LOGGED_IN: 'Entre na sua conta para continuar.',
    SESSION_EXPIRED: 'Sua sessão expirou. Entre novamente.',
    SESSION_CHANGED: 'Sua sessão mudou. Tente novamente.',
    POSSIBLY_BLOCKED:
      'A UERJ bloqueou esta consulta no Aluno Online por enquanto.',
    PORTAL_LAYOUT_CHANGED:
      'O Aluno Online retornou dados em um formato inesperado.',
    NETWORK: 'Verifique sua conexão e tente novamente.',
    CAPTIVE_PORTAL:
      'Este Wi-Fi ainda não liberou a internet. Entre na rede pelo navegador ou use os dados móveis.',
    SERVICE_UNAVAILABLE:
      'O serviço está indisponível. Tente novamente mais tarde.',
    PORTAL_UNSTABLE:
      'O Aluno Online está instável e não abriu a sessão. Tente de novo em alguns minutos.',
    RATE_LIMITED: 'Aguarde um pouco antes de tentar novamente.',
    CANCELLED: 'Operação cancelada.',
    STORAGE_FAILED:
      'Não foi possível salvar seu acesso com segurança. Tente novamente.',
    DOCUMENT_UNAVAILABLE:
      'Este documento não está disponível para sua conta no Aluno Online.',
    DOCUMENT_CHANGED:
      'O documento mudou no Aluno Online. Atualize a lista e tente novamente.',
    DOCUMENT_NOT_REMOVED:
      'O Aluno Online não confirmou a exclusão. Atualize a lista antes de tentar novamente.',
    DOCUMENT_NOT_REISSUED:
      'O documento antigo foi excluído, mas o novo não chegou. Toque nele para tentar de novo.',
    PAGE_UNAVAILABLE:
      'Esta página não está disponível para sua conta no Aluno Online agora.',
    INVALID_INPUT: 'Confira os dados informados.',
    STUDENT_PROOF_UNAVAILABLE:
      'Não foi possível confirmar agora que você é aluno da UERJ. Abra o app com a internet ligada e tente de novo mais tarde. Essa função só abre no app baixado da loja.',
    STUDENT_BANNED:
      'Sua conta está suspensa no AO UERJ por uma denúncia. Mural, docentes, Companhia e gerador de grades voltam quando a suspensão acabar.',
  };
  // o banimento traz o prazo e o motivo na própria mensagem
  if (error.code === 'STUDENT_BANNED' && error.message !== error.code)
    return error.message;
  return messages[error.code];
}
