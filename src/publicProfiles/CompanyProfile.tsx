import { b2bFeatures, b2cFeatures, business, enquiryUrl, founder, solutions, whatsappUrl } from './content';

export default function CompanyProfile() {
  return <div className="company-page">
    <a className="skip-link" href="#company-main">Skip to content</a>
    <header className="company-header wrap">
      <a className="brand" href={business.website} aria-label="JAGA website"><img src={business.logo} alt="JAGA" width="76" height="76" /><span>JAGA<span className="brand-sub">TECHNOLOGIES</span></span></a>
      <span className="eyebrow header-note">Malaysia · SSM {business.registration}</span>
      <a className="text-link" href="#contact">Let’s talk <span aria-hidden="true">↗</span></a>
    </header>
    <main id="company-main">
      <section className="company-hero wrap">
        <div className="hero-copy"><p className="eyebrow red">Official Company Profile / Malaysia</p>
          <h1>Essential information.<br /><em>When it matters.</em></h1>
          <p className="lead">Emergency QR identification for individuals.<br className="desktop-break" /> Workforce safety administration for organizations.</p>
          <p className="intro">JAGA Technologies is a Malaysian technology business building reliable digital and physical QR identification systems. From individual riders to industrial worksites, our platform delivers instant, app-free access to authorized medical and emergency contact information.</p>
          <div className="hero-actions">
            <a className="button primary" href={enquiryUrl}>Request a B2B demonstration <span aria-hidden="true">↗</span></a>
            <a className="button secondary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp Business <span aria-hidden="true">↗</span></a>
          </div>
        </div>
        <aside className="identity-sheet" aria-label="Business identity">
          <div className="sheet-top"><span className="eyebrow">JAGA / At a glance</span><span className="red" aria-hidden="true">↗</span></div>
          <img className="hero-logo" src={business.logo} alt="JAGA — Protect · Life · Rescue" width="180" height="180" />
          <dl className="sheet-stats">
            <div><dt>Coverage</dt><dd>24/7 App-Free QR</dd></div>
            <div><dt>Languages</dt><dd>BM &amp; English</dd></div>
            <div><dt>Products</dt><dd>B2C &amp; B2B Suites</dd></div>
            <div><dt>Compliance</dt><dd>Explicit PDPA</dd></div>
          </dl>
          <div className="sheet-bottom"><p>Built around people.<br /><strong>Designed for real situations.</strong></p><span>{business.location}</span></div>
        </aside>
      </section>

      <section className="section wrap" aria-labelledby="purpose"><div className="section-label"><span className="eyebrow red">01 / Our purpose</span><h2 id="purpose">Technology with<br />a practical purpose.</h2></div>
        <div className="purpose-grid"><article><h3>Our mission</h3><p>Make essential emergency information immediately accessible when every second counts, while giving individuals and organizations strict control over consent and data visibility.</p></article><article><h3>Our vision</h3><p>A safer Malaysia where practical digital-physical identification supports everyday commuters, riders, and industrial workforces without friction or proprietary apps.</p></article></div>
      </section>

      <section className="section wrap" aria-labelledby="solutions"><div className="section-heading"><div><p className="eyebrow red">02 / Fully available platform capabilities</p><h2 id="solutions">Every core capability.<br />Live and ready to deploy.</h2></div><p>Both JAGA Personal (B2C) and JAGA Workforce (B2B) suites are built on strict data separation, server-side authorization, and bilingual accessibility.</p></div>
        <div className="solution-grid">{solutions.map(solution => <article className="solution" key={solution.number}><span className="eyebrow red">{solution.number}</span><h3>{solution.title}</h3><p>{solution.text}</p></article>)}</div>

        <div className="suite-grid" aria-label="B2C and B2B feature breakdown">
          <article className="suite-card">
            <span className="eyebrow red">B2C · JAGA Personal</span>
            <h3>Individual Emergency Protection</h3>
            <ul className="feature-list">{b2cFeatures.map(item => <li key={item}>{item}</li>)}</ul>
          </article>
          <article className="suite-card suite-card-dark">
            <span className="eyebrow">B2B · JAGA Workforce</span>
            <h3>Employer &amp; Site Safety Suite</h3>
            <ul className="feature-list">{b2bFeatures.map(item => <li key={item}>{item}</li>)}</ul>
          </article>
        </div>

        <aside className="development-note"><strong>Safety &amp; service scope</strong><p>JAGA is an emergency information tool and does not replace 999, ambulance services, or professional emergency response. Public emergency QR viewing works 24/7 and never depends on payment or SMS provider availability. Supplementary notification channels (email/SMS) are assistive only.</p></aside>
      </section>

      <section className="process-band"><div className="wrap section"><p className="eyebrow">03 / How it works</p><h2>A scan. A profile.<br /><em>Information that can help.</em></h2>
        <ol className="steps"><li><span>01</span><h3>Prepare &amp; consent</h3><p>The individual or authorized workforce administrator records medical details and emergency contacts through an explicit PDPA consent workflow.</p></li><li><span>02</span><h3>Activate &amp; equip</h3><p>Personal plans include 1 pre-activated physical QR sticker delivered ready to stick, while B2B teams generate bulk A4 helmet and ID sheets.</p></li><li><span>03</span><h3>Scan &amp; respond</h3><p>Any responder or bystander scans the QR with a standard phone camera to view authorized medical info and tap-to-call emergency contacts.</p></li></ol>
        <p className="safety-note">Security &amp; Privacy: Backed by PostgreSQL Row-Level Security (RLS), cryptographically unique JGA-XXXX PINs, rate-limited verification, and search-engine indexing protection on emergency profiles.</p>
      </div></section>

      <section className="section wrap" aria-labelledby="use-cases"><div className="section-label"><span className="eyebrow red">04 / Where it fits</span><h2 id="use-cases">For the people<br />behind the work.</h2></div><div className="use-cases"><article><h3>Construction &amp; industrial sites</h3><p>Equip contractors and field teams with helmet-ready QR stickers linked to verified emergency profiles and site safety officers.</p></article><article><h3>Logistics, facilities &amp; HR teams</h3><p>Standardize worker onboarding, PDPA consent, admin approvals, and printable A4 sticker batches across multiple locations.</p></article><article><h3>Motorcyclists &amp; individuals</h3><p>Keep blood type, allergies, and emergency contacts accessible 24/7 on helmets, vehicles, or personal gear without any app required.</p></article></div></section>

      <section className="section wrap founder-section" aria-labelledby="founder"><div><p className="eyebrow red">05 / Leadership</p><h2 id="founder">A builder’s approach<br />to everyday safety.</h2></div><div><h3>{founder.name}</h3><p className="founder-role">{founder.role}, {business.name}</p><p>{founder.introduction}</p><a className="text-link" href="/founder">View business contact card <span aria-hidden="true">↗</span></a></div></section>

      <section className="registration wrap" aria-labelledby="business-details"><h2 id="business-details" className="eyebrow">Registered business details</h2><dl><div><dt>Registered name</dt><dd>{business.registeredName}</dd></div><div><dt>SSM registration</dt><dd>{business.registration}</dd></div><div><dt>Business structure</dt><dd>{business.structure}</dd></div><div><dt>Based in</dt><dd>{business.location}</dd></div></dl></section>

      <section className="contact-section wrap" id="contact"><p className="eyebrow red">Let’s start a conversation</p><h2>Explore JAGA<br />for your organization.</h2><p>Request a live platform demonstration, bulk workforce quotation, or partnership discussion.</p><div className="actions"><a className="button primary" href={enquiryUrl}>Email a business enquiry ↗</a><a className="button secondary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp JAGA ↗</a></div><a className="contact-email" href={`mailto:${business.email}`}>{business.email}</a><p className="small">Business telephone: <a href={`tel:${business.phone}`}>{business.displayPhone}</a></p></section>
    </main>
    <footer className="company-footer wrap"><span>{business.registeredName} · {business.registration}</span><a href={business.website}>jagamy.com ↗</a><span>Official Company Profile</span></footer>
  </div>;
}
