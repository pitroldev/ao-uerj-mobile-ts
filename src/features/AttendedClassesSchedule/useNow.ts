import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Relógio da agenda: devolve a hora atual e se atualiza na virada de cada
 * minuto e quando o app volta ao primeiro plano (próxima aula, "Encerrada",
 * linha de agora).
 */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      const current = new Date();
      const msToNextMinute =
        (60 - current.getSeconds()) * 1000 - current.getMilliseconds();
      timer = setTimeout(update, Math.max(1000, msToNextMinute));
    };
    const update = () => {
      setNow(new Date());
      schedule();
    };
    schedule();
    const subscription = AppState.addEventListener('change', state => {
      // com o aparelho dormindo, o relógio anda e o timer não: na volta, conta
      // de novo até o próximo minuto, ou "Falta 1 min" sobra depois da aula
      if (state === 'active') update();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return now;
}
