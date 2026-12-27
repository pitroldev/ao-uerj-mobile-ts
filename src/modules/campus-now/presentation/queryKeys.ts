import type { NoticeCampus } from '../domain/campusNow';

/**
 * As chaves das consultas do Agora no campus, por conta. O cache salvo no
 * aparelho (query-account-cache) guarda só as de `list`.
 */
export const campusKeys = {
  all: (scope: string) => ['campus-now', scope] as const,
  /** As listas dos dois campi. */
  lists: (scope: string) => ['campus-now', scope, 'list'] as const,
  list: (scope: string, campus: NoticeCampus) =>
    ['campus-now', scope, 'list', campus] as const,
  wait: (scope: string) => ['campus-now', scope, 'wait'] as const,
  yous: (scope: string) => ['campus-now', scope, 'you'] as const,
  you: (scope: string, campus: NoticeCampus) =>
    ['campus-now', scope, 'you', campus] as const,
  community: (scope: string, campus: NoticeCampus, month: string) =>
    ['campus-now', scope, 'community', campus, month] as const,
};
