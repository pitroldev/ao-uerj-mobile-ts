import NativeDocumentPages, {
  type Spec,
} from '@root/specs/NativeDocumentPages';
import type { DocumentPagesPort } from '@root/modules/documents/application/ports';
import type { PageSize } from '@root/modules/documents/domain/models';

/**
 * As páginas do PDF desenhadas pelo próprio sistema, sem passar pelo
 * armazenamento. `null` onde o módulo não existe.
 */
export function createNativeDocumentPages(
  module: Spec | null | undefined = NativeDocumentPages,
): DocumentPagesPort | null {
  if (!module) return null;
  return {
    sizes: async ({ base64 }) => {
      const sizes = JSON.parse(await module.sizes(base64)) as PageSize[];
      if (!sizes.every(({ width, height }) => width > 0 && height > 0))
        throw new Error('PDF page without a size');
      return sizes;
    },
    render: async ({ base64 }, page, width) =>
      `data:image/jpeg;base64,${await module.render(base64, page, Math.round(width))}`,
  };
}
