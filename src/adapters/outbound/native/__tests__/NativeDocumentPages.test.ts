import type { DocumentPdf } from '@root/modules/documents/domain/models';
import { createNativeDocumentPages } from '../NativeDocumentPages';

// no Jest o TurboModuleRegistry não encontra o módulo
jest.mock('@root/specs/NativeDocumentPages', () => ({
  __esModule: true,
  default: null,
}));

const PDF: DocumentPdf = {
  base64: 'JVBERi0=',
  filename: 'documento.pdf',
  mimeType: 'application/pdf',
};
function native(sizes: string) {
  const module = {
    sizes: jest.fn().mockResolvedValue(sizes),
    render: jest.fn().mockResolvedValue('/9j/4AAQ'),
  };
  return {
    module,
    pages: createNativeDocumentPages(module)!,
  };
}

it('does not exist where the module is missing', () => {
  expect(createNativeDocumentPages()).toBeNull();
});

it('reads the page sizes and draws a page as an image address', async () => {
  const { module, pages } = native('[{"width":595,"height":842}]');
  expect(await pages.sizes(PDF)).toEqual([{ width: 595, height: 842 }]);
  expect(await pages.render(PDF, 0, 1432.4)).toBe(
    'data:image/jpeg;base64,/9j/4AAQ',
  );
  expect(module.sizes).toHaveBeenCalledWith(PDF.base64);
  expect(module.render).toHaveBeenCalledWith(PDF.base64, 0, 1432);
});

it.each(['', '[{"width":0,"height":842}]'])(
  'refuses the unusable sizes %p',
  async sizes => {
    await expect(native(sizes).pages.sizes(PDF)).rejects.toBeInstanceOf(Error);
  },
);
