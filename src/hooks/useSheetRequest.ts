import { useCallback, useState } from 'react';

type SheetState<T> = { visible: boolean; key: number; request: T | null };

/**
 * Uma folha que abre com um pedido ("anotar a P2", "editar esta prova"). O
 * pedido continua ali enquanto ela desce, para o conteúdo não sumir antes, e
 * `key` muda a cada abertura: use-a na folha, e o formulário recomeça.
 */
export function useSheetRequest<T>() {
  const [sheet, setSheet] = useState<SheetState<T>>({
    visible: false,
    key: 0,
    request: null,
  });
  const open = useCallback((request: T) => {
    setSheet(({ key }) => ({ visible: true, key: key + 1, request }));
  }, []);
  const close = useCallback(() => {
    setSheet(last => ({ ...last, visible: false }));
  }, []);
  return { ...sheet, open, close };
}
