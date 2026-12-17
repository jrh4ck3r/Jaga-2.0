import { customerDocumentText } from '../../shared/documentPresentation.js';
import {
  CorporateDocument,
  CorporateSettings,
  DocumentSnapshot,
  documentTitles,
  missingCorporateFields,
  normalizeCorporateSettings
} from '../../shared/corporateDocuments.js';

const escape = (value: unknown) => customerDocumentText(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]!));

export async function officialLogoDataUrl(): Promise<string> {
  const response = await fetch('/logo.png');
  if (!response.ok) throw new Error('Official logo could not be loaded');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

interface ParsedRecipient {
  name: string;
  ssm?: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  addressLines: string[];
}

function parseRecipient(raw: string): ParsedRecipient {
  const lines = String(raw || '').split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) return { name: '', addressLines: [] };
  const name = lines[0];
  let ssm: string | undefined;
  let contactPerson: string | undefined;
  let email: string | undefined;
  let phone: string | undefined;
  const addressLines: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const ssmMatch = line.match(/^(?:SSM|Registration|Reg(?:\.|\s+No)?|No\.\s*Pendaftaran)(?:\s*[:\-–—]\s*|\s+)(.+)$/i);
    const attnMatch = line.match(/^(?:Attn|Attention|Contact|Untuk\s*Perhatian|U\/P)(?:\s*[:\-–—]\s*|\s+)(.+)$/i);
    const emailMatch = line.match(/^(?:Email|Emel)(?:\s*[:\-–—]\s*|\s+)(.+)$/i) || (line.includes('@') && !line.includes(' ') ? [null, line] : null);
    const phoneMatch = line.match(/^(?:Tel|Phone|Telefon|Mobile|No\.\s*Tel)(?:\s*[:\-–—]\s*|\s+)(.+)$/i) || (/^(\+?60|01\d)[\d\s-]{7,}$/.test(line) ? [null, line] : null);

    if (ssmMatch && !ssm) {
      ssm = ssmMatch[1].trim();
    } else if (attnMatch && !contactPerson) {
      contactPerson = attnMatch[1].trim();
    } else if (emailMatch && !email) {
      email = emailMatch[1].trim();
    } else if (phoneMatch && !phone) {
      phone = phoneMatch[1].trim();
    } else {
      addressLines.push(line);
    }
  }
  return { name, ssm, contactPerson, email, phone, addressLines };
}

/** Shared A4 renderer for every corporate document. Data is escaped; no customer HTML executes. */
export function renderCorporateDocument(snapshot: DocumentSnapshot): string {
  const { document: d } = snapshot;
  const s = normalizeCorporateSettings(snapshot.settings);
  const bm = d.language === 'bm';
  const defaultTitle = documentTitles[d.kind]?.[bm ? 1 : 0] || 'Document';
  const title = d.title || defaultTitle;
  const incomplete = missingCorporateFields(s);
  const field = (value: string) => escape(value || (bm ? 'Belum dikonfigurasi' : 'Not configured'));
  const isFinancial = ['quotation', 'invoice', 'receipt'].includes(d.kind) || Boolean(d.financialRows && d.financialRows.length > 0);

  const blocks: string[] = [];

  // Incomplete corporate settings warning
  if (incomplete.length) {
    blocks.push(`<p class="block warning">${bm ? 'Tetapan korporat tidak lengkap' : 'Corporate settings incomplete'}: ${escape(incomplete.join(', '))}. ${bm ? 'Tidak boleh dikeluarkan sebagai dokumen rasmi.' : 'Not approved for official issuance.'}</p>`);
  }

  // Contracting party legal identity for agreements/NDAs/DPAs
  if (['agreement', 'nda', 'dpa'].includes(d.kind)) {
    const party = bm ? `${s.proprietorName} yang menjalankan perniagaan sebagai ${s.businessName}` : `${s.proprietorName} carrying on business as ${s.businessName}`;
    blocks.push(`<section class="block legal-identity"><h2>${bm ? 'Pihak yang berkontrak' : 'Contracting party'}</h2><p>${escape(party)}</p><p>Sole Proprietorship / Pemilikan Tunggal · SSM: ${field(s.ssmNumber)}</p><p class="registration-dates">${bm ? 'Mula perniagaan' : 'Commenced'}: ${field(s.commencementDate)} · ${bm ? 'Didaftarkan' : 'Registered'}: ${field(s.registrationDate)}<br>${bm ? 'Tamat pendaftaran' : 'Registration expiry'}: ${field(s.registrationExpiry)}</p></section>`);
  }

  const parsedRecipient = parseRecipient(d.recipient);

  if (isFinancial) {
    // ------------------------------------------------------------------------
    // EXECUTIVE FINANCIAL DOCUMENT OVERVIEW (Quotation, Invoice, Receipt)
    // ------------------------------------------------------------------------
    let docBadgeClass = 'badge-quote';
    let docBadgeText = bm ? 'Cadangan Sebut Harga' : 'Quotation Proposal';

    if (d.kind === 'invoice') {
      if (d.paymentStatus === 'paid') {
        docBadgeClass = 'badge-paid';
        docBadgeText = bm ? 'Telah Dibayar (Lunas)' : 'Paid in Full';
      } else if (d.paymentStatus === 'pending') {
        docBadgeClass = 'badge-pending';
        docBadgeText = bm ? 'Dalam Proses Pengesahan' : 'Pending Verification';
      } else {
        docBadgeClass = 'badge-unpaid';
        docBadgeText = bm ? 'Perlu Dibayar' : 'Payment Due';
      }
    } else if (d.kind === 'receipt') {
      docBadgeClass = 'badge-paid';
      docBadgeText = bm ? 'Rekonsiliasi Manual' : 'Manually Reconciled';
    }

    const validityStr = d.validityDays ? `${d.validityDays} ${bm ? 'Hari' : 'Days'}` : (bm ? '30 Hari dari tarikh' : '30 Days from issue');
    const dueDateStr = d.dueDate || (d.workforce?.paymentTerms ? d.workforce.paymentTerms : (bm ? 'Terma bayaran belum disahkan' : 'Payment terms pending confirmation'));
    const periodStr = d.billingPeriod ? `${d.billingPeriod.start} - ${d.billingPeriod.end}` : (d.workforce?.billingSnapshot ? `${d.workforce.billingSnapshot.periodStart} - ${d.workforce.billingSnapshot.periodEnd}` : undefined);
    const paymentRecord = d.paymentRecord || (snapshot.workflow?.paymentRecord as any);

    const clientCardTitle = d.kind === 'quotation'
      ? (bm ? 'Disediakan Untuk' : 'Quotation Prepared For')
      : (bm ? 'Bil Kepada / Pelanggan' : 'Billed To / Recipient');

    blocks.push(`
      <section class="block exec-overview-grid">
        <div class="overview-col client-card">
          <div class="overview-eyebrow">${clientCardTitle}</div>
          <div class="client-name">${escape(parsedRecipient.name)}</div>
          ${parsedRecipient.ssm ? `<div class="client-meta"><span class="meta-label">${bm ? 'No. Pendaftaran (SSM)' : 'Business Reg (SSM)'}:</span> <span class="meta-value ssm-highlight">${escape(parsedRecipient.ssm)}</span></div>` : ''}
          ${parsedRecipient.contactPerson ? `<div class="client-meta"><span class="meta-label">${bm ? 'Untuk Perhatian (U/P)' : 'Attention'}:</span> <span class="meta-value">${escape(parsedRecipient.contactPerson)}</span></div>` : ''}
          ${parsedRecipient.addressLines.length ? `<div class="client-address">${parsedRecipient.addressLines.map(l => escape(l)).join('<br>')}</div>` : ''}
          ${(parsedRecipient.email || parsedRecipient.phone) ? `<div class="client-contacts">${[parsedRecipient.email, parsedRecipient.phone].filter(Boolean).map(c => escape(c)).join(' · ')}</div>` : ''}
        </div>
        <div class="overview-col meta-card">
          <div class="overview-eyebrow">${bm ? 'Maklumat Dokumen' : 'Document Details'}</div>
          <table class="meta-table">
            <tbody>
              <tr><th>${bm ? 'No. Rujukan' : 'Reference'}:</th><td><b>${escape(d.reference)}</b></td></tr>
              <tr><th>${bm ? 'Tarikh Dikeluarkan' : 'Issue Date'}:</th><td>${escape(d.date)}</td></tr>
              ${d.kind === 'quotation' ? `<tr><th>${bm ? 'Tempoh Sah' : 'Validity'}:</th><td>${escape(validityStr)}</td></tr>` : ''}
              ${d.kind === 'invoice' ? `<tr><th>${bm ? 'Tarikh Akhir' : 'Due Date'}:</th><td>${escape(dueDateStr)}</td></tr>` : ''}
              ${periodStr ? `<tr><th>${bm ? 'Tempoh Bil' : 'Billing Period'}:</th><td>${escape(periodStr)}</td></tr>` : ''}
              <tr><th>${bm ? 'Versi rekod' : 'Record version'}:</th><td>${escape(snapshot.recordVersion || d.version)}</td></tr>
              ${d.sourceReferences?.quotation ? `<tr><th>${bm ? 'Sebut harga sumber' : 'Source quotation'}:</th><td>${escape(d.sourceReferences.quotation)}</td></tr>` : ''}
              ${d.sourceReferences?.invoice ? `<tr><th>${bm ? 'Invois sumber' : 'Source invoice'}:</th><td>${escape(d.sourceReferences.invoice)}</td></tr>` : ''}
              ${paymentRecord ? `<tr><th>${bm ? 'No. Rujukan Bayaran' : 'Payment Ref'}:</th><td>${escape(paymentRecord.reference)}</td></tr>` : ''}
              <tr><th>${bm ? 'Mata Wang' : 'Currency'}:</th><td>MYR (Ringgit Malaysia)</td></tr>
              <tr><th>${bm ? 'Status' : 'Status'}:</th><td><span class="status-badge ${docBadgeClass}">${docBadgeText}</span></td></tr>
            </tbody>
          </table>
        </div>
      </section>
    `);

    // ------------------------------------------------------------------------
    // 4-COLUMN FINANCIAL TABLE (Description, Quantity, Unit Price, Amount)
    // ------------------------------------------------------------------------
    if (d.financialRows?.length) {
      const head = `<thead><tr>
        <th class="col-desc">${bm ? 'Perkara / Butiran Perkhidmatan' : 'Description'}</th>
        <th class="col-qty">${bm ? 'Kuantiti' : 'Quantity'}</th>
        <th class="col-unit">${bm ? 'Harga Seunit (RM)' : 'Unit Price (RM)'}</th>
        <th class="col-amount">${bm ? 'Jumlah (RM)' : 'Amount (RM)'}</th>
      </tr></thead>`;

      d.financialRows.forEach((r, i) => {
        const unitPrice = r.unitPrice !== undefined ? r.unitPrice : (r.quantity > 0 ? (r.amount / r.quantity) : 0);
        let categoryBadge = '';
        if (r.billingType === 'one_off' || /sticker|pelekat|hardware|one-off|one-time|fizikal|physical/i.test(r.description)) {
          categoryBadge = `<div class="category-badge cat-onetime">${bm ? 'Caj sekali · Pelekat fizikal' : 'One-time charge · Physical safety QR decal'}</div>`;
        } else if (r.billingType === 'recurring' || /subscription|langganan|monthly|bulanan|workforce|worker|pekerja|recurring/i.test(r.description)) {
          categoryBadge = `<div class="category-badge cat-recurring">${bm ? 'Langganan bulanan · Profil digital' : 'Monthly recurring · Digital emergency profile'}</div>`;
        } else if (r.billingType === 'service') {
          categoryBadge = `<div class="category-badge cat-service">${bm ? 'Perkhidmatan' : 'Service'}</div>`;
        }

        blocks.push(`
          <table class="block finance" data-table="finance" data-first="${i === 0}">
            ${i === 0 ? head : ''}
            <tbody>
              <tr>
                <td class="col-desc">
                  <div class="item-desc-text">${escape(r.description)}</div>
                  ${categoryBadge}
                </td>
                <td class="col-qty">${r.quantity}</td>
                <td class="col-unit">${unitPrice.toFixed(2)}</td>
                <td class="col-amount">${r.amount.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
        `);
      });

      // ----------------------------------------------------------------------
      // FINANCIAL SUMMARY (Subtotal, Tax, Discounts, Final Total)
      // ----------------------------------------------------------------------
      const subtotal = d.subtotal !== undefined ? d.subtotal : d.financialRows.reduce((sum, r) => sum + r.amount, 0);
      const discount = d.discountAmount || 0;
      const totalAmount = d.total !== undefined ? d.total : (subtotal - discount);

      let customerStatusText = '';
      if (d.kind === 'quotation') {
        customerStatusText = `<span class="status-pill status-pill-quote">${bm ? 'Cadangan Sebut Harga Rasmi' : 'Official Quotation Proposal'}</span>`;
      } else if (d.kind === 'invoice') {
        if (d.paymentStatus === 'paid') {
          customerStatusText = `<span class="status-pill status-pill-paid">${bm ? 'TELAH DIBAYAR (LUNAS)' : 'PAID IN FULL'}</span>`;
        } else if (d.paymentStatus === 'pending') {
          customerStatusText = `<span class="status-pill status-pill-pending">${bm ? 'PENGESAHAN BAYARAN' : 'PAYMENT VERIFICATION'}</span>`;
        } else {
          customerStatusText = `<span class="status-pill status-pill-unpaid">${bm ? 'BELUM DIBAYAR / PERLU DIBAYAR' : 'PAYMENT DUE'}</span>`;
        }
      } else if (d.kind === 'receipt') {
        customerStatusText = `<span class="status-pill status-pill-paid">${bm ? 'REKONSILIASI MANUAL' : 'MANUALLY RECONCILED'}</span>`;
      }

      blocks.push(`
        <section class="block finance-summary-card">
          <div class="summary-meta-col">
            <div class="tax-status-box">
              <b>${bm ? 'Maklumat Cukai (SST)' : 'Tax Treatment (SST)'}:</b>
              ${escape(d.workforce?.taxTreatment || (bm ? 'Layanan cukai belum diisytiharkan. Sahkan jika berkenaan sebelum pengeluaran.' : 'Tax treatment is not declared. Confirm if applicable before issuance.'))}
            </div>
            ${customerStatusText ? `<div class="summary-status-line"><b>${bm ? 'Status Dokumen' : 'Document Status'}:</b> ${customerStatusText}</div>` : ''}
          </div>
          <div class="summary-calc-col">
            <div class="calc-line">
              <span class="calc-lbl">${bm ? 'Jumlah Kecil' : 'Subtotal'}:</span>
              <span class="calc-val">RM ${subtotal.toFixed(2)}</span>
            </div>
            ${d.taxAmount !== undefined ? `<div class="calc-line"><span class="calc-lbl">${bm ? 'Cukai dinyatakan' : 'Declared tax'}:</span><span class="calc-val">RM ${d.taxAmount.toFixed(2)}</span></div>` : ''}
            ${discount > 0 ? `
              <div class="calc-line calc-discount">
                <span class="calc-lbl">${bm ? 'Diskaun' : 'Discount'}:</span>
                <span class="calc-val">- RM ${discount.toFixed(2)}</span>
              </div>
            ` : ''}
            <div class="calc-line calc-total">
              <span class="calc-lbl">${bm ? 'JUMLAH KESELURUHAN' : 'TOTAL AMOUNT'}:</span>
              <span class="calc-val total-number">RM ${totalAmount.toFixed(2)}</span>
            </div>
          </div>
        </section>
      `);
    }

    // ------------------------------------------------------------------------
    // SERVICE DETAILS / PAYMENT INSTRUCTIONS / RECEIPT EVIDENCE
    // ------------------------------------------------------------------------
    if (d.kind === 'quotation') {
      blocks.push(`
        <section class="block terms-card">
          <div class="terms-card-header">${bm ? 'Terma Sebut Harga & Syarat Perkhidmatan' : 'Quotation Terms & Service SLA'}</div>
          <div class="terms-card-grid">
            <div class="term-box">
              <div class="term-lbl">${bm ? 'Tempoh Sah Sebut Harga' : 'Quotation Validity'}</div>
              <div class="term-desc">${bm ? 'Sah selama 30 hari dari tarikh dikeluarkan tertakluk kepada pengesahan pesanan rasmi.' : 'Valid for 30 days from issue date, subject to formal order confirmation.'}</div>
            </div>
            <div class="term-box">
              <div class="term-lbl">${bm ? 'Syarat Pembayaran' : 'Payment Terms'}</div>
              <div class="term-desc">${escape(d.workforce?.paymentTerms || (bm ? '100% setelah invois rasmi dikeluarkan. Tiada caj tersembunyi.' : '100% upon formal invoice issuance. No hidden fees.'))}</div>
            </div>
            <div class="term-box">
              <div class="term-lbl">${bm ? 'Penghantaran Pelekat Fizikal' : 'Physical Sticker Delivery'}</div>
              <div class="term-desc">${bm ? 'Pelekat QR keselamatan fizikal tahan lasak dihantar dalam tempoh 3-5 hari bekerja.' : 'Heavy-duty physical safety QR stickers dispatched within 3-5 working days.'}</div>
            </div>
            <div class="term-box">
              <div class="term-lbl">${bm ? 'Akses Profil Kecemasan' : 'Emergency Profiles SLA'}</div>
              <div class="term-desc">${bm ? 'Profil kecemasan digital pekerja aktif serta-merta semasa pendaftaran medan.' : 'Digital emergency profiles activated immediately upon workforce registration.'}</div>
            </div>
          </div>
        </section>
      `);
    } else if (d.kind === 'invoice') {
      if (d.paymentStatus === 'paid') {
        const payRec = d.paymentRecord || (snapshot.workflow?.paymentRecord as any) || {};
        blocks.push(`
          <section class="block payment-evidence-card">
            <div class="evidence-header">
              <div class="evidence-title">${bm ? 'Pengesahan Pembayaran Diterima' : 'Payment Confirmation & Receipt Evidence'}</div>
              <div class="paid-badge-pill">${bm ? 'LUNAS / DIBAYAR' : 'PAID IN FULL'}</div>
            </div>
            <div class="evidence-grid">
              <div><span class="ev-lbl">${bm ? 'Kaedah Bayaran' : 'Payment Method'}:</span> <span class="ev-val">${escape(payRec.method || 'Bank Transfer')}</span></div>
              <div><span class="ev-lbl">${bm ? 'No. Rujukan Bank' : 'Transaction Ref'}:</span> <span class="ev-val">${escape(payRec.reference || d.reference)}</span></div>
              <div><span class="ev-lbl">${bm ? 'Tarikh Bayaran' : 'Payment Date'}:</span> <span class="ev-val">${escape(payRec.paidAt || d.date)}</span></div>
              <div><span class="ev-lbl">${bm ? 'Amaun Diterima' : 'Amount Received'}:</span> <span class="ev-val">RM ${(payRec.amount || d.total || 0).toFixed(2)}</span></div>
            </div>
            <div class="evidence-footer">${bm ? 'Bayaran telah disahkan dan direkodkan dalam lejar perakaunan rasmi JAGA Technologies.' : 'Payment confirmed and verified in JAGA Technologies corporate accounting ledger.'}</div>
          </section>
        `);
      } else {
        blocks.push(`
          <section class="block payment-instructions-card">
            <div class="instructions-header">${bm ? 'Arahan Pembayaran & Pindahan Bank' : 'Payment Instructions & Bank Remittance'}</div>
            <div class="bank-grid">
              <div class="bank-col">
                <div class="bank-row"><span class="b-lbl">${bm ? 'Bank Penerima' : 'Beneficiary Bank'}:</span> <span class="b-val">${bm ? 'Butiran bank perlu disahkan' : 'Verified bank details must be supplied separately'}</span></div>
                <div class="bank-row"><span class="b-lbl">${bm ? 'Nama Akaun' : 'Account Name'}:</span> <span class="b-val">${field(s.businessName)}</span></div>
                <div class="bank-row"><span class="b-lbl">${bm ? 'No. Akaun' : 'Account Number'}:</span> <span class="b-val acc-no">${bm ? 'Belum dibekalkan' : 'Not supplied'}</span></div>
              </div>
              <div class="bank-col">
                <div class="bank-row"><span class="b-lbl">${bm ? 'Rujukan Bayaran' : 'Payment Reference'}:</span> <span class="b-val ref-code">${escape(d.reference)}</span></div>
                <div class="bank-row"><span class="b-lbl">${bm ? 'E-mel Resit' : 'Remittance Email'}:</span> <span class="b-val">${field(s.email)}</span></div>
                <div class="bank-row"><span class="b-lbl">${bm ? 'Tarikh Akhir' : 'Payment Due'}:</span> <span class="b-val">${escape(dueDateStr)}</span></div>
              </div>
            </div>
            <div class="instructions-footer">${bm ? 'Sila sertakan nombor rujukan invois dalam butiran pindahan bank dan e-mel bukti bayaran ke jagamybiz@gmail.com.' : 'Please quote the invoice reference in bank transfer remarks and email payment advice to jagamybiz@gmail.com.'}</div>
          </section>
        `);
      }
    } else if (d.kind === 'receipt') {
      const payRec = d.paymentRecord || (snapshot.workflow?.paymentRecord as any) || {};
      blocks.push(`
        <section class="block payment-evidence-card">
          <div class="evidence-header">
            <div class="evidence-title">${bm ? 'Resit Rasmi Pembayaran' : 'Official Payment Receipt'}</div>
            <div class="paid-badge-pill">${d.paymentStatus === 'paid' ? (bm ? 'DIBAYAR SEPENUHNYA' : 'PAID IN FULL') : (bm ? 'BAYARAN SEBAHAGIAN' : 'PARTIAL PAYMENT')}</div>
          </div>
          <div class="evidence-grid">
            <div><span class="ev-lbl">${bm ? 'Kaedah Bayaran' : 'Payment Method'}:</span> <span class="ev-val">${escape(payRec.method || 'Bank Transfer')}</span></div>
            <div><span class="ev-lbl">${bm ? 'No. Rujukan Bank' : 'Transaction Ref'}:</span> <span class="ev-val">${escape(payRec.reference || d.reference)}</span></div>
            <div><span class="ev-lbl">${bm ? 'Tarikh Bayaran' : 'Payment Date'}:</span> <span class="ev-val">${escape(payRec.paidAt || d.date)}</span></div>
            <div><span class="ev-lbl">${bm ? 'Amaun Diterima' : 'Amount Received'}:</span> <span class="ev-val">RM ${(payRec.amount || d.total || 0).toFixed(2)}</span></div>
          </div>
          <div class="evidence-footer">${bm ? 'Resit berdasarkan bukti bayaran yang direkonsiliasi oleh pentadbir; bukan pengesahan gerbang bayaran.' : 'Receipt based on administrator-reconciled payment evidence; not gateway verification.'}</div>
        </section>
      `);
    }

    // Supplementary sections for financial documents (e.g. background notes or custom terms)
    if (d.sections && d.sections.length) {
      const customSections = d.kind === 'quotation' && d.workforce
        ? d.sections.filter(s => !s.heading.includes('Initial quotation') && !s.heading.includes('Commercial status'))
        : d.sections;

      if (customSections.length) {
        customSections.forEach((section, index) => {
          blocks.push(`
            <section class="block clause commercial-notes">
              <h2>${index + 1}. ${escape(section.heading)}</h2>
              ${section.paragraphs.map(p => `<p>${escape(p)}</p>`).join('')}
            </section>
          `);
        });
      }
    }

  } else {
    // ------------------------------------------------------------------------
    // LEGAL & ADMINISTRATIVE DOCUMENTS (Agreement, NDA, DPA, Worker Form, Consent, Handover)
    // ------------------------------------------------------------------------
    blocks.push(`
      <section class="block intro">
        <h1>${escape(title)}</h1>
        <div class="meta">${escape(d.date)} · ${bm ? 'Versi' : 'Version'} ${escape(d.version)}${snapshot.recordVersion ? ` · ${bm ? 'Versi rekod' : 'Record version'} ${snapshot.recordVersion}` : ''}</div>
        <div class="recipient">
          <b>${bm ? 'Organisasi / penerima' : 'Organization / recipient'}</b>
          <p>${escape(d.recipient)}</p>
        </div>
      </section>
    `);

    d.sections.forEach((section, index) => {
      blocks.push(`<section class="block clause"><h2>${index + 1}. ${escape(section.heading)}</h2>${section.paragraphs.map(p => `<p>${escape(p)}</p>`).join('')}</section>`);
    });

    if (d.kind === 'worker_form' && !d.legal) {
      const labels = bm
        ? ['Nama penuh', 'Organisasi / tapak', 'Alamat', 'Nombor telefon', 'Maklumat kecemasan (sukarela)', 'Nama & telefon kontak kecemasan']
        : ['Full name', 'Organization / site', 'Address', 'Telephone', 'Emergency information (voluntary)', 'Emergency contact name & telephone'];
      labels.forEach(label => blocks.push(`<section class="block writing"><h2>${label}</h2><div class="writing-lines"></div></section>`));
    }

    if ((d.kind === 'consent' || d.kind === 'worker_form') && !d.legal) {
      blocks.push(`
        <section class="block consent">
          <h2>${bm ? 'Persetujuan nyata' : 'Explicit consent'}</h2>
          <p><span class="checkbox"></span> ${bm ? 'Saya telah membaca notis privasi yang dilampirkan dan memilih untuk memberikan persetujuan seperti yang dinyatakan di dalamnya.' : 'I have read the attached privacy notice and choose to provide consent as described in that notice.'}</p>
          <p>${bm ? 'Kotak ini mesti ditandakan sendiri. Borang kosong ini tidak merekodkan persetujuan.' : 'This box must be selected by the individual. This blank form does not record consent.'}</p>
        </section>
      `);
    }

    if (d.financialRows?.length) {
      const head = `<thead><tr><th>${bm ? 'Perkara' : 'Description'}</th><th>${bm ? 'Kuantiti' : 'Quantity'}</th><th>${bm ? 'Harga Seunit (RM)' : 'Unit Price (RM)'}</th><th>${bm ? 'Jumlah (RM)' : 'Amount (RM)'}</th></tr></thead>`;
      d.financialRows.forEach((r, i) => {
        const unit = r.unitPrice !== undefined ? r.unitPrice : (r.quantity > 0 ? (r.amount / r.quantity) : 0);
        blocks.push(`
          <table class="block finance" data-table="finance" data-first="${i === 0}">
            ${i === 0 ? head : ''}
            <tbody><tr><td>${escape(r.description)}</td><td>${r.quantity}</td><td>${unit.toFixed(2)}</td><td>${r.amount.toFixed(2)}</td></tr></tbody>
          </table>
        `);
      });
      blocks.push(`
        <section class="block total">
          <strong>${bm ? 'Jumlah' : 'Total'}: RM ${(d.total ?? d.financialRows.reduce((n, r) => n + r.amount, 0)).toFixed(2)}</strong>
        </section>
      `);
    }
  }

  // --------------------------------------------------------------------------
  // QUOTATION SIGNATURES & CUSTOMER ACCEPTANCE (Choices A, B, C, D)
  // --------------------------------------------------------------------------
  if (d.kind === 'quotation' || d.signatureSettings) {
    const sigSettings = d.signatureSettings;
    const sigs = d.signatures || [];
    const mode = sigSettings?.mode || (sigs.length === 0 ? 'no_signature' : (sigs.length === 1 ? 'issuer_only' : 'both'));
    const isFinalized = snapshot.status === 'issued';
    const approvedSigImg = sigSettings?.issuerSignatureApproved ? sigSettings.issuerSignatureImageUrl : null;
    const issuerName = sigSettings?.issuerSignatoryName || s.signatory;
    const issuerDesignation = sigSettings?.issuerSignatoryDesignation || s.signatoryDesignation;
    const clientName = sigSettings?.clientSignatoryName || (sigs[1] && sigs[1] !== 'Authorized organization representative' ? sigs[1] : '');
    const clientDesignation = sigSettings?.clientSignatoryDesignation || (bm ? 'Wakil Diberi Kuasa Pelanggan' : 'Authorized Client Representative');
    const instruction = sigSettings?.acceptanceInstruction || (d.kind !== 'quotation' ? '' : bm ? 'Untuk penerimaan, sila balas melalui e-mel bersama Pesanan Pembelian (PO) rasmi atau tandatangan dan kembalikan salinan ini.' : 'To accept this quotation, please reply by email with an official Purchase Order or sign and return a copy.');

    if (mode === 'no_signature') {
      blocks.push(`
        <section class="block computer-generated-notice">
          <div class="cg-banner">
            <span class="cg-badge">${bm ? 'PENGESAHAN ELEKTRONIK' : 'COMPUTER-GENERATED'}</span>
            <span class="cg-text">${bm ? 'Dokumen ini dijana melalui komputer tanpa tandatangan fizikal. Sebarang persetujuan yang diperlukan mesti direkodkan secara berasingan.' : 'This document is computer-generated without a physical signature. Any required consent or agreement must be recorded separately.'}</span>
          </div>
          ${instruction ? `<div class="cg-instruction"><b>${bm ? 'Cara Penerimaan' : 'Acceptance'}:</b> ${escape(instruction)}</div>` : ''}
        </section>
      `);
    } else if (mode === 'issuer_only') {
      blocks.push(`
        <section class="block signatures signatures-single">
          <div class="sig-column">
            <h2>${escape(issuerName)}</h2>
            <p class="designation">${escape(issuerDesignation)}</p>
            ${isFinalized && approvedSigImg ? `
              <div class="sig-image-box"><img src="${escape(approvedSigImg)}" alt="Signature" class="sig-image"></div>
              <div class="signature-line-drawn"></div>
            ` : `
              <div class="signature-line"></div>
            `}
            <p class="sig-label">${bm ? 'Nama' : 'Name'}: ${escape(issuerName)}</p>
            <p class="sig-label">${bm ? 'Tarikh' : 'Date'}: ________________________</p>
            ${!isFinalized && sigSettings?.issuerSignatureApproved ? `
              <p class="sig-draft-notice">${bm ? '[Tandatangan rasmi akan dicap semasa pemuktamadan]' : '[Official signature applied upon finalization]'}</p>
            ` : ''}
          </div>
        </section>
      `);
    } else if (mode === 'customer_only') {
      blocks.push(`
        <section class="block signatures signatures-single">
          <div class="sig-column customer-acceptance-box">
            <div class="acceptance-header">
              <span class="acceptance-title">${d.kind === 'quotation' ? (bm ? 'Penerimaan & Pengesahan Pelanggan' : 'Customer Acceptance & Order Confirmation') : (bm ? 'Pengakuan Penerima' : 'Recipient Acknowledgement')}</span>
            </div>
            <p class="acceptance-sub">${d.kind === 'quotation' ? (bm ? 'Sila tandatangan dan kembalikan bahagian ini sebagai pengesahan pesanan rasmi:' : 'Please sign and return this section as formal order confirmation:') : (bm ? 'Pengakuan mengikut tujuan dokumen ini:' : 'Acknowledgement for the purpose stated in this document:')}</p>
            <div class="signature-line"></div>
            <div class="acceptance-fields">
              <p class="sig-label">${bm ? 'Nama' : 'Name'}: ${escape(clientName || '________________________')}</p>
              <p class="sig-label">${bm ? 'Jawatan' : 'Designation'}: ${escape(clientDesignation || '________________________')}</p>
              <p class="sig-label">${bm ? 'Tarikh' : 'Date'}: ________________________</p>
            </div>
          </div>
        </section>
      `);
    } else if (mode === 'both') {
      blocks.push(`
        <section class="block signatures signatures-dual">
          <div class="sig-column">
            <h2>${escape(issuerName)}</h2>
            <p class="designation">${escape(issuerDesignation)}</p>
            ${isFinalized && approvedSigImg ? `
              <div class="sig-image-box"><img src="${escape(approvedSigImg)}" alt="Signature" class="sig-image"></div>
              <div class="signature-line-drawn"></div>
            ` : `
              <div class="signature-line"></div>
            `}
            <p class="sig-label">${bm ? 'Nama' : 'Name'}: ${escape(issuerName)}</p>
            <p class="sig-label">${bm ? 'Tarikh' : 'Date'}: ________________________</p>
            ${!isFinalized && sigSettings?.issuerSignatureApproved ? `
              <p class="sig-draft-notice">${bm ? '[Tandatangan rasmi akan dicap semasa pemuktamadan]' : '[Official signature applied upon finalization]'}</p>
            ` : ''}
          </div>
          <div class="sig-column customer-acceptance-box">
            <div class="acceptance-header">
              <span class="acceptance-title">${d.kind === 'quotation' ? (bm ? 'Penerimaan Pelanggan' : 'Customer Acceptance') : (bm ? 'Pengakuan Penerima' : 'Recipient Acknowledgement')}</span>
            </div>
            <p class="acceptance-sub">${bm ? 'Tandatangan wakil diberi kuasa:' : 'Authorized client confirmation:'}</p>
            <div class="signature-line"></div>
            <p class="sig-label">${bm ? 'Nama' : 'Name'}: ${escape(clientName || '________________________')}</p>
            <p class="sig-label">${bm ? 'Jawatan' : 'Designation'}: ${escape(clientDesignation || '________________________')}</p>
            <p class="sig-label">${bm ? 'Tarikh' : 'Date'}: ________________________</p>
          </div>
        </section>
      `);
    }
  } else if (d.signatures && d.signatures.length > 0) {
    // ------------------------------------------------------------------------
    // COMPACT & READABLE SIGNATURES FOR OTHER DOCUMENTS (Agreement, NDA, etc.)
    // ------------------------------------------------------------------------
    blocks.push(`
      <section class="block signatures">
        ${d.signatures.map((label, index) => `
          <div class="sig-column">
            <h2>${index === 0 ? field(s.signatory) : escape(label)}</h2>
            <p class="designation"${index === 0 ? '' : ' aria-hidden="true"'}>${index === 0 ? field(s.signatoryDesignation) : (index === 1 ? (bm ? 'Wakil Diberi Kuasa Pelanggan' : 'Authorized Client Representative') : '&nbsp;')}</p>
            <div class="signature-line"></div>
            <p class="sig-label">${bm ? 'Nama / Name' : 'Name'}: ${index === 0 && s.signatory ? escape(s.signatory) : '____________________'}</p>
            <p class="sig-label">${['agreement', 'nda', 'dpa', 'authorization'].includes(d.kind) ? (bm ? 'Tarikh Tandatangan' : 'Date of Signing') : d.kind === 'handover' ? (bm ? 'Tarikh Serahan' : 'Date of Handover') : (bm ? 'Tarikh' : 'Date')}: ____________________</p>
          </div>
        `).join('')}
      </section>
    `);
  }

  // Refined Header Component
  const header = `
    <header>
      <div class="brand">
        ${s.logoDataUrl ? `<img alt="Jaga official logo" src="${escape(s.logoDataUrl)}">` : '<span class="missing-logo">Logo required</span>'}
        <div class="brand-text">
          <strong>${field(s.businessName)}</strong>
          <p class="brand-sub">SSM: ${field(s.ssmNumber)}</p>
          <p class="brand-type">Sole Proprietorship / Pemilikan Tunggal</p>
          ${s.contactDetailsApproved ? `<p class="brand-contacts">${field(s.email)} · ${field(s.telephone)} · ${field(s.website)}</p>` : ''}
        </div>
      </div>
      <div class="header-doc-banner">
        <div class="header-title">${escape(defaultTitle)}</div>
        <div class="reference">${escape(d.reference)}</div>
      </div>
    </header>
  `;

  // Refined Footer Component
  const footer = `
    <footer>
      <div class="footer-address">${field(s.address)}</div>
      ${s.contactDetailsApproved ? `<div class="footer-contacts">${field(s.email)} · ${field(s.telephone)} · ${field(s.website)}</div>` : ''}
      <div class="folio"></div>
    </footer>
  `;

  return `<!DOCTYPE html><html lang="${bm ? 'ms' : 'en'}"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>${escape(d.reference)}</title><style>
    * { box-sizing: border-box; }
    body { margin: 0; background: #e8eaed; color: #1e293b; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; font-size: 9pt; line-height: 1.45; }
    .page { width: 210mm; height: 297mm; background: white; position: relative; margin: 12px auto; box-shadow: 0 2px 12px #0002; overflow: hidden; }

    /* Header layout */
    header { position: absolute; top: 10mm; left: 16mm; right: 16mm; height: 35mm; display: flex; align-items: center; justify-content: space-between; border-bottom: 2pt solid #e5232e; padding-bottom: 1.5mm; overflow: hidden; }
    header .brand { display: flex; align-items: center; gap: 3.5mm; flex: 1; min-width: 0; }
    header img { width: 26mm; height: 26mm; object-fit: contain; flex-shrink: 0; }
    .brand-text strong { font-size: 13pt; font-weight: 800; letter-spacing: 0.5pt; color: #0f172a; display: block; line-height: 1.15; }
    .brand-sub { margin: 0.5mm 0 0.2mm; font-size: 7.5pt; font-weight: 700; color: #475569; }
    .brand-type { margin: 0; font-size: 7.5pt; color: #64748b; }
    .brand-contacts { margin: 0.4mm 0 0; font-size: 7pt; color: #64748b; }
    .reference { font-weight: bold; font-size: 8pt; color: #334155; margin: 0.8mm 0 0; text-align: right; }
    .header-doc-banner { text-align: right; flex-shrink: 0; margin-left: 4mm; }
    .header-title { font-size: 13pt; font-weight: 800; color: #e5232e; text-transform: uppercase; letter-spacing: 0.6pt; line-height: 1.1; }

    /* Content Body Area */
    .body { position: absolute; top: 48mm; left: 16mm; right: 16mm; height: 215mm; overflow: hidden; }

    /* Footer layout */
    footer { position: absolute; bottom: 10mm; left: 16mm; right: 16mm; height: 20mm; border-top: 0.6pt solid #cbd5e1; padding-top: 2mm; font-size: 7.5pt; line-height: 1.35; text-align: center; color: #64748b; overflow: hidden; }
    .footer-address { margin-bottom: 0.6mm; overflow-wrap: anywhere; }
    .footer-contacts { color: #475569; font-weight: 600; margin-bottom: 0.6mm; overflow-wrap: anywhere; }
    .folio { font-weight: 700; color: #0f172a; margin-top: 0.5mm; }

    /* Typographic Elements */
    h1 { font-size: 18pt; line-height: 1.2; margin: 1mm 0 2mm; color: #0f172a; }
    h2 { font-size: 10pt; line-height: 1.3; margin: 0 0 1.5mm; color: #0f172a; }
    p { margin: 0 0 2.5mm; white-space: pre-wrap; overflow-wrap: anywhere; }
    .block { margin: 0 0 3.5mm; break-inside: avoid; }
    .warning { font-size: 7.5pt; border: 1px solid #fca5a5; background: #fef2f2; color: #991b1b; padding: 2mm; border-radius: 3px; }

    /* Executive Overview Grid (Financial Docs) */
    .exec-overview-grid { display: flex; gap: 8mm; margin-bottom: 3.5mm; border-bottom: 0.5pt solid #cbd5e1; padding-bottom: 2.5mm; }
    .overview-col { flex: 1; font-size: 8pt; }
    .overview-eyebrow { font-size: 7.2pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5pt; color: #475569; margin-bottom: 1.5mm; border-bottom: 0.5pt solid #e2e8f0; padding-bottom: 0.8mm; }
    .client-card .client-name { font-size: 9.5pt; font-weight: 700; color: #0f172a; line-height: 1.25; margin-bottom: 1mm; }
    .client-meta { margin: 0.5mm 0; line-height: 1.3; }
    .meta-label { color: #64748b; font-weight: 500; }
    .meta-value { color: #0f172a; font-weight: 600; }
    .ssm-highlight { color: #0f172a; font-weight: 600; }
    .client-address { color: #334155; line-height: 1.35; margin: 1mm 0; }
    .client-contacts { color: #64748b; font-size: 7.5pt; margin-top: 1mm; }
    .meta-card .meta-table { width: 100%; border-collapse: collapse; font-size: 7.5pt; }
    .meta-table th { text-align: left; color: #64748b; font-weight: 500; padding: 0.6mm 0; width: 44%; }
    .meta-table td { text-align: right; color: #0f172a; font-weight: 600; padding: 0.6mm 0; }

    /* Status Badges - Understated Plain Text */
    .status-badge { display: inline; font-size: 7.5pt; font-weight: 700; text-transform: uppercase; color: #0f172a; }
    .badge-quote, .badge-paid, .badge-unpaid, .badge-pending { background: transparent; border: none; padding: 0; }
    .badge-paid { color: #15803d; }
    .badge-unpaid { color: #b91c1c; }
    .badge-quote { color: #0369a1; }
    .badge-pending { color: #92400e; }

    /* 4-Column Financial Table */
    .finance { width: 100%; border-collapse: collapse; table-layout: fixed; margin: 0; font-size: 8pt; }
    .finance th { background: transparent; text-align: left; font-size: 7.5pt; font-weight: 700; color: #0f172a; border-top: 1pt solid #0f172a; border-bottom: 1pt solid #0f172a; padding: 1.8mm 1.5mm; }
    .finance td { padding: 2mm 1.5mm; border-bottom: 0.5pt solid #e2e8f0; vertical-align: top; overflow-wrap: anywhere; }
    .finance .col-desc { width: 50%; }
    .finance .col-qty { width: 12%; text-align: center; }
    .finance .col-unit { width: 18%; text-align: right; }
    .finance .col-amount { width: 20%; text-align: right; font-weight: 700; color: #0f172a; }
    .finance th.col-qty { text-align: center; }
    .finance th.col-unit, .finance th.col-amount { text-align: right; }
    .item-desc-text { font-weight: 600; color: #0f172a; line-height: 1.3; }
    .category-badge { display: block; font-size: 6.8pt; color: #64748b; font-style: italic; font-weight: normal; margin-top: 0.6mm; }
    .cat-onetime, .cat-recurring, .cat-service { background: transparent; border: none; padding: 0; color: #64748b; text-transform: none; letter-spacing: normal; }

    /* Financial Summary Card */
    .finance-summary-card { display: flex; gap: 6mm; justify-content: space-between; padding: 2mm 0; background: transparent; border: none; margin-top: 2mm; }
    .summary-meta-col { flex: 1.2; font-size: 7.2pt; color: #64748b; display: flex; flex-direction: column; justify-content: center; }
    .tax-status-box { line-height: 1.35; margin-bottom: 1mm; }
    .summary-status-line { margin-top: 0.8mm; font-size: 7.2pt; color: #475569; }
    .status-pill { display: inline; font-weight: 700; font-size: 7.2pt; color: #0f172a; }
    .status-pill-paid { color: #15803d; }
    .status-pill-unpaid { color: #b91c1c; }
    .status-pill-quote { color: #0369a1; }
    .status-pill-pending { color: #92400e; }
    .summary-calc-col { flex: 0.9; min-width: 60mm; }
    .calc-line { display: flex; justify-content: space-between; font-size: 8pt; padding: 0.6mm 0; color: #334155; }
    .calc-lbl { color: #64748b; font-weight: 500; }
    .calc-val { font-weight: 600; text-align: right; }
    .calc-discount { color: #b91c1c; }
    .calc-total { border-top: 1.2pt solid #e5232e; margin-top: 1mm; padding-top: 1.2mm; font-size: 9pt; font-weight: 800; color: #0f172a; }
    .calc-total .total-number { color: #e5232e; font-size: 11pt; font-weight: 900; }

    /* Terms & Service Details (Quotations) */
    .terms-card { border: none; background: transparent; padding: 2mm 0 0; margin-top: 2.5mm; border-top: 0.5pt solid #cbd5e1; }
    .terms-card-header { font-size: 7.2pt; font-weight: 700; text-transform: uppercase; color: #475569; letter-spacing: 0.5pt; margin-bottom: 1.5mm; }
    .terms-card-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1.5mm 6mm; }
    .term-box { font-size: 7pt; line-height: 1.35; }
    .term-lbl { font-weight: 700; color: #1e293b; margin-bottom: 0.2mm; }
    .term-desc { color: #64748b; }

    /* Payment Instructions & Evidence (Invoices & Receipts) */
    .payment-instructions-card, .payment-evidence-card { border: none; background: transparent; padding: 2mm 0 0; margin-top: 2.5mm; border-top: 0.5pt solid #cbd5e1; }
    .instructions-header, .evidence-title { font-size: 7.2pt; font-weight: 700; text-transform: uppercase; color: #475569; letter-spacing: 0.5pt; margin-bottom: 1.5mm; }
    .bank-grid { display: flex; gap: 8mm; font-size: 7.5pt; }
    .bank-col { flex: 1; }
    .bank-row { margin: 0.6mm 0; line-height: 1.3; }
    .b-lbl, .ev-lbl { color: #64748b; font-weight: 500; }
    .b-val, .ev-val { color: #0f172a; font-weight: 600; }
    .acc-no { color: #0f172a; font-size: 8pt; letter-spacing: 0.3pt; font-weight: 700; }
    .ref-code { color: #0f172a; font-weight: 700; }
    .instructions-footer, .evidence-footer { font-size: 7pt; color: #64748b; border-top: 0.4pt solid #e2e8f0; padding-top: 1mm; margin-top: 1.5mm; font-style: italic; }
    .evidence-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5mm; }
    .paid-badge-pill { color: #15803d; font-weight: 700; font-size: 7.5pt; text-transform: uppercase; letter-spacing: 0.4pt; }
    .evidence-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1.2mm 6mm; font-size: 7.5pt; }

    /* Commercial Notes */
    .commercial-notes { font-size: 7.2pt; color: #475569; margin-top: 2.5mm; border-left: 1.5pt solid #cbd5e1; padding-left: 2.5mm; }
    .commercial-notes h2 { font-size: 7.8pt; font-weight: 700; color: #334155; margin-bottom: 1mm; }
    .commercial-notes p { margin-bottom: 1.2mm; line-height: 1.35; }

    /* Computer-Generated Quotation Notice (Choice A - Default) */
    .computer-generated-notice { border: none; background: transparent; border-top: 0.5pt solid #cbd5e1; padding: 2mm 0 0; margin-top: 2.5mm; font-size: 7pt; color: #64748b; }
    .cg-banner { display: block; margin-bottom: 0.6mm; line-height: 1.35; }
    .cg-badge { font-size: 6.8pt; font-weight: 700; color: #475569; letter-spacing: 0.3pt; margin-right: 1.5mm; }
    .cg-text { font-style: italic; color: #64748b; }
    .cg-instruction { color: #475569; font-size: 7pt; line-height: 1.35; margin-top: 0.8mm; }

    /* Signatures Section (Choices B, C, D) */
    .signatures { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8mm; margin-top: 2.5mm; padding-top: 1.5mm; border-top: 0.5pt solid #e2e8f0; }
    .signatures-single { grid-template-columns: 1fr; max-width: 90mm; }
    .signatures-dual { grid-template-columns: repeat(2, 1fr); }
    .sig-column h2 { font-size: 8.5pt; font-weight: 700; margin: 0 0 0.5mm; color: #0f172a; }
    .designation { font-size: 7pt; font-weight: 500; color: #64748b; margin: 0 0 1mm; }
    .signature-line { height: 10mm; border-bottom: 0.6pt solid #334155; margin-bottom: 1.5mm; }
    .signature-line-drawn { border-bottom: 0.6pt solid #334155; margin-bottom: 1.5mm; }
    .sig-image-box { height: 12mm; display: flex; align-items: flex-end; margin-bottom: 0.5mm; }
    .sig-image { max-height: 12mm; max-width: 45mm; object-fit: contain; }
    .sig-draft-notice { font-size: 6.5pt; color: #94a3b8; font-style: italic; margin-top: 0.5mm; }
    .customer-acceptance-box { background: transparent; border: none; padding: 0; }
    .acceptance-header { margin-bottom: 0.4mm; }
    .acceptance-title { font-size: 7.2pt; font-weight: 700; text-transform: uppercase; color: #0f172a; letter-spacing: 0.3pt; }
    .acceptance-sub { font-size: 6.8pt; color: #64748b; margin-bottom: 1mm; font-style: italic; }
    .acceptance-fields { margin-top: 1mm; }
    .sig-label { font-size: 7.2pt; color: #334155; margin: 0 0 0.8mm; }

    /* Non-Financial Document Styles (Legacy compatibility) */
    .intro .meta { font-size: 8.5pt; color: #64748b; margin-bottom: 3mm; }
    .recipient { border-left: 2pt solid #e5232e; padding: 2mm 3.5mm; background: #f8fafc; font-size: 8pt; }
    .recipient p { margin: 0.5mm 0; }
    .legal-identity { border-bottom: 0.5pt solid #bbb; padding-bottom: 2mm; font-size: 8pt; }
    .legal-identity p { margin-bottom: 1.5mm; }
    .registration-dates { font-size: 7.5pt; color: #64748b; }
    .writing-lines { height: 16mm; background: repeating-linear-gradient(to bottom, transparent, transparent 7.5mm, #cbd5e1 7.5mm, #cbd5e1 7.7mm); }
    .checkbox { display: inline-block; width: 3.5mm; height: 3.5mm; border: 0.8pt solid #334155; vertical-align: middle; margin-right: 1.5mm; }
    .consent { border: 0.5pt solid #cbd5e1; padding: 3mm; font-size: 8pt; background: #ffffff; border-radius: 3px; }
    .consent p:last-child { font-size: 7.5pt; color: #64748b; margin: 0; }
    .total { padding: 3mm 0; text-align: right; }

    @page { size: A4 portrait; margin: 0; }
    @media print {
      body { background: white; }
      .page { margin: 0; box-shadow: none; break-after: page; }
      .page:last-child { break-after: auto; }
      * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style></head><body>
    <template id="header">${header}</template>
    <template id="footer">${footer}</template>
    <div id="source" hidden>${blocks.join('')}</div>
    <main id="pages"></main>
    <script>
    (async function(){
      await document.fonts.ready;
      const source = document.getElementById('source'), pages = document.getElementById('pages');
      let body;
      function page(){
        const el = document.createElement('article');
        el.className = 'page';
        el.append(document.getElementById('header').content.cloneNode(true));
        body = document.createElement('div');
        body.className = 'body';
        el.append(body, document.getElementById('footer').content.cloneNode(true));
        pages.append(el);
        return body;
      }
      page();
      const financeHead = source.querySelector('thead');
      function append(block){
        if (block.dataset.table && !body.querySelector('[data-table]') && !block.querySelector('thead') && financeHead) {
          block.prepend(financeHead.cloneNode(true));
        }
        body.append(block);
        return body.scrollHeight <= body.clientHeight + 1;
      }
      for (const block of Array.from(source.children)) {
        if (append(block)) continue;
        block.remove();
        if (body.children.length) page();
        if (append(block)) continue;
        block.remove();
        // Long clauses split at paragraph boundaries, then word boundaries. Signature blocks never split.
        if (!block.classList.contains('clause')) throw Error('Document block exceeds an A4 content area');
        let heading = block.querySelector('h2');
        if (heading) body.append(heading);
        for (const paragraph of Array.from(block.querySelectorAll('p'))) {
          const words = paragraph.textContent.split(/(\\s+)/);
          let offset = 0;
          while (offset < words.length) {
            let low = 1, high = words.length - offset, best = 0;
            const part = document.createElement('p');
            body.append(part);
            while (low <= high) {
              const mid = Math.floor((low + high) / 2);
              part.textContent = words.slice(offset, offset + mid).join('');
              if (body.scrollHeight <= body.clientHeight + 1) {
                best = mid;
                low = mid + 1;
              } else {
                high = mid - 1;
              }
            }
            if (!best) {
              part.remove();
              if (!body.children.length) throw Error('Unrenderable text');
              page();
              continue;
            }
            part.textContent = words.slice(offset, offset + best).join('');
            offset += best;
            if (offset < words.length) page();
          }
        }
      }
      const all = Array.from(pages.children);
      all.forEach((el, i) => {
        el.querySelector('.folio').textContent = '${bm ? 'Halaman' : 'Page'} ' + (i + 1) + ' ${bm ? 'daripada' : 'of'} ' + all.length;
      });
      await Promise.all(Array.from(document.images).map(img => img.decode()));
      for (const el of all) {
        for (const part of [el.querySelector('header'), el.querySelector('footer')]) {
          if (part.scrollHeight > part.clientHeight + 1) {
            throw Error('Corporate details exceed the letterhead area; shorten the configured text');
          }
        }
      }
      document.documentElement.dataset.ready = 'true';
      parent.postMessage({ type: 'jaga-document-ready', pages: all.length }, '*');
      window.addEventListener('message', event => {
        if (event.source === parent && event.data === 'jaga-print') window.print();
      });
    })().catch(error => {
      document.documentElement.dataset.error = error.message;
      parent.postMessage({ type: 'jaga-document-error', error: error.message }, '*');
    });
    </script></body></html>`;
}

export function newDraft(kind: CorporateDocument['kind'], language: CorporateDocument['language']): CorporateDocument {
  return {
    kind,
    language,
    reference: `JAGA-DRAFT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    date: new Date().toISOString().slice(0, 10),
    recipient: '',
    version: '1.0',
    sections: [],
    signatures: [
      language === 'bm' ? 'Wakil Jaga yang diberi kuasa' : 'Authorized Jaga representative',
      language === 'bm' ? 'Wakil penerima / individu' : 'Recipient representative / individual'
    ]
  };
}
