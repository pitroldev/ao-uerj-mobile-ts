import type { DocumentsPort } from '@root/modules/documents/application/ports';
import type {
  DocumentPdf,
  StudentDocument,
} from '@root/modules/documents/domain/models';
import { AppError } from '@root/shared/errors/AppError';
import { DEMO_CREDENTIALS } from '../account';
import type { DemoClock } from '../clock';
import {
  VALIDITY_DAYS,
  initialDocuments,
  toStudentDocument,
  type DocumentSlot,
} from '../data/documents';
import { demoPdfBase64 } from '../data/pdf';
import { DEMO_STUDENT_NAME } from '../data/student';
import { portalDate } from '../data/time';

/**
 * A Emissão de Documentos na memória: emitir cria o documento do tipo com
 * validade contada de hoje (ou entrega o que já existe), trocar emite outro no
 * lugar, e excluir apaga o emitido; o tipo continua na lista para emitir de
 * novo, como no portal.
 */
export function createDemoDocuments(clock: DemoClock): DocumentsPort {
  const slots = initialDocuments(clock);
  let sequence = 0;
  const find = (id: string) =>
    slots.find(slot => toStudentDocument(slot).id === id);
  // como no adaptador real: só apaga a revisão que o aluno viu
  const current = (document: Pick<StudentDocument, 'id' | 'revision'>) => {
    const slot = find(document.id);
    if (!slot?.revision || slot.revision !== document.revision)
      throw new AppError('DOCUMENT_CHANGED');
    return slot;
  };
  const issue = (slot: DocumentSlot) => {
    sequence += 1;
    slot.revision = `demo-${slot.option.replace(':', '-')}-${sequence}`;
    slot.issuedOn = portalDate(new Date(clock.now()));
    slot.validUntil = portalDate(clock.daysFromNow(VALIDITY_DAYS));
  };
  const pdf = (slot: DocumentSlot): DocumentPdf => ({
    base64: demoPdfBase64({
      title: slot.title,
      studentName: DEMO_STUDENT_NAME,
      matricula: DEMO_CREDENTIALS.matricula,
      issuedOn: slot.issuedOn ?? portalDate(new Date(clock.now())),
    }),
    filename: `documento-demo-${slot.option.replace(':', '-')}.pdf`,
    mimeType: 'application/pdf',
  });

  return {
    list: options =>
      clock.respond(() => slots.map(toStudentDocument), options?.signal),
    issue: (id, options) =>
      clock.respond(() => {
        const slot = find(id);
        if (!slot) throw new AppError('DOCUMENT_UNAVAILABLE');
        // o portal entrega de novo o que já foi emitido
        if (!slot.revision) issue(slot);
        return pdf(slot);
      }, options?.signal),
    remove: (document, options) =>
      clock.respond(() => {
        const slot = current(document);
        slot.revision = null;
        slot.issuedOn = null;
        slot.validUntil = null;
      }, options?.signal),
    renew: (document, options) =>
      clock.respond(() => {
        const slot = current(document);
        issue(slot);
        return pdf(slot);
      }, options?.signal),
  };
}
