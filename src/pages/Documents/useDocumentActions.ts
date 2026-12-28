import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { snackbar } from '@components/ui';
import {
  MAX_SAVED_DOCUMENTS,
  type ListedDocument,
} from '@root/modules/documents/domain/documents';
import type {
  DocumentPdf,
  SavedDocument,
} from '@root/modules/documents/domain/models';
import {
  useDocuments,
  type LoadPurpose,
} from '@root/modules/documents/presentation/useDocuments';
import { useSavedDocuments } from '@root/modules/documents/presentation/useSavedDocuments';
import { errorMessage } from '@root/shared/errors/AppError';

/** O que o aluno faz com um documento, com o aviso do que não deu certo. */
export function useDocumentActions() {
  const { query, operation, holding, load, renew, remove, share } =
    useDocuments();
  const saved = useSavedDocuments();
  const [keeping, setKeeping] = useState(false);

  /** O PDF que já está no celular. */
  const readyPdf = ({ document, saved: copy }: ListedDocument) =>
    copy?.pdf ?? holding(document)?.pdf ?? null;

  /** O PDF do celular, ou o que o portal entregar; `null` se não deu. */
  const obtain = async (item: ListedDocument, purpose: LoadPurpose) => {
    const ready = readyPdf(item);
    if (ready) return ready;
    const outcome = await load(item.document, purpose);
    if (!outcome) return null;
    if ('value' in outcome) return outcome.value;
    const verb = item.document.hasExistingDocument ? 'abrir' : 'emitir';
    snackbar.error(
      `Não foi possível ${verb} o documento.`,
      errorMessage(outcome.error),
    );
    return null;
  };

  const send = async (pdf: DocumentPdf) => {
    const outcome = await share(pdf);
    if (outcome && 'error' in outcome)
      snackbar.error(
        'Não foi possível compartilhar.',
        errorMessage(outcome.error),
      );
  };

  /** Apaga a cópia do aparelho; `false` se não deu. */
  const forget = (copy: SavedDocument) =>
    saved.remove(copy.id).then(
      () => true,
      () => {
        snackbar.error('Não foi possível apagar o PDF do aparelho.');
        return false;
      },
    );

  const keep = async (item: ListedDocument) => {
    setKeeping(true);
    const pdf = await obtain(item, 'save');
    if (pdf)
      await saved.save(item.document, pdf).then(
        left => {
          if (left)
            snackbar.info(
              `${left.title} saiu do aparelho.`,
              `Cabem ${MAX_SAVED_DOCUMENTS} documentos guardados.`,
            );
        },
        () => snackbar.error('Não foi possível guardar o documento.'),
      );
    setKeeping(false);
  };

  /** Troca por um emitido hoje, no portal e na cópia do aparelho. */
  const swap = async ({ document, saved: copy }: ListedDocument) => {
    const outcome = await renew(document);
    if (!outcome) return;
    if ('error' in outcome) {
      snackbar.error(
        'Não foi possível atualizar o documento.',
        errorMessage(outcome.error),
      );
      return;
    }
    // quem vê lê na linha que ele é de hoje
    AccessibilityInfo.announceForAccessibility('Documento atualizado');
    if (!copy) return;
    const { document: renewed, pdf } = outcome.value;
    await saved
      .replace(copy, renewed, pdf)
      .catch(() =>
        snackbar.error('Não foi possível guardar o documento novo.'),
      );
  };

  /** Exclui no portal e no aparelho; `false` se o portal não deixou. */
  const erase = async ({ document, saved: copy }: ListedDocument) => {
    const outcome = await remove(document);
    if (!outcome) return false;
    if ('error' in outcome) {
      snackbar.error(
        'Não foi possível excluir o documento.',
        errorMessage(outcome.error),
      );
      return false;
    }
    if (!copy || (await forget(copy))) snackbar.success('Documento excluído.');
    return true;
  };

  return {
    query,
    operation,
    holding,
    saved,
    keeping,
    readyPdf,
    obtain,
    send,
    keep,
    forget,
    swap,
    erase,
  };
}
