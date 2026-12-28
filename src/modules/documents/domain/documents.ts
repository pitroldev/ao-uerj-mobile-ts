import type { DocumentPdf, SavedDocument, StudentDocument } from './models';

/** Quantos PDFs cabem no aparelho; o mais antigo sai quando passa disso. */
export const MAX_SAVED_DOCUMENTS = 5;

/** O tipo do documento, sem a versão: o id é "opção:subopção:identificação". */
export function documentType(id: string): string {
  return id.slice(0, id.lastIndexOf(':'));
}

const DAY = 24 * 60 * 60 * 1000;

/** Dias de calendário de hoje até a validade "dd/mm/aaaa" (0 = vence hoje). */
export function daysUntilValidity(
  validUntil: string | null,
  now: number,
): number | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(validUntil ?? '');
  if (!match) return null;
  const [, day, month, year] = match.map(Number);
  const end = new Date(year, month - 1, day);
  if (end.getDate() !== day || end.getMonth() !== month - 1) return null;
  const today = new Date(now);
  const start = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  return Math.round((end.getTime() - start.getTime()) / DAY);
}

/** Um PDF que o portal entregou nesta visita à tela. */
export type HeldPdf = {
  type: string;
  /** O id de quando ele foi pedido; `null` no que trocou um excluído. */
  id: string | null;
  /** O que a lista mostrava antes: a versão nova é a que não estava nela. */
  known: readonly string[];
  /** Quando chegou. */
  at: number;
  pdf: DocumentPdf;
};

/**
 * O PDF que já está na memória para um documento da lista, lida em `listedAt`.
 * Quem emite recebe o PDF antes de o portal dizer o número da versão nova, que
 * só aparece na leitura seguinte da lista.
 */
export function heldPdf(
  held: readonly HeldPdf[],
  document: StudentDocument,
  listedAt: number,
): { pdf: DocumentPdf; issuedNow: boolean } | null {
  const type = documentType(document.id);
  for (const item of held) {
    if (item.type !== type) continue;
    // a lista ainda é a de antes de emitir
    if (!document.hasExistingDocument) {
      if (item.at >= listedAt) return { pdf: item.pdf, issuedNow: true };
      continue;
    }
    if (item.id === document.id) return { pdf: item.pdf, issuedNow: false };
    if (!item.known.includes(document.id))
      return { pdf: item.pdf, issuedNow: true };
  }
  return null;
}

/** Um documento do portal, com a cópia do aparelho, se for a mesma versão. */
export type ListedDocument = {
  document: StudentDocument;
  saved: SavedDocument | null;
  /** É a única versão deste tipo: excluindo, dá para emitir outra. */
  only: boolean;
};

/**
 * A lista do portal casada com as cópias do aparelho. As que sobram são de
 * versões que não estão mais lá (ou de quando a lista não abriu).
 */
export function pairSaved(
  catalog: readonly StudentDocument[] | undefined,
  saved: readonly SavedDocument[],
): { listed: ListedDocument[]; copies: SavedDocument[] } {
  const documents = catalog ?? [];
  // sem documento emitido, o id é o do tipo: não é a versão de cópia nenhuma
  const copyOf = (document: StudentDocument) =>
    document.hasExistingDocument
      ? saved.find(copy => copy.id === document.id)
      : undefined;
  const listed = documents.map(document => ({
    document,
    saved: copyOf(document) ?? null,
    only:
      documents.filter(
        other => documentType(other.id) === documentType(document.id),
      ).length === 1,
  }));
  return {
    listed,
    copies: saved.filter(copy => !listed.some(item => item.saved === copy)),
  };
}
