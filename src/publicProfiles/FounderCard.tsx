import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { business, founder, founderUrl, whatsappUrl } from './content';
import { downloadFounderVCard } from './vcard';

export default function FounderCard() {
  const [qr, setQr] = useState('');
  const [feedback, setFeedback] = useState('');
  const [qrError, setQrError] = useState(false);
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(founderUrl, { width: 320, margin: 4, errorCorrectionLevel: 'M', color: { dark: '#111827', light: '#ffffff' } })
      .then(url => { if (active) setQr(url); }).catch(() => { if (active) setQrError(true); });
    return () => { active = false; };
  }, []);
  async function copy(value: string, label: string) {
    try { await navigator.clipboard.writeText(value); setFeedback(`${label} copied.`); }
    catch { setFeedback(`Copy unavailable. Select and copy the ${label.toLowerCase()} shown on this card.`); }
  }
  async function share() {
    if (!navigator.share) return copy(founderUrl, 'Card link');
    try { await navigator.share({ title: `${founder.name} | JAGA Technologies`, text: 'Business contact card', url: founderUrl }); setFeedback('Card shared.'); }
    catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setFeedback('Sharing unavailable. Use Copy card link below.'); }
  }
  return <div className="founder-page"><a className="skip-link" href="#founder-main">Skip to contact card</a>
    <header className="card-top"><a href={business.website} className="card-brand"><img src={business.logo} alt="JAGA" width="64" height="64" /><span>JAGA TECHNOLOGIES</span></a><span className="eyebrow">Business contact</span></header>
    <main id="founder-main" className="founder-card">
      <div className="card-intro"><p className="eyebrow red">People behind JAGA</p>
        {founder.photograph && <img className="founder-photo" src={founder.photograph} alt={founder.name} width="112" height="112" />}
        <h1>{founder.givenName}<br /><span>{founder.familyName}.</span></h1><p className="card-role">{founder.role}<br /><strong>{business.name}</strong></p>
        <div className="card-rule" /><h2>{founder.profession}</h2><p className="card-bio">{founder.introduction}</p>
        <div className="expertise" aria-label="Professional interests"><span>Web development</span><span>AI</span><span>Digital business</span></div>
        <div className="card-actions"><a className="button primary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">Let’s connect on WhatsApp ↗</a><button className="button secondary" onClick={downloadFounderVCard}>Save contact <span aria-hidden="true">↓</span></button></div>
      </div>
      <div className="card-details"><p className="eyebrow">Direct business contact</p><div className="contact-row"><div><span>Email</span><a href={`mailto:${business.email}`}>{business.email}</a></div><button aria-label="Copy business email" onClick={() => copy(business.email, 'Email')}>Copy</button></div><div className="contact-row"><div><span>Telephone / WhatsApp</span><a href={`tel:${business.phone}`}>{business.displayPhone}</a></div><button aria-label="Copy business telephone" onClick={() => copy(business.phone, 'Telephone')}>Copy</button></div>
        {founder.professionalWebsite && <a className="card-link" href={founder.professionalWebsite} rel="noopener noreferrer" target="_blank">Professional website ↗</a>}
        <a className="card-link" href="/company-profile">Explore JAGA Technologies <span aria-hidden="true">↗</span></a>
        <div className="share-card"><div className="qr-box">{qr ? <img src={qr} width="160" height="160" alt="QR code linking to Tharshann Rao’s business contact card" /> : <p role="status">{qrError ? 'Use the card link below.' : 'Preparing QR…'}</p>}</div><div><p className="eyebrow">Keep in touch</p><h2>Scan. Save.<br />Connect.</h2><a className="profile-url" href={founderUrl}>jagamy.com/founder</a></div></div>
        <div className="share-actions"><button onClick={share}>Share card ↗</button><button onClick={() => copy(founderUrl, 'Card link')}>Copy card link</button></div>
        <p className="feedback" role="status" aria-live="polite">{feedback}</p>
      </div>
    </main><footer className="card-footer"><span>{business.location}</span><a href={business.website}>jagamy.com ↗</a></footer>
  </div>;
}
