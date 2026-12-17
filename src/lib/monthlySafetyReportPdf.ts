import type { MonthlySafetyReportSnapshot } from '../../shared/workforceIntelligence';
import type { Language } from './translations';

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateDisplay(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-MY', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

const CATEGORY_TEXT: Record<string, { en: string; bm: string }> = {
  accident_injury: { en: 'Accident / Injury', bm: 'Kemalangan / Kecederaan' },
  near_miss: { en: 'Near Miss', bm: 'Hampir Kemalangan' },
  unsafe_condition: { en: 'Unsafe Working Condition', bm: 'Keadaan Kerja Tidak Selamat' },
  equipment_hazard: { en: 'Equipment Hazard', bm: 'Bahaya Peralatan / Jentera' },
  fire_electrical: { en: 'Fire / Electrical Hazard', bm: 'Bahaya Kebakaran / Elektrik' },
  environmental: { en: 'Environmental Hazard', bm: 'Bahaya Alam Sekitar' },
  procedure_violation: { en: 'Procedure Violation', bm: 'Pelanggaran Prosedur' },
  other: { en: 'Other Safety Concern', bm: 'Isu Keselamatan Lain' },
};

const ROOT_CAUSE_TEXT: Record<string, { en: string; bm: string }> = {
  equipment_fault: { en: 'Equipment / Machinery Fault', bm: 'Kerosakan Peralatan / Jentera' },
  unsafe_condition: { en: 'Unsafe Site Condition', bm: 'Keadaan Tapak Tidak Selamat' },
  missing_ppe: { en: 'Missing / Improper PPE', bm: 'PPE Tidak Lengkap / Tidak Dipakai' },
  procedure_violation: { en: 'Procedure / SOP Violation', bm: 'Pelanggaran Prosedur / SOP' },
  training_gap: { en: 'Training / Competency Gap', bm: 'Kekurangan Latihan / Kompetensi' },
  housekeeping: { en: 'Housekeeping Issue', bm: 'Isu Kekemasan Tapak' },
  environmental: { en: 'Weather / Environmental', bm: 'Faktor Cuaca / Persekitaran' },
  other: { en: 'Other Root Cause', bm: 'Punca Lain' },
};

function labelFrom(map: Record<string, { en: string; bm: string }>, key: string | null | undefined, lang: Language): string {
  if (!key) return '—';
  return map[key]?.[lang] || key;
}

export function renderMonthlySafetyReportHtml(
  snapshot: MonthlySafetyReportSnapshot,
  lang: Language = 'en',
  originUrl = ''
): string {
  const bm = lang === 'bm';
  const m = snapshot.meta;
  const ex = snapshot.executiveSummary;
  const wr = snapshot.workforceReadiness;
  const inc = snapshot.incidentSummary;
  const capa = snapshot.correctiveActions;
  const logoSrc = originUrl ? `${originUrl.replace(/\/$/, '')}/logo.png` : '/logo.png';

  const observationsHtml = ex.keyObservations
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join('');

  const outstandingHtml = ex.outstandingHighlights
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join('');

  const categoryRowsHtml = Object.entries(inc.byCategory)
    .map(
      ([k, v]) => `
        <tr>
          <td>${escapeHtml(labelFrom(CATEGORY_TEXT, k, lang))}</td>
          <td class="num">${Number(v || 0)}</td>
        </tr>`
    )
    .join('');

  const rootCauseRowsHtml = Object.entries(inc.byRootCause)
    .map(
      ([k, v]) => `
        <tr>
          <td>${escapeHtml(labelFrom(ROOT_CAUSE_TEXT, k, lang))}</td>
          <td class="num">${Number(v || 0)}</td>
        </tr>`
    )
    .join('');

  const siteRowsHtml =
    snapshot.siteComparison.length === 0
      ? `<tr><td colspan="7" class="empty">${bm ? 'Tiada tapak dalam skop ini.' : 'No sites included in this report scope.'}</td></tr>`
      : snapshot.siteComparison
          .map(
            (s) => `
            <tr>
              <td><strong>${escapeHtml(s.siteName)}</strong><br/><span class="muted">${escapeHtml(s.siteCode)}</span></td>
              <td class="num">${s.workersCount}</td>
              <td class="num">${s.readinessPct}%</td>
              <td class="num">${s.verifiedAccidents}</td>
              <td class="num">${s.verifiedNearMisses}</td>
              <td class="num">${s.verifiedHazards}</td>
              <td class="num">${s.openActions} / <span class="${s.overdueActions > 0 ? 'danger' : 'muted'}">${s.overdueActions}</span></td>
            </tr>`
          )
          .join('');

  const recHtml = snapshot.managementRecommendations
    .map((rec) => `<li>${escapeHtml(rec)}</li>`)
    .join('');

  const reportRecordsHtml =
    snapshot.supportingRecords.reports.length === 0
      ? `<tr><td colspan="6" class="empty">${bm ? 'Tiada rekod laporan untuk bulan ini.' : 'No safety reports recorded in this period.'}</td></tr>`
      : snapshot.supportingRecords.reports
          .map(
            (r) => `
            <tr>
              <td class="mono">${escapeHtml(r.referenceCode)}</td>
              <td>${escapeHtml(formatDateDisplay(r.occurredAt))}</td>
              <td>${escapeHtml(r.siteName)}</td>
              <td>${escapeHtml(labelFrom(CATEGORY_TEXT, r.category, lang))}</td>
              <td class="upper">${escapeHtml(r.severity)}</td>
              <td class="upper">${escapeHtml(r.status)}${r.isVerified ? ' (VERIFIED)' : ''}</td>
            </tr>`
          )
          .join('');

  const actionRecordsHtml =
    snapshot.supportingRecords.actions.length === 0
      ? `<tr><td colspan="6" class="empty">${bm ? 'Tiada rekod CAPA berkaitan dalam tempoh ini.' : 'No related corrective action records in this period.'}</td></tr>`
      : snapshot.supportingRecords.actions
          .map(
            (a) => `
            <tr>
              <td class="mono">${escapeHtml(a.referenceCode)}</td>
              <td>${escapeHtml(a.title)}</td>
              <td>${escapeHtml(a.siteName)}</td>
              <td>${escapeHtml(a.assignedToName)}</td>
              <td>${escapeHtml(a.dueDate)}${a.isOverdue ? ' <span class="danger">(OVERDUE)</span>' : ''}</td>
              <td class="upper">${escapeHtml(a.status)}</td>
            </tr>`
          )
          .join('');

  return `<!DOCTYPE html>
<html lang="${bm ? 'ms' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(m.referenceCode)} — ${escapeHtml(m.organizationName)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #111827;
      background: #ffffff;
      font-size: 11px;
      line-height: 1.45;
      margin: 0;
      padding: 0;
    }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #dc2626;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .brand-left { display: flex; align-items: center; gap: 10px; }
    .brand-left img { height: 34px; width: auto; }
    .brand-title { font-size: 15px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; }
    .brand-sub { font-size: 9px; font-weight: 700; color: #dc2626; letter-spacing: 0.12em; text-transform: uppercase; }
    .meta-right { text-align: right; font-size: 10px; color: #475569; }
    .ref-badge {
      display: inline-block;
      font-family: "Courier New", monospace;
      font-weight: 700;
      font-size: 11px;
      background: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
      padding: 2px 8px;
      border-radius: 4px;
      margin-bottom: 4px;
    }
    h1 { font-size: 17px; font-weight: 800; margin: 0 0 2px; color: #0f172a; }
    .subtitle { font-size: 11px; color: #475569; margin: 0 0 12px; }
    .honest-notice {
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-left: 3px solid #d97706;
      padding: 8px 10px;
      font-size: 10px;
      color: #78350f;
      margin-bottom: 14px;
      border-radius: 4px;
    }
    .section { margin-bottom: 14px; break-inside: avoid; }
    .section-title {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #0f172a;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 3px;
      margin-bottom: 8px;
    }
    .section-code { color: #dc2626; margin-right: 4px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 8px; }
    .kpi-box {
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      border-radius: 5px;
      padding: 7px 9px;
    }
    .kpi-label { font-size: 9px; font-weight: 700; color: #64748b; text-transform: uppercase; }
    .kpi-value { font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .kpi-value.danger { color: #dc2626; }
    .kpi-value.ok { color: #059669; }
    ul { margin: 4px 0 0 16px; padding: 0; }
    li { margin-bottom: 3px; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 10px; }
    th, td { border: 1px solid #e2e8f0; padding: 5px 7px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; color: #334155; font-size: 9px; text-transform: uppercase; }
    td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
    td.empty { text-align: center; color: #64748b; font-style: italic; padding: 10px; }
    .mono { font-family: "Courier New", monospace; font-size: 9.5px; }
    .upper { text-transform: uppercase; font-size: 9px; font-weight: 700; }
    .muted { color: #64748b; font-size: 9.5px; }
    .danger { color: #dc2626; font-weight: 700; }
    .signoff { margin-top: 18px; break-inside: avoid; }
    .footer-note {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      font-size: 9px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <header class="page-header">
    <div class="brand-left">
      <img src="${escapeHtml(logoSrc)}" alt="JAGA" />
      <div>
        <div class="brand-title">JAGA WORKFORCE SAFETY</div>
        <div class="brand-sub">${bm ? 'LAPORAN KESELAMATAN BULANAN' : 'MONTHLY SAFETY MANAGEMENT REPORT'}</div>
      </div>
    </div>
    <div class="meta-right">
      <div class="ref-badge">${escapeHtml(m.referenceCode)}</div><br/>
      <strong>${escapeHtml(m.organizationName)}</strong>${m.organizationSsm ? ` (${escapeHtml(m.organizationSsm)})` : ''}<br/>
      ${bm ? 'Tempoh' : 'Period'}: <strong>${escapeHtml(ex.reportingPeriodLabel)}</strong> (${escapeHtml(m.reportMonth)})<br/>
      ${bm ? 'Skop' : 'Scope'}: ${m.scopeType === 'site' ? `${escapeHtml(m.siteName)} (${escapeHtml(m.siteCode)})` : bm ? 'Laporan Disatukan Syarikat' : 'Company Consolidated'}
    </div>
  </header>

  <h1>${escapeHtml(m.scopeType === 'site' && m.siteName ? `${m.siteName} — ${ex.reportingPeriodLabel}` : `${m.organizationName} — ${ex.reportingPeriodLabel}`)}</h1>
  <p class="subtitle">
    ${bm ? 'Dijana oleh' : 'Generated by'}: ${escapeHtml(m.generatedByName)} (${escapeHtml(m.generatedByRole)}) · ${escapeHtml(formatDateDisplay(m.generatedAt))}
  </p>

  <div class="honest-notice">
    ${escapeHtml(bm ? m.honestAnalyticsNoticeBm : m.honestAnalyticsNoticeEn)}
  </div>

  <section class="section">
    <div class="section-title"><span class="section-code">A.</span> ${bm ? 'Ringkasan Eksekutif' : 'Executive Summary'}</div>
    <div class="two-col">
      <div>
        <strong>${bm ? 'Pemerhatian Utama' : 'Key Safety Observations'}</strong>
        <ul>${observationsHtml}</ul>
      </div>
      <div>
        <strong>${bm ? 'Perkara Tertunggak Utama' : 'Main Outstanding Actions'}</strong>
        <ul>${outstandingHtml}</ul>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="section-title"><span class="section-code">B.</span> ${bm ? 'Kesediaan Tenaga Kerja' : 'Workforce Readiness'}</div>
    <div class="kpi-grid">
      <div class="kpi-box">
        <div class="kpi-label">${bm ? 'Pekerja Aktif / Berdaftar' : 'Active / Registered'}</div>
        <div class="kpi-value">${wr.activeWorkers} / ${wr.registeredWorkers}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${bm ? 'Pelekat QR Aktif' : 'Activated QR Stickers'}</div>
        <div class="kpi-value">${wr.qrActivatedCount} (${wr.qrCoveragePct}%)</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${bm ? 'Kesediaan Kecemasan' : 'Emergency Readiness'}</div>
        <div class="kpi-value ok">${wr.readinessPct}%</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${bm ? 'Tapak Diliputi' : 'Sites Covered'}</div>
        <div class="kpi-value">${ex.sitesCoveredCount} / ${ex.totalSitesCount}</div>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="section-title"><span class="section-code">C.</span> ${bm ? 'Ringkasan Insiden & Bahaya (Disahkan Sahaja)' : 'Incident Summary (Verified Only in Classification)'}</div>
    <div class="kpi-grid">
      <div class="kpi-box">
        <div class="kpi-label">${bm ? 'Jumlah Dihantar' : 'Submitted in Period'}</div>
        <div class="kpi-value">${inc.totalSubmitted}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${bm ? 'Disahkan (Jumlah)' : 'Verified Total'}</div>
        <div class="kpi-value">${inc.verifiedTotal}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${bm ? 'Kemalangan / Hampir / Bahaya' : 'Accidents / Near Miss / Hazards'}</div>
        <div class="kpi-value">${inc.verifiedAccidents} / ${inc.verifiedNearMisses} / ${inc.verifiedHazards}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${bm ? 'Menunggu Semakan / Ditolak' : 'Pending Review / Rejected'}</div>
        <div class="kpi-value">${inc.pendingReviewCount} / ${inc.rejectedCount}</div>
      </div>
    </div>
    <div class="two-col">
      <table>
        <thead><tr><th>${bm ? 'Kategori Disahkan' : 'Verified Category'}</th><th class="num">${bm ? 'Bil.' : 'Count'}</th></tr></thead>
        <tbody>${categoryRowsHtml}</tbody>
      </table>
      <table>
        <thead><tr><th>${bm ? 'Punca Utama Disahkan' : 'Verified Root Cause'}</th><th class="num">${bm ? 'Bil.' : 'Count'}</th></tr></thead>
        <tbody>${rootCauseRowsHtml}</tbody>
      </table>
    </div>
  </section>

  <section class="section">
    <div class="section-title"><span class="section-code">D.</span> ${bm ? 'Tindakan Pembetulan (CAPA)' : 'Corrective Actions (CAPA)'}</div>
    <div class="kpi-grid">
      <div class="kpi-box">
        <div class="kpi-label">${bm ? 'Dicipta / Selesai (Tempoh)' : 'Created / Completed (Period)'}</div>
        <div class="kpi-value">${capa.createdInPeriod} / ${capa.completedInPeriod}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${bm ? 'Tindakan Terbuka' : 'Currently Open'}</div>
        <div class="kpi-value">${capa.openTotal}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${bm ? 'Lewat Tempoh / Kritikal' : 'Overdue / Unresolved Critical'}</div>
        <div class="kpi-value ${capa.overdueTotal > 0 ? 'danger' : ''}">${capa.overdueTotal} / ${capa.unresolvedCriticalCount}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${bm ? 'Purata Hari Penutupan' : 'Avg. Time to Closure'}</div>
        <div class="kpi-value">${capa.avgClosureDays !== null ? `${capa.avgClosureDays} d` : 'N/A'}</div>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="section-title"><span class="section-code">E.</span> ${bm ? 'Perbandingan Tapak' : 'Site Comparison'}</div>
    <table>
      <thead>
        <tr>
          <th>${bm ? 'Tapak Projek' : 'Site'}</th>
          <th class="num">${bm ? 'Pekerja' : 'Workers'}</th>
          <th class="num">${bm ? 'Kesediaan' : 'Readiness'}</th>
          <th class="num">${bm ? 'Kemalangan' : 'Accidents'}</th>
          <th class="num">${bm ? 'Hampir' : 'Near Miss'}</th>
          <th class="num">${bm ? 'Bahaya' : 'Hazards'}</th>
          <th class="num">${bm ? 'CAPA Terbuka / Lewat' : 'Open / Overdue CAPA'}</th>
        </tr>
      </thead>
      <tbody>${siteRowsHtml}</tbody>
    </table>
  </section>

  <section class="section">
    <div class="section-title"><span class="section-code">F.</span> ${bm ? 'Cadangan Pengurusan' : 'Management Recommendations'}</div>
    <ul>${recHtml}</ul>
  </section>

  <section class="section">
    <div class="section-title"><span class="section-code">G.</span> ${bm ? 'Rekod Sokongan' : 'Supporting Records'}</div>
    <table>
      <thead>
        <tr>
          <th>${bm ? 'Rujukan Laporan' : 'Report Ref'}</th>
          <th>${bm ? 'Tarikh' : 'Occurred'}</th>
          <th>${bm ? 'Tapak' : 'Site'}</th>
          <th>${bm ? 'Kategori' : 'Category'}</th>
          <th>${bm ? 'Tahap' : 'Severity'}</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>${reportRecordsHtml}</tbody>
    </table>
    <table style="margin-top: 8px;">
      <thead>
        <tr>
          <th>${bm ? 'Rujukan CAPA' : 'Action Ref'}</th>
          <th>${bm ? 'Tindakan' : 'Action Title'}</th>
          <th>${bm ? 'Tapak' : 'Site'}</th>
          <th>${bm ? 'Ditugaskan Kepada' : 'Assigned To'}</th>
          <th>${bm ? 'Tarikh Akhir' : 'Due Date'}</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>${actionRecordsHtml}</tbody>
    </table>
  </section>

  <section class="signoff">
    <div class="section-title">${bm ? 'Pengesahan Semakan Pengurusan' : 'Management Review Sign-Off'}</div>
    <table>
      <thead>
        <tr>
          <th>${bm ? 'Disediakan Oleh' : 'Prepared By'}</th>
          <th>${bm ? 'Disemak Oleh (Pengurus / Pemilik)' : 'Reviewed By (Manager / Owner)'}</th>
          <th>${bm ? 'Tarikh Semakan' : 'Date'}</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="height: 36px;">${escapeHtml(m.generatedByName)} (${escapeHtml(m.generatedByRole)})</td>
          <td></td>
          <td></td>
        </tr>
      </tbody>
    </table>
  </section>

  <footer class="footer-note">
    <span>JAGA Technologies · 202603261151 (JM1050899-T) · PDPA-Safe Non-Medical Operational Report</span>
    <span>${escapeHtml(m.referenceCode)}</span>
  </footer>
</body>
</html>`;
}

export function openMonthlySafetyReportPrintWindow(
  snapshot: MonthlySafetyReportSnapshot,
  lang: Language = 'en'
): boolean {
  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const html = renderMonthlySafetyReportHtml(snapshot, lang, originUrl);
  const win = window.open('', '_blank', 'width=960,height=800');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => {
    try {
      win.print();
    } catch {
      // User can trigger Ctrl+P from open print preview window
    }
  }, 350);
  return true;
}
