import { useLayoutEffect, useRef, useState } from 'react';
import { onlineManager, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import { AppError, isTransientError } from '@root/shared/errors/AppError';
import { documentType, heldPdf, type HeldPdf } from '../domain/documents';
import type { DocumentPdf, StudentDocument } from '../domain/models';

/** Para que o PDF foi pedido: a linha diz o que está acontecendo. */
export type LoadPurpose = 'open' | 'share' | 'save';
export type DocumentOperation = {
  kind: LoadPurpose | 'renew' | 'remove';
  id: string;
};
/**
 * O fim de uma ação. `null`: não aconteceu (outra estava em andamento) ou não
 * interessa mais (o aluno saiu da tela ou trocou de conta).
 */
export type Outcome<T> = { value: T } | { error: unknown } | null;

type ActionState = {
  owner: string;
  operation: DocumentOperation | null;
  held: readonly HeldPdf[];
};

/** PDFs live only in this screen's memory, never in the query/mutation cache. */
export function useDocuments() {
  const { documents, documentSharing } = useAppServices();
  const { account, status } = useIdentity();
  const client = useQueryClient();
  const enabled =
    Boolean(account) && (status === 'signedIn' || status === 'refreshing');
  const owner = enabled ? `${account.scope}:${account.period}` : 'signed-out';
  const key = [
    'documents',
    account?.scope ?? 'signed-out',
    account?.period ?? '',
    'catalog',
  ];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => {
      if (!enabled) throw new AppError('NOT_LOGGED_IN');
      return documents.list({ signal });
    },
    enabled,
    staleTime: 0,
    gcTime: 0,
    retry: (count, error) => count < 1 && isTransientError(error),
  });
  const [state, setState] = useState<ActionState>({
    owner,
    operation: null,
    held: [],
  });
  const lifecycle = useRef({ owner, generation: 0, alive: true });
  const pending = useRef<AbortController | null>(null);
  const sharing = useRef(false);

  if (state.owner !== owner) setState({ owner, operation: null, held: [] });

  useLayoutEffect(() => {
    lifecycle.current = {
      owner,
      generation: lifecycle.current.generation + 1,
      alive: true,
    };
    pending.current?.abort();
    pending.current = null;
    return () => {
      lifecycle.current.alive = false;
      pending.current?.abort();
      pending.current = null;
    };
  }, [owner]);

  const { operation, held } =
    state.owner === owner ? state : { operation: null, held: [] };

  /** O PDF deste documento que já veio nesta visita. */
  const holding = (document: StudentDocument) =>
    heldPdf(held, document, query.dataUpdatedAt);

  /** Lê a lista de novo, e diz como ela ficou (ou `undefined`). */
  const readAgain = () =>
    client
      .invalidateQueries({ queryKey: key, exact: true })
      .then(() => client.getQueryData<StudentDocument[]>(key));

  async function perform<T>(
    next: DocumentOperation,
    action: (signal: AbortSignal) => Promise<T>,
    commit: (value: T) => Promise<T> | T,
  ): Promise<Outcome<T>> {
    if (
      pending.current ||
      !enabled ||
      !lifecycle.current.alive ||
      lifecycle.current.owner !== owner
    )
      return null;
    if (!onlineManager.isOnline()) return { error: new AppError('NETWORK') };
    const request = new AbortController();
    const generation = lifecycle.current.generation;
    pending.current = request;
    const isCurrent = () =>
      lifecycle.current.alive &&
      lifecycle.current.owner === owner &&
      lifecycle.current.generation === generation &&
      !request.signal.aborted;
    setState(previous => ({ ...previous, owner, operation: next }));
    const outcome: Outcome<T> = await action(request.signal)
      .then(value => (isCurrent() ? commit(value) : value))
      .then(
        value => ({ value }),
        (error: unknown) => {
          // a lost response may follow a successful change on the portal
          if (isCurrent()) void readAgain();
          return { error };
        },
      );
    if (!isCurrent()) return null;
    pending.current = null;
    setState(previous => ({ ...previous, operation: null }));
    return outcome;
  }

  /** Guarda na memória da tela, no lugar do que havia desse tipo. */
  const hold = (id: string, pdf: DocumentPdf, swapped = false) => {
    const type = documentType(id);
    const item: HeldPdf = {
      type,
      id: swapped ? null : id,
      known: (query.data ?? []).map(document => document.id),
      at: Date.now(),
      pdf,
    };
    setState(previous => ({
      ...previous,
      held: [item, ...previous.held.filter(other => !supersedes(item, other))],
    }));
    return item;
  };

  /** O PDF do documento: o que já veio, ou o que o portal entregar agora. */
  const load = (
    document: StudentDocument,
    purpose: LoadPurpose = 'open',
  ): Promise<Outcome<DocumentPdf>> => {
    const ready = holding(document);
    if (ready) return Promise.resolve({ value: ready.pdf });
    if (!document.canIssue)
      return Promise.resolve({ error: new AppError('DOCUMENT_UNAVAILABLE') });
    return perform(
      { kind: purpose, id: document.id },
      signal => documents.issue(document.id, { signal }),
      pdf => {
        hold(document.id, pdf);
        // o PDF já serve; o número e a validade vêm na lista
        void readAgain();
        return pdf;
      },
    );
  };

  /** Troca por um emitido agora, e diz como ele ficou na lista. */
  const renew = (document: StudentDocument) =>
    perform<{ pdf: DocumentPdf; document: StudentDocument | null }>(
      { kind: 'renew', id: document.id },
      async signal => ({
        pdf: await documents.renew(
          { id: document.id, revision: document.revision },
          { signal },
        ),
        document: null,
      }),
      async ({ pdf }) => {
        const item = hold(document.id, pdf, true);
        const list = await readAgain();
        const renewed = list?.find(
          other => heldPdf([item], other, Infinity) !== null,
        );
        return { pdf, document: renewed ?? null };
      },
    );

  const remove = (document: StudentDocument) =>
    perform<void>(
      { kind: 'remove', id: document.id },
      signal =>
        documents.remove(
          { id: document.id, revision: document.revision },
          { signal },
        ),
      async () => {
        const type = documentType(document.id);
        setState(previous => ({
          ...previous,
          held: previous.held.filter(item => item.type !== type),
        }));
        await readAgain();
      },
    );

  /** Abre a lista de apps do celular, uma por vez. */
  const share = async (pdf: DocumentPdf): Promise<Outcome<void>> => {
    if (sharing.current) return null;
    sharing.current = true;
    const outcome: Outcome<void> = await documentSharing.share(pdf).then(
      value => ({ value }),
      (error: unknown) => ({ error }),
    );
    sharing.current = false;
    return lifecycle.current.alive ? outcome : null;
  };

  return { query, operation, holding, load, renew, remove, share };
}

/** Um PDF novo tira da memória o que ele trocou. */
function supersedes(item: HeldPdf, other: HeldPdf) {
  return item.type === other.type && (item.id === null || item.id === other.id);
}
