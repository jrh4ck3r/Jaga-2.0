import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { business, founder, founderUrl, whatsappUrl } from './content';
import { downloadFounderVCard } from './vcard';
import { ScrollProgressFilament, Tilt3DCard, useProfileFlashlight } from './ProfileInteractive';

export default function FounderCard() {
  useProfileFlashlight();
  const [qr, setQr] = useState('');
  const [feedback, setFeedback] = useState('');
  const [copiedField, setCopiedField] = useState<'email' | 'phone' | 'link' | null>(null);
  const [qrError, setQrError] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(founderUrl, {
      width: 360,
      margin: 3,
      errorCorrectionLevel: 'M',
      color: { dark: '#04060b', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => {
        if (active) setQrError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function copy(value: string, label: string, field?: 'email' | 'phone' | 'link') {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(`${label} copied.`);
      if (field) {
        setCopiedField(field);
        window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
      }
    } catch {
      setFeedback(`Copy unavailable. Select and copy the ${label.toLowerCase()} shown on this card.`);
    }
  }

  async function share() {
    if (!navigator.share) return copy(founderUrl, 'Card link', 'link');
    try {
      await navigator.share({
        title: `${founder.name} | JAGA Technologies`,
        text: 'Business contact card',
        url: founderUrl,
      });
      setFeedback('Card shared.');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setFeedback('Sharing unavailable. Use Copy card link below.');
      }
    }
  }

  return (
    <div className="founder-page">
      <ScrollProgressFilament />
      <a className="skip-link" href="#founder-main">
        Skip to contact card
      </a>

      <header className="pf-topbar">
        <a href={business.website} className="pf-brand">
          <img src={business.logo} alt="JAGA" width="34" height="34" />
          <div className="pf-brand-text">
            <strong>
              JAGA<span className="pf-red">MY</span>
            </strong>
            <span>TECHNOLOGIES</span>
          </div>
        </a>

        <div className="pf-topbar-right">
          <a href="/company-profile" className="pf-top-link">
            Company Profile
          </a>
          <span className="status-pill">
            <span className="status-dot" aria-hidden="true" />
            <span>Verified Founder Pass</span>
          </span>
        </div>
      </header>

      <main id="founder-main" className="founder-monolith" data-pf-card>
        <div className="pf-sheen-line" aria-hidden="true" />

        <section className="card-intro" aria-label="Founder profile">
          <div className="founder-hero-media">
            {founder.photograph && (
              <img
                className="founder-photo"
                src={founder.photograph}
                alt={founder.name}
                width="640"
                height="740"
              />
            )}
            <div className="founder-hero-scrim" aria-hidden="true" />
            <div className="founder-hero-badge">
              <span>{founder.role}</span>
            </div>
            <div className="founder-hero-identity">
              <p className="eyebrow amber">01 · People behind JAGA</p>
              <h1>
                {founder.givenName}
                <br />
                <span>{founder.familyName}.</span>
              </h1>
              <p className="card-role">
                <strong>{business.name}</strong> · {business.location}
              </p>
            </div>
          </div>

          <div className="card-intro-body">
            <h2>{founder.profession}</h2>
            <p className="card-bio">{founder.introduction}</p>

            <div className="expertise" aria-label="Professional interests">
              <span>Web Development</span>
              <span>AI Systems</span>
              <span>Safety Tech</span>
              <span>Digital Business</span>
            </div>

            <div className="card-actions">
              <a
                className="button pf-btn-white"
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>Connect on WhatsApp</span>
                <span aria-hidden="true">↗</span>
              </a>
              <button className="button pf-btn-ghost" type="button" onClick={downloadFounderVCard}>
                <span>Save contact</span>
                <span aria-hidden="true">↓</span>
              </button>
            </div>
          </div>
        </section>

        <section className="card-details" aria-label="Direct contact details">
          <div className="details-header">
            <p className="eyebrow amber">02 · Direct business line</p>
            <p className="details-note">Available for partnerships, B2B enquiries &amp; live platform demos.</p>
          </div>

          <div className="contact-stack">
            <div className="contact-row" data-pf-card>
              <div className="contact-meta">
                <span>Email</span>
                <a href={`mailto:${business.email}`}>{business.email}</a>
              </div>
              <button
                type="button"
                aria-label="Copy business email"
                onClick={() => copy(business.email, 'Email', 'email')}
              >
                {copiedField === 'email' ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="contact-row" data-pf-card>
              <div className="contact-meta">
                <span>Telephone / WhatsApp</span>
                <a href={`tel:${business.phone}`}>{business.displayPhone}</a>
              </div>
              <button
                type="button"
                aria-label="Copy business telephone"
                onClick={() => copy(business.phone, 'Telephone', 'phone')}
              >
                {copiedField === 'phone' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <nav className="card-links" aria-label="JAGA links">
            {founder.professionalWebsite && (
              <a
                className="card-link"
                href={founder.professionalWebsite}
                rel="noopener noreferrer"
                target="_blank"
              >
                <span>Professional website</span>
                <span className="link-arrow" aria-hidden="true">↗</span>
              </a>
            )}
            <a className="card-link" href="/company-profile">
              <span>Official Company Profile</span>
              <span className="link-arrow" aria-hidden="true">↗</span>
            </a>
            <a className="card-link" href={business.website}>
              <span>Launch JAGAMY Platform</span>
              <span className="link-arrow" aria-hidden="true">↗</span>
            </a>
          </nav>

          <Tilt3DCard className="share-card" maxTilt={8}>
            <div className="qr-box">
              {qr ? (
                <>
                  <img
                    src={qr}
                    width="156"
                    height="156"
                    alt="QR code linking to Tharshann Rao's business contact card"
                  />
                  <span className="qr-scan-line" aria-hidden="true" />
                </>
              ) : (
                <p role="status">{qrError ? 'Use the card link below.' : 'Preparing QR...'}</p>
              )}
            </div>
            <div className="share-copy">
              <p className="eyebrow amber">Keep in touch</p>
              <h2>
                Scan. Save.
                <br />
                Connect.
              </h2>
              <a className="profile-url" href={founderUrl}>
                jagamy.com/founder
              </a>
            </div>
          </Tilt3DCard>

          <div className="share-actions">
            <button type="button" onClick={share}>
              Share card ↗
            </button>
            <button type="button" onClick={() => copy(founderUrl, 'Card link', 'link')}>
              {copiedField === 'link' ? 'Link copied' : 'Copy card link'}
            </button>
          </div>

          <p className="feedback" role="status" aria-live="polite">
            {feedback}
          </p>
        </section>
      </main>

      <footer className="card-footer">
        <span>{business.registeredName} · {business.registration}</span>
        <a href={business.website}>jagamy.com ↗</a>
      </footer>
    </div>
  );
}
