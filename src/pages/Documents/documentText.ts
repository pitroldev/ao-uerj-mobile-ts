import { daysUntilValidity } from '@root/modules/documents/domain/documents';
import type {
  SavedDocument,
  StudentDocument,
} from '@root/modules/documents/domain/models';
import type { DocumentOperation } from '@root/modules/documents/presentation/useDocuments';

export type DocumentStatus = { text: string; tone: 'muted' | 'warn' | 'good' };

/** Duas semanas: dá tempo de trocar antes de precisar do documento. */
const SOON_DAYS = 14;

/** A validade; `null` quando o portal não a informou. */
function validity(
  validUntil: string | null,
  now: number,
): DocumentStatus | null {
  const days = daysUntilValidity(validUntil, now);
  if (days === null) return null;
  if (days > SOON_DAYS)
    return { text: `Válido até ${validUntil}`, tone: 'muted' };
  if (days < 0) return { text: `Venceu em ${validUntil}`, tone: 'warn' };
  if (days === 0) return { text: 'Vence hoje', tone: 'warn' };
  return {
    text: days === 1 ? 'Vence amanhã' : `Vence em ${days} dias`,
    tone: 'warn',
  };
}

/** A linha de baixo de um documento do portal. */
export function documentStatus(
  document: StudentDocument,
  {
    ready,
    saved,
    issuedNow,
    reachable,
    now,
  }: {
    /** O PDF já está no celular. */
    ready: boolean;
    /** Guardado no aparelho. */
    saved: boolean;
    issuedNow: boolean;
    /** Com internet, e com o portal no ar. */
    reachable: boolean;
    now: number;
  },
): DocumentStatus {
  const { validUntil } = document;
  if (!document.canIssue && !ready)
    return { text: 'Indisponível no momento', tone: 'muted' };
  if (!document.hasExistingDocument && !issuedNow)
    return {
      text: reachable ? 'Toque para emitir' : 'Ainda não emitido',
      tone: 'muted',
    };
  const status: DocumentStatus = issuedNow
    ? { text: 'Emitido hoje', tone: 'good' }
    : (validity(validUntil, now) ?? { text: 'Já emitido', tone: 'muted' });
  if (saved) return { ...status, text: `${status.text} · no aparelho` };
  return issuedNow && validUntil
    ? { ...status, text: `${status.text} · válido até ${validUntil}` }
    : status;
}

/** A linha de baixo de uma cópia que só existe no aparelho. */
export function copyStatus(copy: SavedDocument, now: number): DocumentStatus {
  const saved = `Guardado em ${new Date(copy.savedAt).toLocaleDateString('pt-BR')}`;
  const status = validity(copy.validUntil, now);
  return status
    ? {
        text: `${saved} · ${status.text[0].toLowerCase()}${status.text.slice(1)}`,
        tone: status.tone,
      }
    : { text: saved, tone: 'muted' };
}

/** O que está acontecendo com um documento. */
export function workingText(
  kind: DocumentOperation['kind'],
  document: StudentDocument,
): string {
  switch (kind) {
    case 'renew':
      return 'Trocando pelo de hoje…';
    case 'remove':
      return 'Excluindo…';
    case 'save':
      return 'Guardando…';
    default:
      return document.hasExistingDocument ? 'Abrindo…' : 'Emitindo…';
  }
}
