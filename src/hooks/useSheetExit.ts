import { useEffect, useRef } from 'react';

/**
 * Fecha uma folha e só segue depois que ela desceu: outra folha não abre
 * antes disso, e um pedido de permissão do sistema congela a descida no meio.
 */
export function useSheetExit(visible: boolean, onClose: () => void) {
  const closed = useRef(!visible);
  const waiting = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (visible) closed.current = false;
  }, [visible]);

  const leave = (): Promise<void> => {
    // o aluno fechou antes, enquanto o que ele pediu era gravado
    if (closed.current) return Promise.resolve();
    return new Promise(resolve => {
      waiting.current = resolve;
      onClose();
    });
  };
  /** Para o `onClosed` do `BottomSheet`. */
  const onClosed = () => {
    closed.current = true;
    waiting.current?.();
    waiting.current = null;
  };

  return { leave, onClosed };
}
