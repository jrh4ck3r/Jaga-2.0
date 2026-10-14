import React, { useEffect, useState } from 'react';
import { DocumentSnapshot, blankCorporateSettings } from '../../shared/corporateDocuments';
import { Organization, Quotation } from '../types';
import { db } from '../lib/db';
import { newDraft, officialLogoDataUrl } from '../lib/corporateLetterhead';
import { CorporateDocumentPreview } from './CorporateDocumentPreview';

export function CorporateQuotationPreview({ quotation: q, org, language }: { quotation: Quotation; org: Organization; language: 'en' | 'bm' }) {
  const [snapshot, setSnapshot] = useState<DocumentSnapshot | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    void (async () => {
      const response = await fetch('/api/admin/document-settings', { headers: await db.getAuthHeaders() });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Corporate settings unavailable.');
      const settings = { ...blankCorporateSettings, ...result.settings };
      if (!settings.logoDataUrl) settings.logoDataUrl = await officialLogoDataUrl();
      const document = newDraft('quotation', language);
      Object.assign(document, { reference: `Q-${q.id.slice(0, 8).toUpperCase()}`, date: q.created_at.slice(0, 10),
        recipient: [org.name, org.contact_person, org.contact_email].filter(Boolean).join('\n'),
        sections: [{ heading: language === 'bm' ? 'Status sebut harga' : 'Quotation status', paragraphs: [q.status] },
          ...(q.notes ? [{ heading: language === 'bm' ? 'Catatan' : 'Notes', paragraphs: [q.notes] }] : [])],
        financialRows: [{ description: language === 'bm' ? 'Pelekat QR pekerja' : 'Workforce QR stickers', quantity: q.worker_count, amount: Number(q.sticker_cost) },
          { description: language === 'bm' ? 'Perkhidmatan bulanan' : 'Monthly service', quantity: q.worker_count, amount: Number(q.monthly_service_cost) }],
        total: Number(q.total_amount), paymentStatus: 'not_applicable', signatures: [settings.signatory || 'Authorized Jaga representative', 'Recipient representative'],
      });
      if (alive) setSnapshot({ schemaVersion: 1, status: 'draft', settings, document });
    })().catch(e => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [q, org, language]);
  return error ? <p role="alert" className="text-red-300">{error} No official document has been generated. Configure corporate settings in the Document Centre.</p>
    : snapshot ? <CorporateDocumentPreview snapshot={snapshot} /> : <p>Loading corporate letterhead…</p>;
}
