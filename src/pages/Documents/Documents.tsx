import React, { useState } from 'react';
import { useIsFocused } from '@react-navigation/native';

import { EmptyState, List, Section, SkeletonList } from '@components/ui';
import { useNow } from '@features/AttendedClassesSchedule/useNow';
import { useSheetRequest } from '@hooks/useSheetRequest';
import { useIdentity } from '@root/app/providers/AppServicesProvider';
import { QueryNotice } from '@root/modules/academics/presentation/QueryNotice';
import { useOnlineStatus } from '@root/modules/academics/presentation/useOnlineStatus';
import { usePortalStatus } from '@root/modules/connectivity/presentation/PortalStatusContext';
import { useDelayedMoment } from '@root/modules/delivery/presentation/positiveMoments';
import {
  documentType,
  pairSaved,
  type ListedDocument,
} from '@root/modules/documents/domain/documents';
import type {
  DocumentPdf,
  SavedDocument,
} from '@root/modules/documents/domain/models';
import { errorMessage } from '@root/shared/errors/AppError';
import { ScreenPanel } from '@templates/ScreenPanel';

import { DocumentRow } from './DocumentRow';
import { COPY_OPTIONS, documentOptions } from './documentOptions';
import { copyStatus, documentStatus, workingText } from './documentText';
import { OptionsSheet, type DocumentCommand } from './OptionsSheet';
import { DocumentReader } from './reader/DocumentReader';
import { RemovalSheet } from './RemovalSheet';
import { useDocumentActions } from './useDocumentActions';

/** O PDF emitido é um momento bom: conta depois que o leitor sai da frente. */
const MOMENT_DELAY = 600;

/** De quem são os três pontos: um documento do portal, ou só uma cópia. */
type Choice = { item: ListedDocument } | { copy: SavedDocument };
type Reading = {
  title: string;
  pdf: DocumentPdf;
  /** Veio do portal agora. */
  fresh: boolean;
};

export function DocumentsPage() {
  const focused = useIsFocused();
  const { account } = useIdentity();
  // Drawer routes stay mounted when another screen opens. Unmount the private
  // document state on blur so pending PDFs cannot open a native modal there.
  // Another account starts over: nothing of the previous one stays open.
  return focused ? (
    <DocumentsScreen key={`${account?.scope}:${account?.period}`} />
  ) : null;
}

function DocumentsScreen() {
  const actions = useDocumentActions();
  const { query, operation, saved, readyPdf } = actions;
  const online = useOnlineStatus();
  const portal = usePortalStatus();
  const now = useNow().getTime();
  const goodMoment = useDelayedMoment(MOMENT_DELAY);
  const options = useSheetRequest<Choice>();
  const removal = useSheetRequest<ListedDocument>();
  const [reading, setReading] = useState<Reading | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // emitir e excluir dependem do portal: sem internet ou com ele fora, não
  const reachable = online && !portal.down;
  const busy = operation !== null;
  const { listed, copies } = pairSaved(query.data, saved.documents);

  /** O documento como está na lista agora; o que saiu dela, como estava. */
  const current = (item: ListedDocument) =>
    listed.find(({ document }) => document.id === item.document.id) ?? item;
  const optionsOf = (item: ListedDocument) =>
    documentOptions(item, {
      ready: readyPdf(item) !== null,
      reachable,
      canKeep: saved.supported,
      now,
    });

  const refresh = async () => {
    if (busy) return;
    setRefreshing(true);
    await query.refetch();
    setRefreshing(false);
  };
  const retry = () => {
    void refresh();
  };

  const open = async (item: ListedDocument) => {
    const fresh = readyPdf(item) === null;
    const pdf = await actions.obtain(item, 'open');
    if (!pdf) return;
    const { title } = item.document;
    // enquanto este vinha, o aluno pode ter aberto outro
    setReading(last => last ?? { title, pdf, fresh });
  };
  const share = async (item: ListedDocument) => {
    const pdf = await actions.obtain(item, 'share');
    if (pdf) await actions.send(pdf);
  };

  const choice = options.request;
  const chosen = choice && 'item' in choice ? current(choice.item) : null;
  const copy = choice && 'copy' in choice ? choice.copy : null;
  const command = (option: DocumentCommand) => {
    if (copy) {
      if (option === 'share') void actions.send(copy.pdf);
      else void actions.forget(copy);
    } else if (chosen) {
      if (option === 'share') void share(chosen);
      else if (option === 'renew') void actions.swap(chosen);
      else removal.open(chosen);
    }
  };
  const doomed = removal.request && current(removal.request);

  const copiesSection =
    copies.length > 0 ? (
      <Section first={listed.length === 0} title="Guardados no aparelho">
        <List>
          {copies.map(kept => (
            <DocumentRow
              key={kept.id}
              title={kept.title}
              status={copyStatus(kept, now)}
              written
              onOpen={() =>
                setReading({ title: kept.title, pdf: kept.pdf, fresh: false })
              }
              onOptions={() => options.open({ copy: kept })}
            />
          ))}
        </List>
      </Section>
    ) : null;

  return (
    <ScreenPanel onRefresh={retry} refreshing={refreshing}>
      <QueryNotice
        dataUpdatedAt={query.dataUpdatedAt}
        isPaused={query.isPaused}
        // a lista é lida de novo depois de cada ação, e a linha já conta
        isFetching={false}
        error={query.error}
        hasData={query.data !== undefined}
        retry={retry}
      />
      {listed.length === 0 ? copiesSection : null}
      {query.isPending && !query.isPaused ? (
        <SkeletonList count={4} accessibilityLabel="Carregando documentos…" />
      ) : query.error && !query.data ? (
        <EmptyState
          icon="description"
          tone="bad"
          title="Não foi possível consultar os documentos"
          text={errorMessage(query.error)}
          action={{
            label: 'Tentar novamente',
            icon: 'refresh',
            onPress: retry,
          }}
        />
      ) : query.data?.length === 0 ? (
        <EmptyState
          icon="description"
          title="Nenhum documento disponível"
          text="O Aluno Online não disponibilizou documentos para sua conta."
        />
      ) : (
        <List>
          {listed.map(item => {
            const { document } = item;
            const ready = readyPdf(item) !== null;
            const issuedNow = actions.holding(document)?.issuedNow ?? false;
            const working = operation?.id === document.id;
            const offered = ready || (reachable && document.canIssue);
            return (
              <DocumentRow
                // a versão nova fica na linha da que ela trocou
                key={item.only ? documentType(document.id) : document.id}
                title={document.title}
                status={documentStatus(document, {
                  ready,
                  saved: item.saved !== null,
                  issuedNow,
                  reachable,
                  now,
                })}
                written={document.hasExistingDocument || issuedNow}
                offered={offered}
                working={working ? workingText(operation.kind, document) : null}
                disabled={!offered || working || (busy && !ready)}
                onOpen={() => {
                  void open(item);
                }}
                onOptions={
                  optionsOf(item).length > 0
                    ? () => options.open({ item })
                    : undefined
                }
              />
            );
          })}
        </List>
      )}
      {listed.length > 0 ? copiesSection : null}
      <OptionsSheet
        visible={options.visible}
        onClose={options.close}
        title={chosen?.document.title ?? copy?.title ?? ''}
        options={chosen ? optionsOf(chosen) : COPY_OPTIONS}
        kept={Boolean(chosen?.saved)}
        keeping={actions.keeping}
        waiting={busy}
        ready={!chosen || readyPdf(chosen) !== null}
        onKeep={() => {
          if (chosen?.saved) void actions.forget(chosen.saved);
          else if (chosen) void actions.keep(chosen);
        }}
        onCommand={command}
      />
      <RemovalSheet
        visible={removal.visible}
        onClose={removal.close}
        title={doomed?.document.title ?? ''}
        kept={Boolean(doomed?.saved)}
        removing={operation?.kind === 'remove'}
        disabled={busy || !reachable}
        onConfirm={() => {
          if (doomed)
            void actions.erase(doomed).then(erased => {
              if (erased) removal.close();
            });
        }}
      />
      <DocumentReader
        open={reading}
        onClose={() => {
          setReading(null);
          if (reading?.fresh) goodMoment();
        }}
        onShare={pdf => {
          void actions.send(pdf);
        }}
      />
    </ScreenPanel>
  );
}
