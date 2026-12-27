import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { snackbar } from '@components/ui';
import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import {
  CAMPUS_KEY,
  normalizeCampusChoice,
  type CampusChoice,
} from '../domain/campusChoice';

const campusKey = (scope: string) => ['campus', scope] as const;

/**
 * O campus da conta ativa, guardado só no aparelho. `campus` é `null` antes
 * de a pessoa responder: até lá, nada na tela depende dele. A escolha vale na
 * hora e é gravada em seguida; se o disco falhar, volta ao que estava salvo.
 */
export function useCampus() {
  const { preferences } = useAppServices();
  const { account } = useIdentity();
  const queryClient = useQueryClient();
  const scope = account?.scope;
  const query = useQuery({
    queryKey: campusKey(scope ?? 'signed-out'),
    queryFn: async () =>
      normalizeCampusChoice(
        await preferences.read<unknown>(scope as string, CAMPUS_KEY),
      ),
    enabled: Boolean(scope),
    networkMode: 'always',
    staleTime: Infinity,
    retry: false,
  });
  const choice = query.data ?? null;

  const save = useCallback(
    async (next: CampusChoice): Promise<boolean> => {
      if (!scope) return false;
      const key = campusKey(scope);
      const previous = queryClient.getQueryData<CampusChoice | null>(key);
      queryClient.setQueryData(key, next);
      try {
        await preferences.write(scope, CAMPUS_KEY, next);
        return true;
      } catch {
        queryClient.setQueryData(key, previous ?? null);
        snackbar.error('Não foi possível salvar o seu campus.');
        return false;
      }
    },
    [preferences, queryClient, scope],
  );

  return {
    /** Ainda lendo o aparelho. */
    loading: query.isPending,
    /** Leu: `choice` `null` quer dizer que a pessoa ainda não respondeu. */
    ready: query.isSuccess,
    choice,
    campus: choice?.campus ?? null,
    save,
  };
}
