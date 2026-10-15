import { customerDocumentText } from '../../shared/documentPresentation.js';
import { CorporateDocument, CorporateSettings, DocumentSnapshot, documentTitles, missingCorporateFields, normalizeCorporateSettings } from '../../shared/corporateDocuments.js';

const escape = (value: unknown) => customerDocumentText(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export async function officialLogoDataUrl(): Promise<string> {
  const response = await fetch('/logo.png');
  if (!response.ok) throw new Error('Official logo could not be loaded');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(blob);
  });
}

/** Shared A4 renderer for every corporate document. Data is escaped; no customer HTML executes. */
export function renderCorporateDocument(snapshot: DocumentSnapshot): string {
  const { document: d } = snapshot;
  const s = normalizeCorporateSettings(snapshot.settings);
  const bm = d.language === 'bm';
  const title = d.title || documentTitles[d.kind][bm ? 1 : 0];
  const incomplete = missingCorporateFields(s);
  const field = (value: string) => escape(value || (bm ? 'Belum dikonfigurasi' : 'Not configured'));
  const blocks: string[] = [];
  // Workflow state stays in snapshot/admin metadata, never on customer printouts.
  // Existing retained renderedHtml remains immutable and is not rewritten here.
  blocks.push(`<section class="block intro"><h1>${escape(title)}</h1><div class="meta">${escape(d.date)} · ${bm ? 'Versi' : 'Version'} ${escape(d.version)}</div><div class="recipient"><b>${bm ? 'Organisasi / penerima' : 'Organization / recipient'}</b><p>${escape(d.recipient)}</p></div></section>`);
  if (incomplete.length) blocks.push(`<p class="block warning">${bm ? 'Tetapan korporat tidak lengkap' : 'Corporate settings incomplete'}: ${escape(incomplete.join(', '))}. ${bm ? 'Tidak boleh dikeluarkan sebagai dokumen rasmi.' : 'Not approved for official issuance.'}</p>`);
  if (['agreement', 'nda', 'dpa'].includes(d.kind)) {
    const party = bm ? `${s.proprietorName} yang menjalankan perniagaan sebagai ${s.businessName}` : `${s.proprietorName} carrying on business as ${s.businessName}`;
    blocks.push(`<section class="block legal-identity"><h2>${bm ? 'Pihak yang berkontrak' : 'Contracting party'}</h2><p>${escape(party)}</p><p>Sole Proprietorship / Pemilikan Tunggal · SSM: ${field(s.ssmNumber)}</p><p class="registration-dates">${bm ? 'Mula perniagaan' : 'Commenced'}: ${field(s.commencementDate)} · ${bm ? 'Didaftarkan' : 'Registered'}: ${field(s.registrationDate)}<br>${bm ? 'Tamat pendaftaran' : 'Registration expiry'}: ${field(s.registrationExpiry)}</p></section>`);
  }
  d.sections.forEach((section, index) => {
    blocks.push(`<section class="block clause"><h2>${index + 1}. ${escape(section.heading)}</h2>${section.paragraphs.map(p => `<p>${escape(p)}</p>`).join('')}</section>`);
  });
  if (d.kind === 'worker_form' && !d.legal) {
    const labels = bm ? ['Nama penuh', 'Organisasi / tapak', 'Alamat', 'Nombor telefon', 'Maklumat kecemasan (sukarela)', 'Nama & telefon kontak kecemasan'] : ['Full name', 'Organization / site', 'Address', 'Telephone', 'Emergency information (voluntary)', 'Emergency contact name & telephone'];
    labels.forEach(label => blocks.push(`<section class="block writing"><h2>${label}</h2><div class="writing-lines"></div></section>`));
  }
  if ((d.kind === 'consent' || d.kind === 'worker_form') && !d.legal) blocks.push(`<section class="block consent"><h2>${bm ? 'Persetujuan nyata' : 'Explicit consent'}</h2><p><span class="checkbox"></span> ${bm ? 'Saya telah membaca notis privasi yang dilampirkan dan memilih untuk memberikan persetujuan seperti yang dinyatakan di dalamnya.' : 'I have read the attached privacy notice and choose to provide consent as described in that notice.'}</p><p>${bm ? 'Kotak ini mesti ditandakan sendiri. Borang kosong ini tidak merekodkan persetujuan.' : 'This box must be selected by the individual. This blank form does not record consent.'}</p></section>`);
  if (d.financialRows?.length) {
    const head = `<thead><tr><th>${bm ? 'Perkara' : 'Description'}</th><th>${bm ? 'Kuantiti' : 'Quantity'}</th><th>${bm ? 'Jumlah (RM)' : 'Amount (RM)'}</th></tr></thead>`;
    d.financialRows.forEach((r, i) => blocks.push(`<table class="block finance" data-table="finance" data-first="${i === 0}">${i === 0 ? head : ''}<tbody><tr><td>${escape(r.description)}</td><td>${r.quantity}</td><td>${r.amount.toFixed(2)}</td></tr></tbody></table>`));
    blocks.push(`<section class="block total"><strong>${bm ? 'Jumlah' : 'Total'}: RM ${(d.total ?? d.financialRows.reduce((n, r) => n + r.amount, 0)).toFixed(2)}</strong><p>${bm ? 'Status pembayaran' : 'Payment status'}: ${escape(d.paymentStatus ?? 'not_applicable')}</p></section>`);
  }
  if (d.signatures.length) blocks.push(`<section class="block signatures">${d.signatures.map((label, index) => `<div><h2>${index === 0 ? field(s.signatory) : escape(label)}</h2><p class="designation"${index === 0 ? '' : ' aria-hidden="true"'}>${index === 0 ? field(s.signatoryDesignation) : '&nbsp;'}</p><div class="signature-line"></div><p>${bm ? 'Nama / Name' : 'Name'}: ${index === 0 && s.signatory ? escape(s.signatory) : '____________________'}</p><p>${['agreement', 'nda', 'dpa', 'authorization'].includes(d.kind) ? (bm ? 'Tarikh Tandatangan' : 'Date of Signing') : d.kind === 'handover' ? (bm ? 'Tarikh Serahan' : 'Date of Handover') : (bm ? 'Tarikh' : 'Date')}: ____________________</p></div>`).join('')}</section>`);
  const header = `<header>${s.logoDataUrl ? `<img alt="Jaga official logo" src="${escape(s.logoDataUrl)}">` : '<span class="missing-logo">Logo required</span>'}<div class="brand"><strong>${field(s.businessName)}</strong><p>SSM: ${field(s.ssmNumber)}</p><p>Sole Proprietorship / Pemilikan Tunggal</p><p class="reference">${escape(d.reference)}</p></div></header>`;
  const footer = `<footer><div>${field(s.address)}</div>${s.contactDetailsApproved ? `<div>${field(s.email)} · ${field(s.telephone)} · ${field(s.website)}</div>` : ''}<div class="folio"></div></footer>`;
  return `<!DOCTYPE html><html lang="${bm ? 'ms' : 'en'}"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>${escape(d.reference)}</title><style>
    *{box-sizing:border-box}body{margin:0;background:#e8eaed;color:#25262a;font-family:Arial,"Noto Sans","Segoe UI",sans-serif;font-size:10.5pt;line-height:1.5}
    .page{width:210mm;height:297mm;background:white;position:relative;margin:12px auto;box-shadow:0 2px 12px #0002;overflow:hidden}
    header{position:absolute;top:12mm;left:16mm;right:16mm;height:34mm;display:flex;align-items:center;gap:5mm;border-bottom:1.2pt solid #e5232e;padding-bottom:3mm}
    header img{width:32mm;height:32mm;object-fit:contain;flex-shrink:0}.brand{flex:1;min-width:0}.brand strong{font-size:16pt;letter-spacing:.7pt}.brand p{margin:1mm 0;font-size:8.5pt}.reference{font-weight:bold;overflow-wrap:anywhere}
    .body{position:absolute;top:53mm;left:16mm;right:16mm;height:208mm;overflow:hidden}
    footer{position:absolute;bottom:11mm;left:16mm;right:16mm;height:20mm;border-top:.5pt solid #929292;padding-top:2mm;font-size:7.5pt;line-height:1.4;text-align:center;overflow-wrap:anywhere}
    h1{font-size:23pt;line-height:1.15;margin:2mm 0 3mm}h2{font-size:11pt;line-height:1.35;margin:0 0 2mm}p{margin:0 0 3mm;white-space:pre-wrap;overflow-wrap:anywhere}
    .block{margin:0 0 5mm;break-inside:avoid}.eyebrow{font-size:8pt;letter-spacing:1pt;color:#7b2028;font-weight:bold}.meta{font-size:9pt;color:#555;margin-bottom:5mm}.recipient{border-left:2pt solid #e5232e;padding:2mm 4mm;background:#f6f6f6}.recipient p{margin:1mm 0}.warning{font-size:8pt;border:1px solid #999;padding:3mm}
    .legal-identity{border-bottom:.5pt solid #bbb;padding-bottom:3mm}.legal-identity p{margin-bottom:2mm}.registration-dates{font-size:8.5pt}.designation{font-weight:bold;color:#444}
    .finance{width:100%;border-collapse:collapse;table-layout:fixed;margin:0}.finance th{background:#f1f1f1;text-align:left;font-size:9pt;border-bottom:1pt solid #333}.finance td,.finance th{padding:3mm 2mm;overflow-wrap:anywhere}.finance td{border-bottom:.5pt solid #bbb}.finance th:first-child,.finance td:first-child{width:66%}.finance td:not(:first-child),.finance th:not(:first-child){text-align:right}.total{padding:5mm 0;text-align:right}.total p{font-size:9pt;margin-top:2mm}
    .signatures{display:grid;grid-template-columns:repeat(2,1fr);gap:8mm;margin-top:5mm}.signature-line{height:20mm;border-bottom:.7pt solid #333;margin-bottom:3mm}.signatures p{font-size:9pt}.writing-lines{height:20mm;background:repeating-linear-gradient(to bottom,transparent,transparent 9mm,#aaa 9mm,#aaa 9.2mm)}.checkbox{display:inline-block;width:4mm;height:4mm;border:1pt solid #333;vertical-align:middle;margin-right:2mm}.consent{border:.5pt solid #999;padding:4mm}.consent p:last-child{font-size:8pt;margin:0}
    @page{size:A4 portrait;margin:0}@media print{body{background:white}.page{margin:0;box-shadow:none;break-after:page}.page:last-child{break-after:auto}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
    </style></head><body><template id="header">${header}</template><template id="footer">${footer}</template><div id="source" hidden>${blocks.join('')}</div><main id="pages"></main><script>
    (async function(){
      await document.fonts.ready;
      const source=document.getElementById('source'),pages=document.getElementById('pages');let body;
      function page(){const el=document.createElement('article');el.className='page';el.append(document.getElementById('header').content.cloneNode(true));body=document.createElement('div');body.className='body';el.append(body,document.getElementById('footer').content.cloneNode(true));pages.append(el);return body;}
      page();
      const financeHead=source.querySelector('thead');
      function append(block){if(block.dataset.table && !body.querySelector('[data-table]')&&!block.querySelector('thead')&&financeHead)block.prepend(financeHead.cloneNode(true));body.append(block);return body.scrollHeight<=body.clientHeight+1;}
      for(const block of Array.from(source.children)){
        if(append(block))continue;block.remove();if(body.children.length)page();
        if(append(block))continue;block.remove();
        // Long clauses split at paragraph boundaries, then word boundaries. Signature blocks never split.
        if(!block.classList.contains('clause'))throw Error('Document block exceeds an A4 content area');
        let heading=block.querySelector('h2');if(heading)body.append(heading);
        for(const paragraph of Array.from(block.querySelectorAll('p'))){
          const words=paragraph.textContent.split(/(\\s+)/);let offset=0;
          while(offset<words.length){let low=1,high=words.length-offset,best=0;const part=document.createElement('p');body.append(part);
            while(low<=high){const mid=Math.floor((low+high)/2);part.textContent=words.slice(offset,offset+mid).join('');if(body.scrollHeight<=body.clientHeight+1){best=mid;low=mid+1}else high=mid-1;}
            if(!best){part.remove();if(!body.children.length)throw Error('Unrenderable text');page();continue;}
            part.textContent=words.slice(offset,offset+best).join('');offset+=best;if(offset<words.length)page();
          }
        }
      }
      const all=Array.from(pages.children);all.forEach((el,i)=>el.querySelector('.folio').textContent='${bm ? 'Halaman' : 'Page'} '+(i+1)+' ${bm ? 'daripada' : 'of'} '+all.length);
      await Promise.all(Array.from(document.images).map(img=>img.decode()));
      for(const el of all){for(const part of [el.querySelector('header'),el.querySelector('footer')]){if(part.scrollHeight>part.clientHeight+1)throw Error('Corporate details exceed the letterhead area; shorten the configured text');}}
      document.documentElement.dataset.ready='true';parent.postMessage({type:'jaga-document-ready',pages:all.length},'*');
      window.addEventListener('message',event=>{if(event.source===parent&&event.data==='jaga-print')window.print()});
    })().catch(error=>{document.documentElement.dataset.error=error.message;parent.postMessage({type:'jaga-document-error',error:error.message},'*')});
    </script></body></html>`;
}

export function newDraft(kind: CorporateDocument['kind'], language: CorporateDocument['language']): CorporateDocument {
  return { kind, language, reference: `JAGA-DRAFT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, date: new Date().toISOString().slice(0, 10),
    recipient: '', version: '1.0', sections: [], signatures: [language === 'bm' ? 'Wakil Jaga yang diberi kuasa' : 'Authorized Jaga representative', language === 'bm' ? 'Wakil penerima / individu' : 'Recipient representative / individual'] };
}
