import type {
  DocumentPdf,
  PageSize,
  SavedDocument,
  StudentDocument,
} from '../domain/models';

export type DocumentRequestOptions = { signal?: AbortSignal };

export interface DocumentsPort {
  list(options?: DocumentRequestOptions): Promise<StudentDocument[]>;
  issue(id: string, options?: DocumentRequestOptions): Promise<DocumentPdf>;
  remove(
    document: Pick<StudentDocument, 'id' | 'revision'>,
    options?: DocumentRequestOptions,
  ): Promise<void>;
  /**
   * Troca o documento por um emitido agora, com os dados de hoje: exclui o
   * vigente e emite outro do mesmo tipo. `DOCUMENT_NOT_REISSUED`: o antigo já
   * foi excluído, e o novo não chegou.
   */
  renew(
    document: Pick<StudentDocument, 'id' | 'revision'>,
    options?: DocumentRequestOptions,
  ): Promise<DocumentPdf>;
}

export interface DocumentSharingPort {
  share(document: DocumentPdf): Promise<void>;
}

/** O desenho das páginas de um PDF, para o leitor do app. */
export interface DocumentPagesPort {
  sizes(document: DocumentPdf): Promise<PageSize[]>;
  /**
   * Uma página (a primeira é 0), com `width` pixels de largura: o endereço que
   * o `Image` mostra.
   */
  render(document: DocumentPdf, page: number, width: number): Promise<string>;
}

/** PDFs guardados no aparelho, por conta (cifrados; o logout apaga). */
export interface SavedDocumentsPort {
  list(scope: string): Promise<SavedDocument[]>;
  /** Guarda (ou substitui, pelo id) e mantém só os mais recentes. */
  save(scope: string, document: SavedDocument): Promise<void>;
  remove(scope: string, id: string): Promise<void>;
  clear(scope: string): Promise<void>;
}
