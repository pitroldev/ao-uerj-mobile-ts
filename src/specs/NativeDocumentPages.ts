import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * As páginas de um PDF como imagens, para o leitor do app: o PdfRenderer do
 * Android (android/app/.../documents) e o PDFKit do iOS
 * (ios/AOUerjMobile/Native/DocumentPagesModule.mm). O PDF entra e a imagem sai
 * em base64; nada fica gravado.
 */
export interface Spec extends TurboModule {
  /** O tamanho de cada página, em pontos: `[{"width":595,"height":842}]`. */
  sizes(pdf: string): Promise<string>;
  /** Uma página (a primeira é 0) com `width` pixels de largura, em JPEG. */
  render(pdf: string, page: number, width: number): Promise<string>;
}

export default TurboModuleRegistry.get<Spec>('DocumentPages');
