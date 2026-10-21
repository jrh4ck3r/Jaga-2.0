import type { CorporateDocument, CorporateSettings, DocumentSection } from './corporateDocuments.js';
import { verifiedJagaCorporateSettings } from './jagaCorporateDefaults.js';

export interface ServiceOverviewInput {
  reference: string;
  date: string;
  recipient: string;
  organizationName?: string;
  organizationSsm?: string;
  organizationAddress?: string;
  representativeName?: string;
  representativeTitle?: string;
  worksiteName?: string;
  language?: 'en' | 'bm';
  recurringWorkerRate?: string;
  stickerUnitPrice?: string;
  supportContact?: string;
  customSections?: DocumentSection[];
}

export function buildServiceOverviewDocument(
  input: ServiceOverviewInput,
  settings: CorporateSettings = verifiedJagaCorporateSettings
): CorporateDocument {
  const bm = input.language === 'bm';
  const workerRate = input.recurringWorkerRate || '3.99';
  const stickerRate = input.stickerUnitPrice || '5.00';
  const support = input.supportContact || settings.email || 'support@jagamy.com';
  const site = input.worksiteName || 'Designated operational facilities & worksites';
  const org = input.organizationName || input.recipient.split('\n')[0] || 'Client Organization';

  const enSections: DocumentSection[] = [
    {
      heading: 'Executive Summary and Mission',
      paragraphs: [
        `Jaga Workforce is an enterprise emergency identity and workforce safety platform developed by ${settings.businessName} (SSM ${settings.ssmNumber || '202603261151 (JM1050899-T)'}). Designed specifically for Malaysian worksites, industrial environments, and distributed operational teams, Jaga bridges the critical minutes between a workplace incident and professional emergency care by providing immediate, secure access to worker emergency information via scannable QR technology.`,
        `This overview outlines the operational architecture, emergency response workflows, data governance frameworks, and deployment methodology established for ${org}${input.organizationSsm ? ` (SSM: ${input.organizationSsm})` : ''} across ${site}.`
      ]

    },
    {
      heading: 'Core Platform Architecture',
      paragraphs: [
        'Physical Safety QR Identification: Weather-resistant, UV-protected, and industrial-grade QR stickers engineered for helmets, safety vests, and ID badges. Each sticker links to an authenticated, isolated digital profile.',
        'Emergency Medical Profiles: Encrypted storage of voluntary worker medical particulars, including blood type, critical allergies, chronic conditions, and required emergency medication, paired with nominated emergency contacts.',
        'Employer Safety Roster: Centralized administrative dashboard allowing safety managers to verify onboarding compliance, assign worksite safety officers, manage field data collections, and maintain audit-ready safety records.'
      ]
    },
    {
      heading: 'Emergency Response and Public QR Access Workflow',
      paragraphs: [
        'Immediate Rescuer Access: In an emergency, any rescuer, colleague, or bystander can scan the worker physical QR code using any standard smartphone camera. No proprietary app installation, account creation, or login is required.',
        'Authorized Profile Presentation: The public emergency screen immediately displays authorized emergency data, pre-selected voluntary medical notes, and primary next-of-kin contacts with single-tap emergency calling.',
        'Supplementary Incident Notification: Upon a verified scan event, automated notification alerts can be transmitted to the organization nominated safety officer and registered emergency contacts, providing immediate awareness of incident occurrence. Jaga is a supplementary emergency tool and does not replace emergency 999 response.'
      ]
    },
    {
      heading: 'Data Privacy and PDPA 2010 Compliance',
      paragraphs: [
        'Full Statutory Compliance: Processing adheres strictly to the Malaysian Personal Data Protection Act 2010 (Act 709) and the 2024 Amendments. Medical data is categorized as sensitive personal data and is collected only upon explicit, uncoerced individual consent.',
        'Strict Access Segregation: Private account credentials, authentication tokens, system passwords, and physical sticker PINs are never exposed in public QR payloads. Public access is restricted exclusively to pre-authorized emergency response fields.',
        'Worker Rights and Consent Lifecycle: Enrolled workers retain the right to inspect, update, or withdraw their emergency profile at any time through their organization administrator or directly via Jaga privacy channels.'
      ]
    },
    {
      heading: 'Three-Stage Deployment Methodology',
      paragraphs: [
        'Stage 1 - Workforce Roster Setup: Digital bulk import or secure mobile field collection of worker identification, nominated emergency contacts, and voluntary medical declarations.',
        'Stage 2 - Verification and Consent Audit: Administrative review of submitted records, ensuring valid identity verification and explicit sensitive-data consent confirmation before profile activation.',
        'Stage 3 - Physical QR Sticker Linking and Handover: Pairing scannable physical QR stickers to verified profiles, physical sticker distribution, and issuance of formal Handover and Acceptance certificates.'
      ]
    },
    {
      heading: 'Commercial Terms and Support Commitments',
      paragraphs: [
        `Dynamic Subscription Model: RM ${workerRate} per active enrolled worker per month, billed according to agreed monthly billing cutoff snapshots. No rigid multi-year minimum headcount commitments.`,
        `Physical Sticker Units: RM ${stickerRate} per unit (one-off purchase, including QR generation, durable printing, and linking capability).`,
        `Enterprise Support: Direct business support via ${support} and telephone ${settings.telephone || '+601171113184'} during standard business hours (Monday to Friday, 9:00 AM to 6:00 PM MYT). Emergency profile availability is maintained 24/7/365 on secure cloud infrastructure.`
      ]
    }
  ];

  const bmSections: DocumentSection[] = [
    {
      heading: 'Ringkasan Eksekutif dan Misi',
      paragraphs: [
        `Jaga Workforce ialah platform keselamatan identiti kecemasan tenaga kerja yang dibangunkan oleh ${settings.businessName} (SSM ${settings.ssmNumber || '202603261151 (JM1050899-T)'}). Direka khusus untuk tapak kerja, persekitaran industri, dan pasukan operasi di Malaysia, Jaga menghubungkan minit-minit kritikal antara insiden di tempat kerja dan rawatan perubatan profesional melalui akses pantas dan selamat kepada maklumat kecemasan pekerja menggunakan teknologi kod QR.`,
        `Gambaran keseluruhan ini menerangkan seni bina operasi, aliran tindak balas kecemasan, tadbir urus data, dan kaedah pelaksanaan yang disediakan untuk ${org}${input.organizationSsm ? ` (SSM: ${input.organizationSsm})` : ''} di ${site}.`
      ]

    },
    {
      heading: 'Seni Bina Teras Platform',
      paragraphs: [
        'Pengecaman QR Fizikal: Pelekat QR berkualiti industri yang tahan cuaca dan sinaran UV untuk topi keledar, ves keselamatan, dan kad ID. Setiap pelekat dipautkan ke profil digital yang terpencil dan selamat.',
        'Profil Perubatan Kecemasan: Penyimpanan data perubatan sukarela termasuk kumpulan darah, alahan kritikal, keadaan kesihatan kronik, dan ubat kecemasan bersama maklumat kontak kecemasan yang dinamakan.',
        'Pengurusan Roster Majikan: Papan pemuka pentadbiran berpusat yang membolehkan pengurus keselamatan memantau pematuhan pendaftaran, menetapkan pegawai keselamatan tapak, dan mengurus rekod keselamatan yang sedia diaudit.'
      ]
    },
    {
      heading: 'Aliran Tindak Balas Kecemasan dan Imbasan QR Awam',
      paragraphs: [
        'Akses Segera Penyelamat: Semasa kecemasan, sesiapa sahaja boleh mengimbas kod QR fizikal pekerja menggunakan kamera telefon pintar standard tanpa memerlukan pemasangan aplikasi khas atau log masuk akaun.',
        'Paparan Profil Yang Dibenarkan: Skrin kecemasan awam memaparkan data kecemasan yang telah dibenarkan serta nombor kontak waris terdekat dengan fungsi panggilan kecemasan satu sentuhan.',
        'Pemberitahuan Insiden Tambahan: Apabila imbasan disahkan, amaran automatik boleh dihantar kepada pegawai keselamatan dan kontak kecemasan yang didaftarkan. Jaga ialah alat sokongan dan tidak menggantikan perkhidmatan kecemasan 999.'
      ]
    },
    {
      heading: 'Privasi Data dan Pematuhan Akta 709 (APDP 2010)',
      paragraphs: [
        'Pematuhan Penuh Undang-Undang: Pemprosesan mematuhi Akta Perlindungan Data Peribadi 2010 (Akta 709) dan Pindaan 2024. Data kesihatan diklasifikasikan sebagai data peribadi sensitif dan hanya dikumpul dengan persetujuan nyata individu.',
        'Pengasingan Akses Yang Ketat: Kredensial akaun peribadi, token pengesahan, dan PIN pelekat tidak pernah didedahkan pada paparan QR awam. Akses awam terhad kepada medan kecemasan yang diluluskan sahaja.',
        'Hak Pekerja dan Hayat Persetujuan: Pekerja berhak menyemak, mengemas kini, atau menarik balik maklumat kecemasan mereka pada bila-bila masa melalui pentadbir majikan atau saluran privasi Jaga.'
      ]
    },
    {
      heading: 'Metodologi Pelaksanaan Tiga Peringkat',
      paragraphs: [
        'Peringkat 1 - Penyediaan Roster Pekerja: Import pukal digital atau pengumpulan data di tapak kerja bagi butiran pengenalan pekerja, kontak kecemasan, dan deklarasi perubatan sukarela.',
        'Peringkat 2 - Pengesahan dan Audit Persetujuan: Semakan pentadbiran untuk memastikan pengesahan identiti dan persetujuan data sensitif yang sah sebelum pengaktifan profil.',
        'Peringkat 3 - Pemautan Pelekat QR dan Serahan: Memadankan pelekat fizikal QR ke profil yang disahkan, pengedaran pelekat, dan pengeluaran Sijil Serahan dan Penerimaan rasmi.'
      ]
    },
    {
      heading: 'Model Komersial dan Komitmen Sokongan',
      paragraphs: [
        `Model Langganan Dinamik: RM ${workerRate} setiap pekerja aktif sebulan, dibilkan mengikut kiraan snapshot bulanan yang dipersetujui. Tiada komitmen minimum jangka panjang yang mengikat.`,
        `Pelekat Fizikal QR: RM ${stickerRate} seunit (pembelian sekali sahaja, merangkumi penjanaan QR, cetakan tahan lasak, dan keupayaan pemautan).`,
        `Sokongan Perusahaan: Sokongan perniagaan melalui emel ${support} dan telefon ${settings.telephone || '+601171113184'} pada waktu bekerja standard. Ketersediaan profil kecemasan dipantau 24/7/365 pada infrastruktur awan yang selamat.`
      ]
    }
  ];

  const sections = input.customSections && input.customSections.length > 0
    ? input.customSections
    : (bm ? bmSections : enSections);

  return {
    kind: 'letter',
    language: bm ? 'bm' : 'en',
    title: bm ? 'Gambaran Keseluruhan Perkhidmatan B2B' : 'B2B Service Overview',
    reference: input.reference || `JAGA-OVR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    date: input.date || new Date().toISOString().slice(0, 10),
    recipient: input.recipient || [
      input.organizationName,
      input.organizationSsm && `SSM / Registration: ${input.organizationSsm}`,
      input.organizationAddress,
      input.representativeName && `Attn: ${input.representativeName}${input.representativeTitle ? ` (${input.representativeTitle})` : ''}`,
    ].filter(Boolean).join('\n'),
    version: '1.0.0',
    sections,
    signatures: [
      settings.signatory || 'THARSHANN RAO A/L NAGESRAW',
      input.representativeName || 'Authorized Organization Representative'
    ]
  };
}
