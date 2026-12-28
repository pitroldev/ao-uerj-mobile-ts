import {
  daysUntilValidity,
  type ListedDocument,
} from '@root/modules/documents/domain/documents';

/** O que a folha dos três pontos oferece. `forget`: apagar só do aparelho. */
export type DocumentOption = 'share' | 'keep' | 'renew' | 'remove' | 'forget';

/** O que dá para fazer com um documento do portal agora, na ordem da folha. */
export function documentOptions(
  { document, saved, only }: ListedDocument,
  {
    ready,
    reachable,
    canKeep,
    now,
  }: {
    /** O PDF já está no celular. */
    ready: boolean;
    /** Com internet, e com o portal no ar. */
    reachable: boolean;
    /** O aparelho sabe guardar PDFs. */
    canKeep: boolean;
    now: number;
  },
): DocumentOption[] {
  // sem documento emitido, só dá para emitir, com um toque na linha
  if (!document.hasExistingDocument) return [];
  const obtainable = ready || (reachable && document.canIssue);
  const removable = reachable && document.canDelete;
  const expired = (daysUntilValidity(document.validUntil, now) ?? 0) < 0;
  const options: DocumentOption[] = [];
  if (obtainable) options.push('share');
  // um vencido que o portal troca ao entregar não tem o que guardar
  if (saved || (canKeep && obtainable && !expired)) options.push('keep');
  // com duas versões no portal, excluir uma não deixa emitir outra
  if (removable && document.canIssue && only) options.push('renew');
  if (removable) options.push('remove');
  return options;
}

/** Uma cópia que só existe no aparelho. */
export const COPY_OPTIONS: readonly DocumentOption[] = ['share', 'forget'];
