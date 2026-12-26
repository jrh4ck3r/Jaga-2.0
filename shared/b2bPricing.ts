export type B2BBillingCycle = '12m' | '6m';
export type B2BPlanId = 'essential' | 'professional' | 'enterprise';

export const B2B_CONTACT = {
  whatsappNumber: '601171113184',
  whatsappUrlBase: 'https://wa.me/601171113184',
  email: 'jagamybiz@gmail.com',
} as const;

export interface B2BBilingualText {
  en: string;
  bm: string;
}

export interface B2BCyclePricing {
  priceDisplay: B2BBilingualText;
  priceSubtext: B2BBilingualText;
  breakdown: B2BBilingualText;
  badge?: B2BBilingualText;
}

export interface B2BPlanConfig {
  id: B2BPlanId;
  index: string;
  name: B2BBilingualText;
  tagline: B2BBilingualText;
  allowance: B2BBilingualText;
  freeStickers: number | null;
  recommended: boolean;
  pricing: Record<B2BBillingCycle, B2BCyclePricing>;
  extraWorkerSeat: {
    rate: B2BBilingualText;
    note: B2BBilingualText;
  };
  modules: B2BBilingualText[];
}

export const B2B_PLANS: readonly B2BPlanConfig[] = [
  {
    id: 'essential',
    index: '01',
    name: { en: 'Essential', bm: 'Essential' },
    tagline: {
      en: 'Core emergency QR readiness for single-site teams',
      bm: 'Kesediaan QR kecemasan asas untuk pasukan satu tapak',
    },
    allowance: {
      en: 'Up to 10 workers, 1 site, 10 free QR stickers',
      bm: 'Sehingga 10 pekerja, 1 tapak, 10 pelekat QR percuma',
    },
    freeStickers: 10,
    recommended: false,
    pricing: {
      '12m': {
        priceDisplay: { en: 'RM800', bm: 'RM800' },
        priceSubtext: { en: '/ year', bm: '/ tahun' },
        breakdown: {
          en: 'RM0 setup, 2 months free, effective RM6.67/worker/mo',
          bm: 'Persediaan RM0, percuma 2 bulan, efektif RM6.67/pekerja/bln',
        },
        badge: { en: '2 Months Free', bm: 'Percuma 2 Bulan' },
      },
      '6m': {
        priceDisplay: { en: 'RM580', bm: 'RM580' },
        priceSubtext: { en: 'first 6 months', bm: '6 bulan pertama' },
        breakdown: {
          en: 'RM480 + RM100 one-time setup; renewal RM480 / 6 months',
          bm: 'RM480 + RM100 persediaan sekali; pembaharuan RM480 / 6 bulan',
        },
      },
    },
    extraWorkerSeat: {
      rate: { en: 'RM8 / worker / month', bm: 'RM8 / pekerja / bulan' },
      note: {
        en: 'Pro-rated to current billing cycle',
        bm: 'Diprorata mengikut kitaran bil semasa',
      },
    },
    modules: [
      { en: 'Emergency QR Identity', bm: 'Identiti QR Kecemasan' },
      { en: 'Workforce & 1-Site Registry', bm: 'Registri Pekerja & 1 Tapak' },
      { en: 'Company Dashboard', bm: 'Papan Pemuka Syarikat' },
      { en: 'Bulk QR Sheet', bm: 'Helaian QR Pukal' },
    ],
  },
  {
    id: 'professional',
    index: '02',
    name: { en: 'Professional', bm: 'Professional' },
    tagline: {
      en: 'Full incident, corrective action, and safety reporting suite',
      bm: 'Rangkaian lengkap insiden, tindakan pembetulan, dan laporan keselamatan',
    },
    allowance: {
      en: 'Up to 50 workers, multi-site, 50 free QR stickers',
      bm: 'Sehingga 50 pekerja, berbilang tapak, 50 pelekat QR percuma',
    },
    freeStickers: 50,
    recommended: true,
    pricing: {
      '12m': {
        priceDisplay: { en: 'RM3,000', bm: 'RM3,000' },
        priceSubtext: { en: '/ year', bm: '/ tahun' },
        breakdown: {
          en: 'RM0 setup, 2 months free, effective RM5.00/worker/mo',
          bm: 'Persediaan RM0, percuma 2 bulan, efektif RM5.00/pekerja/bln',
        },
        badge: { en: '2 Months Free', bm: 'Percuma 2 Bulan' },
      },
      '6m': {
        priceDisplay: { en: 'RM2,050', bm: 'RM2,050' },
        priceSubtext: { en: 'first 6 months', bm: '6 bulan pertama' },
        breakdown: {
          en: 'RM1,800 + RM250 one-time setup; renewal RM1,800 / 6 months',
          bm: 'RM1,800 + RM250 persediaan sekali; pembaharuan RM1,800 / 6 bulan',
        },
      },
    },
    extraWorkerSeat: {
      rate: { en: 'RM6 / worker / month', bm: 'RM6 / pekerja / bulan' },
      note: {
        en: 'Pro-rated to current billing cycle',
        bm: 'Diprorata mengikut kitaran bil semasa',
      },
    },
    modules: [
      { en: 'All Essential features', bm: 'Semua ciri Essential' },
      { en: 'Incident & Near-Miss Register', bm: 'Daftar Insiden & Nyaris Kemalangan' },
      { en: 'Safety Tasks & Corrective Actions', bm: 'Tugasan Keselamatan & Tindakan Pembetulan' },
      { en: 'Site Safety Intelligence', bm: 'Analitik Keselamatan Tapak' },
      { en: 'Monthly Safety PDF Reports', bm: 'Laporan Keselamatan PDF Bulanan' },
    ],
  },
  {
    id: 'enterprise',
    index: '03',
    name: { en: 'Enterprise', bm: 'Enterprise' },
    tagline: {
      en: 'Custom governance for large multi-branch operations',
      bm: 'Tadbir urus tersuai untuk operasi berbilang cawangan besar',
    },
    allowance: {
      en: '50+ workers, multi-branch',
      bm: '50+ pekerja, berbilang cawangan',
    },
    freeStickers: null,
    recommended: false,
    pricing: {
      '12m': {
        priceDisplay: { en: 'From RM6,000', bm: 'Dari RM6,000' },
        priceSubtext: { en: '/ year', bm: '/ tahun' },
        breakdown: {
          en: '~RM4.50 to RM5.00/worker/mo, custom contract',
          bm: '~RM4.50 hingga RM5.00/pekerja/bln, kontrak tersuai',
        },
      },
      '6m': {
        priceDisplay: { en: 'Custom', bm: 'Tersuai' },
        priceSubtext: { en: 'scoped by headcount', bm: 'mengikut bilangan pekerja' },
        breakdown: {
          en: 'Scoped by headcount, sites, and onboarding requirements',
          bm: 'Mengikut bilangan pekerja, tapak, dan keperluan onboarding',
        },
      },
    },
    extraWorkerSeat: {
      rate: { en: 'Custom volume rate', bm: 'Kadar volum tersuai' },
      note: {
        en: 'Contracted per branch or headcount band',
        bm: 'Mengikut kontrak cawangan atau julat pekerja',
      },
    },
    modules: [
      { en: 'All Professional features', bm: 'Semua ciri Professional' },
      { en: 'Multi-branch workspaces', bm: 'Ruang kerja berbilang cawangan' },
      { en: 'Co-branded QR stickers & PDF headers', bm: 'Pelekat QR & kepala PDF penjenamaan bersama' },
      { en: 'Dedicated onboarding & SLA', bm: 'Onboarding khusus & SLA' },
    ],
  },
] as const;

export const B2B_SHARED_TERMS: readonly {
  id: 'seat_swaps' | 'stickers' | 'billing';
  title: B2BBilingualText;
  description: B2BBilingualText;
}[] = [
  {
    id: 'seat_swaps',
    title: { en: 'Free Seat Swaps', bm: 'Pertukaran Tempat Percuma' },
    description: {
      en: "Reassign departing workers' seats to new hires at RM0 software cost.",
      bm: 'Tukar tempat pekerja yang berhenti kepada pekerja baharu pada kos perisian RM0.',
    },
  },
  {
    id: 'stickers',
    title: {
      en: 'Additional or Replacement QR Stickers',
      bm: 'Pelekat QR Tambahan atau Gantian',
    },
    description: {
      en: 'RM5 per sticker (or RM50 per 10-sticker spare pack).',
      bm: 'RM5 setiap pelekat (atau RM50 bagi pek ganti 10 pelekat).',
    },
  },
  {
    id: 'billing',
    title: {
      en: 'Direct Billing & Grace Period',
      bm: 'Pengebilan Terus & Tempoh Ehsan',
    },
    description: {
      en: 'Direct bank transfer via Quotation, Invoice (7-day term), and Official Receipt; 14-day renewal grace period keeps live emergency QR profiles active.',
      bm: 'Pindahan bank terus melalui Sebut Harga, Invois (tempoh 7 hari), dan Resit Rasmi; tempoh ehsan pembaharuan 14 hari mengekalkan profil QR kecemasan aktif.',
    },
  },
] as const;

export function getB2BWhatsAppUrl(planName?: string, cycle?: B2BBillingCycle): string {
  const cycleText = cycle === '6m' ? '6-Month Plan' : cycle === '12m' ? '12-Month Plan' : '';
  const detail = [planName, cycleText].filter(Boolean).join(' ');
  const message = detail
    ? `Hello JAGA Technologies, I would like a quotation for JAGA Workforce ${detail}.`
    : 'Hello JAGA Technologies, I would like a JAGA Workforce (B2B) quotation.';
  return `${B2B_CONTACT.whatsappUrlBase}?text=${encodeURIComponent(message)}`;
}

export function getB2BMailtoUrl(planName?: string, cycle?: B2BBillingCycle): string {
  const cycleText = cycle === '6m' ? '6-Month Plan' : cycle === '12m' ? '12-Month Plan' : '';
  const detail = [planName, cycleText].filter(Boolean).join(' ');
  const subject = detail
    ? `JAGA Workforce Quotation Enquiry: ${detail}`
    : 'JAGA Workforce Quotation Enquiry';
  return `mailto:${B2B_CONTACT.email}?subject=${encodeURIComponent(subject)}`;
}

export interface B2BAnnualEstimate {
  tierId: B2BPlanId;
  tierName: string;
  annualAmount: number;
  isFromEstimate: boolean;
  displayAmount: string;
  includedStickersLabel: B2BBilingualText;
  breakdownLabel: B2BBilingualText;
}

export function estimateB2BAnnualPlan(workers: number, sites: number): B2BAnnualEstimate {
  const safeWorkers = Math.max(1, Math.round(workers));
  const safeSites = Math.max(1, Math.round(sites));

  if (safeWorkers <= 10 && safeSites <= 1) {
    return {
      tierId: 'essential',
      tierName: 'Essential',
      annualAmount: 800,
      isFromEstimate: false,
      displayAmount: 'RM 800',
      includedStickersLabel: {
        en: '10 free QR stickers',
        bm: '10 pelekat QR percuma',
      },
      breakdownLabel: {
        en: '12-Month Plan, RM0 setup, 2 months free (RM6.67/worker/mo effective)',
        bm: 'Pelan 12 Bulan, persediaan RM0, percuma 2 bulan (efektif RM6.67/pekerja/bln)',
      },
    };
  }

  if (safeWorkers <= 50) {
    return {
      tierId: 'professional',
      tierName: 'Professional',
      annualAmount: 3000,
      isFromEstimate: false,
      displayAmount: 'RM 3,000',
      includedStickersLabel: {
        en: '50 free QR stickers',
        bm: '50 pelekat QR percuma',
      },
      breakdownLabel: {
        en: '12-Month Plan, RM0 setup, 2 months free (RM5.00/worker/mo effective)',
        bm: 'Pelan 12 Bulan, persediaan RM0, percuma 2 bulan (efektif RM5.00/pekerja/bln)',
      },
    };
  }

  const estimatedAnnual = Math.max(6000, Math.round(safeWorkers * 5 * 12));
  return {
    tierId: 'enterprise',
    tierName: 'Enterprise',
    annualAmount: estimatedAnnual,
    isFromEstimate: true,
    displayAmount: `From RM ${estimatedAnnual.toLocaleString('en-MY')}`,
    includedStickersLabel: {
      en: 'Custom sticker & branding package',
      bm: 'Pakej pelekat & penjenamaan tersuai',
    },
    breakdownLabel: {
      en: '12-Month custom contract (~RM4.50 to RM5.00/worker/mo, from RM6,000/yr)',
      bm: 'Kontrak tersuai 12 Bulan (~RM4.50 hingga RM5.00/pekerja/bln, dari RM6,000/thn)',
    },
  };
}

export interface B2BQuotationLineItemPreset {
  id: string;
  description: string;
  quantity: number;
  unitPrice: string;
}

export function buildB2BQuotationLineItems(
  tierId: B2BPlanId,
  cycle: B2BBillingCycle
): B2BQuotationLineItemPreset[] {
  if (tierId === 'essential') {
    if (cycle === '12m') {
      return [
        {
          id: 'b2b-essential-12m',
          description: 'JAGA Workforce Essential (12-Month Plan, up to 10 workers, 1 site, RM0 setup, 2 months free)',
          quantity: 1,
          unitPrice: '800.00',
        },
        {
          id: 'b2b-essential-stickers',
          description: 'Included initial physical QR stickers (10 units free with plan)',
          quantity: 10,
          unitPrice: '0.00',
        },
      ];
    }
    return [
      {
        id: 'b2b-essential-6m-base',
        description: 'JAGA Workforce Essential (6-Month Plan, up to 10 workers, 1 site; renewal RM480 / 6 months)',
        quantity: 1,
        unitPrice: '480.00',
      },
      {
        id: 'b2b-essential-6m-setup',
        description: 'One-time onboarding and setup fee (Essential 6-Month Plan)',
        quantity: 1,
        unitPrice: '100.00',
      },
      {
        id: 'b2b-essential-stickers',
        description: 'Included initial physical QR stickers (10 units free with plan)',
        quantity: 10,
        unitPrice: '0.00',
      },
    ];
  }

  if (tierId === 'professional') {
    if (cycle === '12m') {
      return [
        {
          id: 'b2b-pro-12m',
          description: 'JAGA Workforce Professional (12-Month Plan, up to 50 workers, multi-site, RM0 setup, 2 months free)',
          quantity: 1,
          unitPrice: '3000.00',
        },
        {
          id: 'b2b-pro-stickers',
          description: 'Included initial physical QR stickers (50 units free with plan)',
          quantity: 50,
          unitPrice: '0.00',
        },
      ];
    }
    return [
      {
        id: 'b2b-pro-6m-base',
        description: 'JAGA Workforce Professional (6-Month Plan, up to 50 workers, multi-site; renewal RM1,800 / 6 months)',
        quantity: 1,
        unitPrice: '1800.00',
      },
      {
        id: 'b2b-pro-6m-setup',
        description: 'One-time onboarding and setup fee (Professional 6-Month Plan)',
        quantity: 1,
        unitPrice: '250.00',
      },
      {
        id: 'b2b-pro-stickers',
        description: 'Included initial physical QR stickers (50 units free with plan)',
        quantity: 50,
        unitPrice: '0.00',
      },
    ];
  }

  // Enterprise
  return [
    {
      id: 'b2b-ent-12m',
      description:
        cycle === '12m'
          ? 'JAGA Workforce Enterprise (12-Month custom contract, 50+ workers, multi-branch, ~RM4.50 to RM5.00/worker/mo)'
          : 'JAGA Workforce Enterprise (6-Month custom scope, 50+ workers, multi-branch)',
      quantity: 1,
      unitPrice: '6000.00',
    },
  ];
}
