import React from 'react';
import { ArrowLeft, Globe, Scale, Shield, AlertTriangle, FileText, CheckCircle2, Mail, CreditCard, Tag } from 'lucide-react';
import { Language } from '../lib/translations';

interface TermsOfServiceProps {
  lang: Language;
  onToggleLanguage: () => void;
  onBack: () => void;
}

export const TermsOfService: React.FC<TermsOfServiceProps> = ({
  lang,
  onToggleLanguage,
  onBack
}) => {
  const isBm = lang === 'bm';

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6">
      {/* Top Controls */}
      <div className="flex justify-between items-center mb-8">
        <button
          onClick={onBack}
          className="text-xs text-white/80 hover:text-white flex items-center gap-2 liquid-glass-pill px-4 py-2.5 rounded-full transition hover:scale-105 cursor-pointer"
        >
          <ArrowLeft size={16} className="text-[#FF2A2A]" />
          <span className="font-bold">{isBm ? 'Kembali' : 'Back'}</span>
        </button>

        <button
          onClick={onToggleLanguage}
          className="text-xs text-white/80 hover:text-white flex items-center gap-2 liquid-glass-pill px-4 py-2.5 rounded-full transition hover:scale-105 cursor-pointer"
        >
          <Globe size={16} className="text-[#FF2A2A]" />
          <span className="font-bold">{isBm ? 'English Version' : 'Versi Bahasa Malaysia'}</span>
        </button>
      </div>

      {/* Main Glass Document Container */}
      <div className="liquid-glass-strong rounded-[2.5rem] p-6 sm:p-12 space-y-10 border border-white/20 shadow-2xl">
        {/* Document Header */}
        <div className="border-b border-white/10 pb-8 text-center sm:text-left space-y-3">
          <div className="inline-flex items-center gap-2 bg-[#FF2A2A]/15 border border-[#FF2A2A]/40 text-[#FF4D4D] px-4 py-1.5 rounded-full text-xs font-mono font-bold uppercase tracking-wider">
            <Scale size={14} />
            <span>{isBm ? 'Terma & Syarat Rasmi JAGAMY' : 'Official JAGAMY Terms of Service'}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
            {isBm ? 'Terma & Syarat Perkhidmatan' : 'Terms of Service'}
          </h1>
          <p className="text-xs sm:text-sm text-white/60 font-mono">
            {isBm ? 'Kemas kini Terakhir: Oktober 2026 | Jaga Technologies 202603261151 (JM1050899-T)' : 'Last Updated: October 2026 | Jaga Technologies 202603261151 (JM1050899-T)'}
          </p>
        </div>

        {/* Section 1: Service Purpose */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white border border-white/15">
              <FileText size={18} />
            </div>
            <h2 className="text-xl font-black text-white">
              {isBm ? '1. Pengenalan & Tujuan Perkhidmatan' : '1. Introduction & Service Purpose'}
            </h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-3 text-sm text-white/85 leading-relaxed">
            <p>
              {isBm
                ? 'JAGAMY ("Jaga", "kami") ialah platform profil identiti perubatan kecemasan digital yang direka khusus untuk penunggang motosikal, pengayuh basikal, dan pengguna jalan raya di Malaysia.'
                : 'JAGAMY ("Jaga", "we", "our") is a digital emergency medical identity platform designed specifically for motorcyclists, cyclists, and road users in Malaysia.'}
            </p>
            <p>
              {isBm
                ? 'Perkhidmatan ini membolehkan orang awam, saksi kejadian, dan pegawai penyelamat mengakses maklumat perubatan kritikal anda (seperti jenis darah, alahan ubat, dan nombor telefon waris) dengan mengimbas kod QR fizikal pada topi keledar atau kenderaan anda semasa kecemasan.'
                : 'The service allows members of the public, bystanders, and emergency responders to access your critical medical information (such as blood type, drug allergies, and emergency contacts) by scanning a physical QR code on your helmet or vehicle during an emergency.'}
            </p>
          </div>
        </section>

        {/* Section 2: Critical Non-Replacement of 999 Disclaimer */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-500/15 flex items-center justify-center text-[#FF4D4D] border border-red-500/30">
              <AlertTriangle size={18} />
            </div>
            <h2 className="text-xl font-black text-[#FF4D4D]">
              {isBm ? '2. PENAFIAN PENTING: Jaga Bukan Pengganti 999' : '2. CRITICAL DISCLAIMER: Jaga Does Not Replace 999'}
            </h2>
          </div>
          <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-5 sm:p-6 space-y-3 text-sm text-white/90 leading-relaxed">
            <p className="font-bold text-red-300">
              {isBm
                ? 'JAGAMY BUKAN perkhidmatan ambulans, perkhidmatan perubatan kecemasan, atau pengganti talian kecemasan 999 Malaysia.'
                : 'JAGAMY IS NOT an ambulance service, emergency medical response team, or replacement for Malaysian 999 emergency services.'}
            </p>
            <p>
              {isBm
                ? 'Dalam sebarang kemalangan atau kecemasan, orang awam atau saksi kejadian MESTI sentiasa menghubungi talian kecemasan 999 dengan segera. Kod QR Jaga hanya bertindak sebagai kad maklumat perubatan digital untuk memudahkan rawatan awal dan menghubungi waris sementara menunggu bantuan perubatan profesional tiba.'
                : 'In any accident or emergency, bystanders MUST always call 999 immediately. Jaga QR tags act solely as a digital medical information identifier to assist first responders and notify next of kin while professional medical services are en route.'}
            </p>
          </div>
        </section>

        {/* Section 3: User Responsibility */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white border border-white/15">
              <CheckCircle2 size={18} />
            </div>
            <h2 className="text-xl font-black text-white">
              {isBm ? '3. Tanggungjawab Ketepatan Maklumat Pengguna' : '3. User Responsibility for Data Accuracy'}
            </h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-3 text-sm text-white/85 leading-relaxed">
            <p>
              {isBm
                ? 'Anda bertanggungjawab sepenuhnya untuk memastikan semua maklumat yang dimasukkan ke dalam profil perubatan anda (jenis darah, alahan ubat, keadaan kesihatan, ubat-ubatan, dan nombor telefon waris) adalah tepat, benar, dan sentiasa dikemas kini.'
                : 'You are solely responsible for ensuring that all information entered into your medical profile (blood type, allergies, conditions, medications, and emergency contact numbers) is accurate, truthful, and kept up to date.'}
            </p>
            <p>
              {isBm
                ? 'Jaga tidak bertanggungjawab ke atas sebarang kesilapan rawatan atau kelewatan komunikasi yang berpunca daripada maklumat yang tidak tepat, lapuk, atau palsu yang dimasukkan oleh pengguna.'
                : 'Jaga shall not be held liable for any medical treatment errors or communication delays resulting from inaccurate, outdated, or false information provided by the user.'}
            </p>
            <p>
              {isBm
                ? 'Anda mengesahkan bahawa anda telah mendapat kebenaran daripada individu yang disenaraikan sebagai waris kecemasan anda sebelum mendaftarkan nombor telefon mereka dalam platform Jaga.'
                : 'You confirm that you have obtained prior authorization from individuals listed as your emergency contacts before registering their contact details on the Jaga platform.'}
            </p>
          </div>
        </section>

        {/* Section 4: Physical Stickers & Hardware Purchase */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white border border-white/15">
              <Tag size={18} />
            </div>
            <h2 className="text-xl font-black text-white">
              {isBm ? '4. Pembelian Pelekat Fizikal Jaga (Kedai)' : '4. Physical Sticker Purchases (Shop)'}
            </h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-3 text-sm text-white/85 leading-relaxed">
            <p>
              {isBm
                ? 'Pengguna berdaftar boleh membeli pelekat fizikal Jaga di Kedai web pada bila-bila masa. Pembelian perkakasan fizikal tidak memerlukan langganan digital yang aktif pada masa pembelian.'
                : 'Registered users may purchase physical Jaga stickers in our web Shop at any time. Physical hardware purchases do not require an active digital subscription at the time of purchase.'}
            </p>
            <p>
              {isBm
                ? 'Pelekat yang dibeli akan kekal berstatus belum dituntut (unclaimed) sehingga anda melengkapkan proses pengaktifan dan persetujuan PDPA. Pembelian pelekat tidak mengaktifkan profil secara automatik.'
                : 'Purchased stickers remain unclaimed until you complete the activation wizard and PDPA consent. Purchasing a sticker does not automatically activate your emergency profile.'}
            </p>
          </div>
        </section>

        {/* Section 5: Subscription & Payments */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white border border-white/15">
              <CreditCard size={18} />
            </div>
            <h2 className="text-xl font-black text-white">
              {isBm ? '5. Langganan Digital & Polisi Pembayaran' : '5. Digital Subscription & Payment Policy'}
            </h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-3 text-sm text-white/85 leading-relaxed">
            <p>
              {isBm
                ? 'Perkhidmatan amaran kecemasan automatik dan hosting profil langsung disediakan melalui langganan aktif (RM 3.99 sebulan). Pembayaran diproses secara selamat.'
                : 'Automated emergency alert dispatch and live emergency profile hosting are provided via an active subscription (RM 3.99/month). Payments are processed securely.'}
            </p>
            <p>
              {isBm
                ? 'Jika pembayaran anda tertunggak, anda diberikan tempoh ihsan 14 hari (grace period). Profil kecemasan anda terus boleh diakses sepanjang masa, tetapi ciri penyuntingan dan amaran SMS automatik akan dijeda sehingga bayaran diselesaikan.'
                : 'If your payment lapses, a 14-day grace period is provided. Your emergency profile remains accessible at all times, but profile editing and automated SMS alerts will be paused until payment is updated.'}
            </p>
            <p>
              {isBm
                ? 'Anda boleh membatalkan langganan anda pada bila-bila masa melalui papan pemuka anda. Bayaran yang telah dibuat untuk kitaran semasa adalah tidak boleh dikembalikan melainkan dinyatakan sebaliknya oleh undang-undang.'
                : 'You may cancel your subscription at any time via your dashboard. Fees paid for current billing periods are non-refundable unless required by applicable law.'}
            </p>
          </div>
        </section>

        {/* Section 6: Acceptable Use */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white border border-white/15">
              <Shield size={18} />
            </div>
            <h2 className="text-xl font-black text-white">
              {isBm ? '6. Syarat Penggunaan yang Diterima' : '6. Acceptable Use'}
            </h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-3 text-sm text-white/85 leading-relaxed">
            <p>
              {isBm
                ? 'Anda bersetuju untuk tidak menyalahgunakan platform Jaga, termasuk tetapi tidak terhad kepada: cubaan menggodam, pengiklanan palsu, memalsukan identiti perubatan orang lain, atau menggunakan platform untuk aktiviti yang melanggar undang-undang Malaysia.'
                : 'You agree not to misuse the Jaga platform, including but not limited to: attempting unauthorized access, creating fraudulent medical profiles, impersonating others, or using the platform for unlawful activities under Malaysian law.'}
            </p>
          </div>
        </section>

        {/* Section 7: Privacy & PDPA Reference */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white border border-white/15">
              <FileText size={18} />
            </div>
            <h2 className="text-xl font-black text-white">
              {isBm ? '7. Privasi & Pematuhan PDPA' : '7. Privacy & PDPA Compliance'}
            </h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-3 text-sm text-white/85 leading-relaxed">
            <p>
              {isBm
                ? 'Privasi data perubatan anda dikawal selia di bawah Notis Privasi Jaga mengikut Akta Perlindungan Data Peribadi 2010 (PDPA) Malaysia Seksyen 40.'
                : 'The privacy of your medical data is governed by our Privacy Notice in compliance with the Personal Data Protection Act 2010 (PDPA) Section 40 of Malaysia.'}
            </p>
            <p>
              <a
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  window.history.pushState({}, '', '/privacy');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }}
                className="text-[#FF4D4D] hover:underline font-bold"
              >
                {isBm ? 'Sila baca Notis Privasi & PDPA penuh kami di sini.' : 'Please read our full Privacy Notice & PDPA here.'}
              </a>
            </p>
          </div>
        </section>

        {/* Section 8: Contact & Support */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white border border-white/15">
              <Mail size={18} />
            </div>
            <h2 className="text-xl font-black text-white">
              {isBm ? '8. Hubungi Kami' : '8. Contact Us'}
            </h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-3 text-sm text-white/85 leading-relaxed">
            <p>
              {isBm
                ? 'Sebarang pertanyaan mengenai Terma ini atau bantuan perkhidmatan boleh diajukan kepada pasukan sokongan kami:'
                : 'For any inquiries regarding these Terms or customer support, please contact our team:'}
            </p>
            <div className="pt-2 font-mono text-xs text-white/70 space-y-1">
              <p>Jaga Technologies 202603261151 (JM1050899-T)</p>
              <p>
                E-mel: <a href="mailto:jagamybiz@gmail.com" className="text-[#FF4D4D] hover:underline">jagamybiz@gmail.com</a>
              </p>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
};
