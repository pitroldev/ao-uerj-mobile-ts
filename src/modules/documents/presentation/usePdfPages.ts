import { useEffect, useEffectEvent, useState } from 'react';

import { useAppServices } from '@root/app/providers/AppServicesProvider';
import type { DocumentPdf, PageSize } from '../domain/models';

/**
 * As páginas de um PDF aberto, uma vez por montagem. `failed`: o celular não
 * sabe mostrá-lo aqui (sem o módulo nativo, com senha ou com defeito).
 */
export function usePdfPages(pdf: DocumentPdf) {
  const { documentPages } = useAppServices();
  const [sizes, setSizes] = useState<PageSize[] | null>(null);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    if (!documentPages) return;
    let current = true;
    documentPages.sizes(pdf).then(
      pages => {
        if (!current) return;
        if (pages.length) setSizes(pages);
        else setBroken(true);
      },
      () => {
        if (current) setBroken(true);
      },
    );
    return () => {
      current = false;
    };
  }, [documentPages, pdf]);

  return {
    sizes,
    failed: broken || !documentPages,
    onFail: () => setBroken(true),
  };
}

/** Uma página desenhada com `width` pixels de largura, ou `null` até sair. */
export function usePdfPage(
  pdf: DocumentPdf,
  page: number,
  width: number,
  onFail: () => void,
): string | null {
  const { documentPages } = useAppServices();
  const [uri, setUri] = useState<string | null>(null);
  const fail = useEffectEvent(onFail);

  useEffect(() => {
    let current = true;
    documentPages?.render(pdf, page, width).then(
      image => {
        if (current) setUri(image);
      },
      () => {
        if (current) fail();
      },
    );
    return () => {
      current = false;
    };
  }, [documentPages, page, pdf, width]);

  return uri;
}
