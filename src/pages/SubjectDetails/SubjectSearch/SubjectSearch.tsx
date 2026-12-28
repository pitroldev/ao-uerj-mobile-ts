import React, { useDeferredValue, useMemo } from 'react';
import { Keyboard, SectionList } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { useIdentity } from '@root/app/providers/AppServicesProvider';
import type { SubjectInfo } from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import {
  searchSubjects,
  typedCode,
  type SubjectMatch,
} from '@root/modules/academics/domain/rules/subjectSearch';
import { academicKeys } from '@root/modules/academics/presentation/queryKeys';
import { creditsAndHours } from '@root/modules/academics/presentation/subjectText';
import { SeatAlertList } from '@features/SeatAlerts/SeatAlertList';
import { ScreenPanel, usePanelContentStyle } from '@templates/ScreenPanel';
import {
  EmptyState,
  ListRow,
  ListSeparator,
  Notice,
  SearchField,
  SkeletonList,
  Text,
} from '@components/ui';

import { MatchRow } from './MatchRow';
import { Ending, GroupGap, GroupHeading, Gutter } from './SubjectSearch.styles';
import { useKnownSubjects } from './useKnownSubjects';

type Props = {
  /** O texto fica na página: voltar de uma disciplina não apaga a busca. */
  search: string;
  onSearch: (text: string) => void;
  openSubject: (subjectId: string) => void;
};

type Row =
  | { kind: 'match'; key: string; match: SubjectMatch }
  | { kind: 'recent'; key: string; subject: SubjectInfo & { id: string } }
  | { kind: 'code'; key: string; label: string };

type Group = { key: string; title: string | null; data: Row[] };

const EMPTY_TEXT = 'Escreva o nome ou o código da disciplina.';
const NOT_FOUND_TEXT =
  'Nada com esse nome no seu curso nem nas universais. De outro curso, use o código.';

const SOURCES = [
  { source: 'course', title: 'Do seu curso' },
  { source: 'universal', title: 'Universais' },
  { source: 'history', title: 'Do seu histórico' },
] as const;

/** Os resultados por lista e, no fim, o código que o app não conhece. */
function resultGroups(matches: SubjectMatch[], query: string): Group[] {
  const groups = SOURCES.map<Group>(({ source, title }) => ({
    key: source,
    title,
    data: matches
      .filter(({ subject }) => subject.source === source)
      .map(match => ({ kind: 'match', key: match.subject.id, match })),
  }));
  const code = typedCode(query);
  if (code && !matches.some(({ subject }) => subjectKey(subject.id) === code))
    groups.push({
      key: 'code',
      title: null,
      data: [{ kind: 'code', key: code, label: query.trim().toUpperCase() }],
    });
  return groups.filter(({ data }) => data.length > 0);
}

/**
 * As páginas de disciplina que estão salvas, da mais recente para trás. As que
 * o aluno cursa ficam de fora: elas abrem pelo Início, e a tela de cada uma
 * também salva a página.
 */
function useRecentSubjects(
  taking: ReadonlySet<string>,
): (SubjectInfo & { id: string })[] {
  const queryClient = useQueryClient();
  const { account } = useIdentity();
  if (!account) return [];
  return queryClient
    .getQueryCache()
    .findAll({
      queryKey: academicKeys.resource(
        account.scope,
        account.period,
        'subject-details',
      ),
    })
    .sort((left, right) => right.state.dataUpdatedAt - left.state.dataUpdatedAt)
    .map(query => query.state.data as SubjectInfo | undefined)
    .filter((subject): subject is SubjectInfo & { id: string } =>
      Boolean(subject?.id && !taking.has(subjectKey(subject.id))),
    )
    .slice(0, 20);
}

export const SubjectSearch = ({ search, onSearch, openSubject }: Props) => {
  const panel = usePanelContentStyle();
  // o campo escreve na hora; a lista vem logo atrás
  const query = useDeferredValue(search).trim();
  const searching = query !== '';
  const { subjects, missing, taking } = useKnownSubjects(searching);
  const recent = useRecentSubjects(taking);

  const matches = useMemo(
    () => searchSubjects(subjects, query),
    [subjects, query],
  );
  const groups = searching
    ? resultGroups(matches, query)
    : [
        {
          key: 'recent',
          title: 'Pesquisas recentes',
          data: recent.map<Row>(subject => ({
            kind: 'recent',
            key: subject.id,
            subject,
          })),
        },
      ].filter(({ data }) => data.length > 0);

  const open = (subjectId: string) => {
    Keyboard.dismiss();
    openSubject(subjectId);
  };
  // "Pesquisar" no teclado abre o código inteiro ou o único resultado
  const handleSubmit = () => {
    const found = searchSubjects(subjects, search);
    const target =
      typedCode(search) ?? (found.length === 1 ? found[0].subject.id : null);
    if (target) open(target);
  };

  const renderRow = ({ item }: { item: Row }) => {
    if (item.kind === 'match')
      return <MatchRow match={item.match} onOpen={open} />;
    if (item.kind === 'code')
      return (
        <ListRow
          divider={false}
          leadingIcon="search"
          title={`Buscar o código ${item.label}`}
          titleWeight="medium"
          subtitle="No Aluno Online"
          chevron
          onPress={() => open(item.key)}
        />
      );
    const { id, name, credits, workload } = item.subject;
    return (
      <ListRow
        divider={false}
        leadingIcon="history"
        title={name || id}
        titleWeight="medium"
        code={id}
        subtitle={creditsAndHours(credits, workload)}
        chevron
        onPress={() => open(id)}
      />
    );
  };

  const nothing = !missing.loading && !missing.problem;
  return (
    <ScreenPanel scroll={false}>
      <SectionList<Row, Group>
        sections={groups}
        renderItem={renderRow}
        keyExtractor={row => `${row.kind}:${row.key}`}
        renderSectionHeader={({ section }) =>
          section.title ? (
            <GroupHeading title={section.title} />
          ) : (
            <>
              <GroupGap />
              <ListSeparator />
            </>
          )
        }
        ItemSeparatorComponent={ListSeparator}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <Gutter>
            <SearchField
              value={search}
              onChangeText={onSearch}
              onSubmitEditing={handleSubmit}
              placeholder="Nome ou código"
              accessibilityLabel="Nome ou código da disciplina"
              clearLabel="Limpar"
              autoCapitalize="none"
              autoComplete="off"
            />
            {searching ? null : <SeatAlertList onOpen={open} />}
          </Gutter>
        }
        ListEmptyComponent={
          searching ? (
            nothing ? (
              <Gutter>
                <Ending>
                  <Text tone="muted" accessibilityLiveRegion="polite">
                    {NOT_FOUND_TEXT}
                  </Text>
                </Ending>
              </Gutter>
            ) : undefined
          ) : (
            <Gutter>
              <EmptyState icon="manage_search" text={EMPTY_TEXT} />
            </Gutter>
          )
        }
        ListFooterComponent={
          searching && !nothing ? (
            <Gutter>
              <Ending>
                {missing.loading ? (
                  <SkeletonList
                    count={matches.length ? 2 : 5}
                    accessibilityLabel="Carregando disciplinas…"
                  />
                ) : missing.problem ? (
                  <Notice {...missing.problem} onRetry={missing.retry} />
                ) : null}
              </Ending>
            </Gutter>
          ) : undefined
        }
        contentContainerStyle={{
          paddingTop: panel.paddingTop,
          paddingBottom: panel.paddingBottom,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        initialNumToRender={12}
      />
    </ScreenPanel>
  );
};
