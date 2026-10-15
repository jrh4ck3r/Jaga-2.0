import { assertCustomerDocumentText } from '../../shared/documentPresentation.js';
import { DocumentSnapshot } from '../../shared/corporateDocuments';
import { renderCorporateDocument } from './corporateLetterhead';

/** Download adapter for the existing paginated letterhead. Native print remains available for selectable text. */
export async function downloadCorporatePdfs(snapshots: DocumentSnapshot[], filename: string) {
  if (!snapshots.length || snapshots.length > 12) throw new Error('Select between one and twelve documents');
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  let count = 0;
  for (const snapshot of snapshots) {
    const frame = document.createElement('iframe');
    // Only server-generated / escaped application HTML enters this same-origin rendering surface.
    frame.style.cssText = 'position:absolute;left:-10000px;top:0;width:850px;height:1200px;border:0';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    frame.srcdoc = snapshot.renderedHtml ?? renderCorporateDocument(snapshot); document.body.append(frame);
    try {
      const timeout = Date.now() + 30000;
      while (frame.contentDocument?.documentElement.dataset.ready !== 'true') {
        const error = frame.contentDocument?.documentElement.dataset.error; if (error) throw new Error(error);
        if (Date.now() > timeout) throw new Error('PDF pagination timed out');
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      const pages = [...frame.contentDocument!.querySelectorAll<HTMLElement>('.page')];
      for (const page of pages) {
        assertCustomerDocumentText(page.innerText);
        const canvas = await html2canvas(page, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: false, allowTaint: false });
        if (count++) pdf.addPage('a4', 'portrait');
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.96), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
        canvas.width = canvas.height = 0;
      }
    } finally { frame.remove(); }
  }
  const safeName = filename.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 100).replace(/\.pdf$/i, '') + '.pdf';
  pdf.setProperties({ title: safeName, subject: 'Jaga corporate document; signatures must be separately executed', creator: 'Jaga Technologies' });
  pdf.save(safeName);
}
