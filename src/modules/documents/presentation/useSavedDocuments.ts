import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import { documentType, MAX_SAVED_DOCUMENTS } from '../domain/documents';
import type {
  DocumentPdf,
  SavedDocument,
  StudentDocument,
} from '../domain/models';

/**
 * PDFs guardados no aparelho da conta ativa. Leitura local (vale sem
 * internet e com o portal fora); fica na memória só enquanto a tela de
 * documentos está aberta.
 */
export function useSavedDocuments() {
  const { savedDocuments } = useAppServices();
  const { account } = useIdentity();
  const client = useQueryClient();
  const scope = account?.scope ?? null;
  const key = ['saved-documents', scope ?? 'signed-out'];
  const query = useQuery({
    queryKey: key,
    queryFn: () =>
      savedDocuments && scope
        ? savedDocuments.list(scope)
        : Promise.resolve([]),
    enabled: Boolean(savedDocuments && scope),
    networkMode: 'always',
    staleTime: Infinity,
    gcTime: 0,
  });
  const documents: SavedDocument[] = query.data ?? [];

  const readAgain = () =>
    client.invalidateQueries({ queryKey: key, exact: true });

  /** Guarda o PDF, e diz qual saiu para ele caber (ou `null`). */
  const save = async (
    { id, title, validUntil }: StudentDocument,
    pdf: DocumentPdf,
  ): Promise<SavedDocument | null> => {
    if (!savedDocuments || !scope) return null;
    const others = documents.filter(item => item.id !== id);
    const savedAt = Date.now();
    await savedDocuments.save(scope, { id, title, validUntil, savedAt, pdf });
    await readAgain();
    return others[MAX_SAVED_DOCUMENTS - 1] ?? null;
  };

  const remove = async (id: string) => {
    if (!savedDocuments || !scope) return;
    await savedDocuments.remove(scope, id);
    await readAgain();
  };

  /** Depois de trocar o documento no portal, a cópia passa a ser a do novo. */
  const replace = async (
    copy: SavedDocument,
    document: StudentDocument | null,
    pdf: DocumentPdf,
  ) => {
    if (!savedDocuments || !scope) return;
    await savedDocuments.remove(scope, copy.id);
    await savedDocuments.save(scope, {
      // sem a lista nova, ainda não há número nem validade
      id: document?.id ?? `${documentType(copy.id)}:0`,
      title: copy.title,
      validUntil: document?.validUntil ?? null,
      savedAt: Date.now(),
      pdf,
    });
    await readAgain();
  };

  return {
    supported: Boolean(savedDocuments),
    documents,
    save,
    remove,
    replace,
  };
}
