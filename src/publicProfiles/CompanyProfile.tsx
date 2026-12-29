import { useEffect, useState } from 'react';
import {
  b2bFeatures,
  b2cFeatures,
  business,
  enquiryUrl,
  founder,
  solutions,
  whatsappUrl,
} from './content';
import {
  Canvas3DMalaysiaOrb,
  ScrollProgressFilament,
  Tilt3DCard,
  useProfileFlashlight,
} from './ProfileInteractive';

const PROCESS_STEPS = [
  {
    idx: '01',
    title: 'Prepare & consent',
    text: 'The individual or authorized workforce administrator records medical details and emergency contacts through an explicit PDPA consent workflow.',
  },
  {
    idx: '02',
    title: 'Activate & equip',
    text: 'Personal plans include 1 pre-activated physical QR sticker delivered ready to stick, while B2B teams generate bulk A4 helmet and ID sheets.',
  },
  {
    idx: '03',
    title: 'Scan & respond',
    text: 'Any responder or bystander scans the QR with a standard phone camera to view authorized medical info and tap-to-call emergency contacts.',
  },
] as const;

export default function CompanyProfile() {
  useProfileFlashlight();
  const [activeStep, setActiveStep] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      setActiveStep((prev) => (prev + 1) % PROCESS_STEPS.length);
    }, 4200);
    return () => window.clearInterval(id);
  }, [paused]);

  return (
    <div className="company-page">
      <ScrollProgressFilament />
      <a className="skip-link" href="#company-main">
        Skip to content
      </a>

      <header className="cp-header">
        <div className="cp-header-inner">
          <a className="pf-brand" href={business.website} aria-label="JAGA website">
            <img src={business.logo} alt="JAGA" width="36" height="36" />
            <div className="pf-brand-text">
              <strong>
                JAGA<span className="pf-red">MY</span>
              </strong>
              <span>TECHNOLOGIES</span>
            </div>
          </a>

          <nav className="cp-nav" aria-label="Company profile sections">
            <a href="#solutions">Capabilities</a>
            <a href="#workflow">Workflow</a>
            <a href="#founder">Leadership</a>
            <a href="/founder">Founder Card</a>
          </nav>

          <div className="cp-header-actions">
            <span className="eyebrow cp-ssm-tag">SSM {business.registration}</span>
            <a className="cp-header-cta" href="#contact">
              Let&apos;s talk <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </header>

      <main id="company-main" className="wrap cp-main">
        {/* HERO DOSSIER STAGE */}
        <section className="cp-hero" data-pf-card>
          <div className="pf-sheen-line" aria-hidden="true" />
          <div className="cp-hero-grid">
            <div className="cp-hero-copy">
              <div className="cp-eyebrow-row">
                <span className="cp-pulse-dot" aria-hidden="true" />
                <p className="eyebrow pf-red">00 · Official Company Profile · Malaysia</p>
              </div>
              <h1>
                Essential information.
                <br />
                <em>When it matters.</em>
              </h1>
              <p className="lead">
                Emergency QR identification for individuals. Workforce safety administration for organizations.
              </p>
              <p className="intro">
                JAGA Technologies is a Malaysian technology business building reliable digital and physical QR
                identification systems. From individual riders to industrial worksites, our platform delivers
                instant, app-free access to authorized medical and emergency contact information.
              </p>
              <div className="hero-actions">
                <a className="button pf-btn-white" href={enquiryUrl}>
                  <span>Request a B2B demonstration</span>
                  <span aria-hidden="true">↗</span>
                </a>
                <a
                  className="button pf-btn-ghost"
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>WhatsApp Business</span>
                  <span aria-hidden="true">↗</span>
                </a>
              </div>

              <dl className="cp-telemetry-row" aria-label="Platform highlights">
                <div>
                  <dt>QR Access</dt>
                  <dd>24/7 App-Free</dd>
                </div>
                <div>
                  <dt>Triage Speed</dt>
                  <dd>&lt; 2.0s Load</dd>
                </div>
                <div>
                  <dt>Languages</dt>
                  <dd>BM &amp; English</dd>
                </div>
                <div>
                  <dt>Privacy</dt>
                  <dd className="cp-emerald">Explicit PDPA</dd>
                </div>
              </dl>
            </div>

            <Tilt3DCard className="cp-identity-card" maxTilt={7}>
              <div className="cp-sheet-top">
                <span className="eyebrow">JAGA / At a glance</span>
                <span className="cp-live-badge">
                  <span className="cp-dot-green" aria-hidden="true" />
                  MY · 5 HUBS
                </span>
              </div>

              <div className="cp-orb-wrap">
                <Canvas3DMalaysiaOrb size={214} />
              </div>

              <div className="cp-sheet-bottom">
                <p>
                  Built around people.
                  <br />
                  <strong>Designed for real situations.</strong>
                </p>
                <span>{business.location}</span>
              </div>
            </Tilt3DCard>
          </div>
        </section>

        {/* 01 · PURPOSE */}
        <section className="cp-section" aria-labelledby="purpose">
          <div className="cp-section-head">
            <span className="eyebrow pf-red">01 · Our purpose</span>
            <h2 id="purpose">Technology with a practical purpose.</h2>
          </div>

          <div className="cp-glass-panel cp-purpose-grid" data-pf-card>
            <div className="cp-cell">
              <span className="eyebrow cp-muted-mono">Mission</span>
              <h3>Immediate emergency clarity</h3>
              <p>
                Make essential emergency information immediately accessible when every second counts, while giving
                individuals and organizations strict control over consent and data visibility.
              </p>
            </div>
            <div className="cp-cell">
              <span className="eyebrow cp-muted-mono">Vision</span>
              <h3>Frictionless national readiness</h3>
              <p>
                A safer Malaysia where practical digital-physical identification supports everyday commuters, riders,
                and industrial workforces without friction or proprietary apps.
              </p>
            </div>
          </div>
        </section>

        {/* 02 · PLATFORM CAPABILITIES & DUAL SUITES */}
        <section className="cp-section" id="solutions" aria-labelledby="solutions-title">
          <div className="cp-section-head cp-section-head-split">
            <div>
              <span className="eyebrow pf-red">02 · Live platform capabilities</span>
              <h2 id="solutions-title">Every core capability. Live and ready to deploy.</h2>
            </div>
            <p className="cp-head-note">
              Both JAGA Personal (B2C) and JAGA Workforce (B2B) suites run on strict data separation, server-side
              authorization, and bilingual accessibility.
            </p>
          </div>

          <div className="cp-glass-panel cp-solution-grid" data-pf-card>
            {solutions.map((solution) => (
              <article className="cp-solution-cell" key={solution.number}>
                <span className="cp-index">{solution.number}</span>
                <h3>{solution.title}</h3>
                <p>{solution.text}</p>
              </article>
            ))}
          </div>

          <div className="cp-glass-panel cp-suite-panel" data-pf-card aria-label="B2C and B2B feature breakdown">
            <div className="cp-suite-grid">
              <article className="cp-suite-col">
                <div className="cp-suite-head">
                  <span className="eyebrow cp-muted-mono">B2C · JAGA Personal</span>
                  <h3>Individual Emergency Protection</h3>
                </div>
                <ul className="cp-feature-list">
                  {b2cFeatures.map((item) => (
                    <li key={item}>
                      <span className="cp-check" aria-hidden="true">✓</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>

              <article className="cp-suite-col cp-suite-featured">
                <div className="cp-top-accent" aria-hidden="true" />
                <div className="cp-suite-head">
                  <span className="eyebrow pf-red">B2B · JAGA Workforce</span>
                  <h3>Employer &amp; Site Safety Suite</h3>
                </div>
                <ul className="cp-feature-list">
                  {b2bFeatures.map((item) => (
                    <li key={item}>
                      <span className="cp-check cp-check-red" aria-hidden="true">✓</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </div>

            <div className="cp-scope-bar">
              <strong>Safety &amp; service scope:</strong>{' '}
              <span>
                JAGA is an emergency information tool and does not replace 999, ambulance services, or professional
                emergency response. Public emergency QR viewing works 24/7 and never depends on payment or SMS
                provider availability. Supplementary notification channels (email/SMS) are assistive only.
              </span>
            </div>
          </div>
        </section>

        {/* 03 · INTERACTIVE WORKFLOW */}
        <section
          className="cp-section"
          id="workflow"
          aria-labelledby="workflow-title"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <div className="cp-section-head">
            <span className="eyebrow pf-red">03 · How it works</span>
            <h2 id="workflow-title">
              A scan. A profile. <em>Information that can help.</em>
            </h2>
          </div>

          <div className="cp-glass-panel cp-workflow-panel" data-pf-card>
            <div className="cp-steps">
              {PROCESS_STEPS.map((step, idx) => {
                const active = activeStep === idx;
                return (
                  <button
                    key={step.idx}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveStep(idx)}
                    onMouseEnter={() => setActiveStep(idx)}
                    className={`cp-step ${active ? 'is-active' : ''}`}
                  >
                    {active && <span className="cp-step-accent" aria-hidden="true" />}
                    <span className="cp-step-idx">{step.idx}</span>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </button>
                );
              })}
            </div>

            <div className="cp-security-strip">
              <span className="cp-dot-green" aria-hidden="true" />
              <p>
                <strong>Security &amp; Privacy:</strong> Backed by PostgreSQL Row-Level Security (RLS),
                cryptographically unique JGA-XXXX PINs, rate-limited verification, and search-engine indexing
                protection on emergency profiles.
              </p>
            </div>
          </div>
        </section>

        {/* 04 · WHERE IT FITS */}
        <section className="cp-section" aria-labelledby="use-cases">
          <div className="cp-section-head">
            <span className="eyebrow pf-red">04 · Where it fits</span>
            <h2 id="use-cases">For the people behind the work.</h2>
          </div>

          <div className="cp-glass-panel cp-usecase-grid" data-pf-card>
            <article className="cp-cell">
              <span className="cp-index">01</span>
              <h3>Construction &amp; industrial sites</h3>
              <p>
                Equip contractors and field teams with helmet-ready QR stickers linked to verified emergency profiles
                and site safety officers.
              </p>
            </article>
            <article className="cp-cell">
              <span className="cp-index">02</span>
              <h3>Logistics, facilities &amp; HR teams</h3>
              <p>
                Standardize worker onboarding, PDPA consent, admin approvals, and printable A4 sticker batches across
                multiple locations.
              </p>
            </article>
            <article className="cp-cell">
              <span className="cp-index">03</span>
              <h3>Motorcyclists &amp; individuals</h3>
              <p>
                Keep blood type, allergies, and emergency contacts accessible 24/7 on helmets, vehicles, or personal
                gear without any app required.
              </p>
            </article>
          </div>
        </section>

        {/* 05 · LEADERSHIP & REGISTERED DETAILS */}
        <section className="cp-section" id="founder" aria-labelledby="leadership-title">
          <div className="cp-section-head">
            <span className="eyebrow pf-red">05 · Leadership &amp; registration</span>
            <h2 id="leadership-title">A builder&apos;s approach to everyday safety.</h2>
          </div>

          <div className="cp-glass-panel cp-leadership-panel" data-pf-card>
            <div className="cp-leader-left">
              <div className="cp-leader-profile">
                <img
                  src={founder.photograph}
                  alt={founder.name}
                  width="76"
                  height="76"
                  className="cp-leader-avatar"
                />
                <div>
                  <h3>{founder.name}</h3>
                  <p className="cp-leader-role">
                    {founder.role}, {business.name}
                  </p>
                </div>
              </div>
              <p className="cp-leader-bio">{founder.introduction}</p>
              <a className="button pf-btn-ghost cp-inline-btn" href="/founder">
                <span>View business contact card</span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>

            <div className="cp-leader-right" aria-label="Registered business details">
              <span className="eyebrow cp-muted-mono">Registered business details</span>
              <dl className="cp-reg-list">
                <div>
                  <dt>Registered name</dt>
                  <dd>{business.registeredName}</dd>
                </div>
                <div>
                  <dt>SSM registration</dt>
                  <dd className="cp-mono">{business.registration}</dd>
                </div>
                <div>
                  <dt>Business structure</dt>
                  <dd>{business.structure}</dd>
                </div>
                <div>
                  <dt>Based in</dt>
                  <dd>{business.location}</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        {/* 06 · CONTACT FINALE */}
        <section className="cp-contact-panel" id="contact" data-pf-card>
          <div className="pf-sheen-line" aria-hidden="true" />
          <span className="eyebrow pf-red">06 · Let&apos;s start a conversation</span>
          <h2>
            Explore JAGA
            <br />
            for your organization.
          </h2>
          <p className="cp-contact-lead">
            Request a live platform demonstration, bulk workforce quotation, or partnership discussion.
          </p>
          <div className="cp-contact-actions">
            <a className="button pf-btn-white" href={enquiryUrl}>
              <span>Email a business enquiry</span>
              <span aria-hidden="true">↗</span>
            </a>
            <a
              className="button pf-btn-ghost"
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>WhatsApp JAGA</span>
              <span aria-hidden="true">↗</span>
            </a>
          </div>
          <div className="cp-contact-meta">
            <a href={`mailto:${business.email}`}>{business.email}</a>
            <span aria-hidden="true">·</span>
            <a href={`tel:${business.phone}`}>{business.displayPhone}</a>
          </div>
        </section>
      </main>

      <footer className="wrap cp-footer">
        <span>
          {business.registeredName} · {business.registration}
        </span>
        <a href={business.website}>jagamy.com ↗</a>
        <span>Official Company Profile</span>
      </footer>
    </div>
  );
}
