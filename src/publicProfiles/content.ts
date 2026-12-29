/** Approved public BUSINESS information only. Never derive this from an account/profile. */
export const business = {
  name: 'JAGA Technologies',
  registeredName: 'JAGA TECHNOLOGIES',
  registration: '202603261151 (JM1050899-T)',
  structure: 'Sole Proprietorship / Pemilikan Tunggal',
  location: 'Sungai Petani, Kedah, Malaysia',
  website: 'https://jagamy.com',
  email: 'jagamybiz@gmail.com',
  phone: '+601171113184',
  displayPhone: '+60 11-7111 3184',
  logo: '/logo.png',
} as const;

export const founder = {
  name: 'Tharshann Rao',
  givenName: 'Tharshann',
  familyName: 'Rao',
  role: 'Founder & Proprietor',
  profession: 'Technology entrepreneur and software developer',
  introduction: 'I build practical digital tools that help businesses work better. My interests span web development, AI and digital business solutions. Through JAGA Technologies, I am focused on making essential emergency information easier to access.',
  // Populate only with an explicitly approved professional URL or photograph.
  professionalWebsite: '' as string,
  photograph: '/founder-portrait.jpg' as string,
};

export const profileMetadata = {
  '/company-profile': {
    title: 'JAGA Technologies | Company Profile',
    description: 'Emergency QR identification and workforce safety tools from JAGA Technologies, an independent Malaysian business based in Kedah.',
  },
  '/founder': {
    title: 'Tharshann Rao | Founder, JAGA Technologies',
    description: 'Connect with Tharshann Rao, Founder & Proprietor of JAGA Technologies. Business enquiries, contact card and company profile.',
  },
} as const;

export const founderUrl = `${business.website}/founder`;
export const companyUrl = `${business.website}/company-profile`;
export const whatsappUrl = `https://wa.me/${business.phone.replace(/\D/g, '')}?text=${encodeURIComponent('Hello JAGA Technologies, I would like to discuss a business enquiry.')}`;
export const enquiryUrl = `mailto:${business.email}?subject=${encodeURIComponent('JAGA business demonstration enquiry')}`;

export const solutions = [
  {
    number: '01',
    title: '24/7 App-Free Emergency QR',
    text: 'Any smartphone camera opens the authorized emergency profile in Bahasa Melayu or English, displaying blood type, allergies, medical conditions, medications, and organ donor status with zero app install required.',
  },
  {
    number: '02',
    title: 'One-Tap Emergency Contacts',
    text: 'Prioritized emergency contacts and designated site safety officers are presented with instant tap-to-call buttons so bystanders and responders can reach family or supervisors immediately.',
  },
  {
    number: '03',
    title: 'JAGA Personal (B2C Plans)',
    text: 'Individual protection with 6-Month (RM 80 incl. RM 20 registration) and 1-Year (RM 100 first year, zero registration fee) plans. Each plan includes 1 free pre-activated physical QR sticker delivered to your address, plus additional stickers from RM 5.00.',
  },
  {
    number: '04',
    title: 'JAGA Workforce (B2B Suite)',
    text: 'Employer safety platform starting from Essential (RM800/year, up to 10 workers), Professional (RM3,000/year, up to 50 workers), and Enterprise (from RM6,000/year, 50+ workers) on 12-Month Plans with RM0 setup and 2 months free. 6-Month Plans also available.',
  },
  {
    number: '05',
    title: 'PDPA Consent & Privacy Controls',
    text: 'Explicit authenticated PDPA consent, granular per-field visibility toggles, instant profile hide/unhide, and self-service sticker deactivation or account management.',
  },
  {
    number: '06',
    title: 'Physical Sticker Shop & PIN Claim',
    text: 'Cryptographically unique JGA-XXXX sticker PINs with brute-force rate limiting, B2C batch print queues, and seamless claiming for offline retail or additional RM 5.00 stickers.',
  },
];

export const b2cFeatures = [
  '6-Month Plan (RM 80) & 1-Year Plan (RM 100 first year; RM 120/yr renewal)',
  '1 free pre-activated physical QR sticker delivered with every plan',
  'Additional reflective weatherproof stickers from RM 5.00 each in the Shop',
  'Bilingual (BM / EN) 24/7 public emergency medical & contact profile',
  'Granular field visibility controls, scan logging & self-service deactivation',
  'Offline retail sticker claiming via rate-limited JGA-XXXX PIN verification',
];

export const b2bFeatures = [
  'Essential RM800/yr · Professional RM3,000/yr · Enterprise from RM6,000/yr (12-Month, RM0 setup, 2 months free; 6-Month options available)',
  'Incident & Near-Miss Register, Safety Tasks & Corrective Actions (Professional+)',
  'Site Safety Intelligence & Monthly Safety PDF Reports (Professional+)',
  'Bulk worker QR generation & A4 printable workforce helmet/ID sticker sheets',
  'Free seat swaps (RM0) & extra/replacement QR stickers at RM5 each (RM50 / 10-pack)',
  'Direct bank transfer via Quotation, 7-day Invoice & Official Receipt with 14-day renewal grace period',
];
