/** Approved public BUSINESS information only. Never derive this from an account/profile. */
export const business = {
  name: 'JAGA Technologies',
  registeredName: 'JAGA TECHNOLOGIES',
  registration: '202603261151 (JM1050899-T)',
  structure: 'Sole Proprietorship / Pemilikan Tunggal',
  location: 'Sungai Petani, Kedah, Malaysia',
  website: 'https://jagamy.com',
  email: 'business@jagamy.com',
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
  photograph: '' as string,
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
  { number: '01', title: 'Emergency QR identification', text: 'A QR link opens the emergency information made available by the profile owner, without requiring the person scanning to install an app.' },
  { number: '02', title: 'Worker emergency profiles', text: 'Structured worker profiles bring authorized medical information and emergency contacts into a practical workforce safety workflow.' },
  { number: '03', title: 'B2B administration', text: 'Organization and worker management, consent collection, review and QR assignment tools support workforce administration.' },
  { number: '04', title: 'Personal identification', text: 'JAGA Personal connects individual emergency profiles with digital QR identification and compatible physical QR stickers.' },
];
