import { business, enquiryUrl, founder, solutions, whatsappUrl } from './content';

export default function CompanyProfile() {
  return <div className="company-page">
    <a className="skip-link" href="#company-main">Skip to content</a>
    <header className="company-header wrap">
      <a className="brand" href={business.website} aria-label="JAGA website"><img src={business.logo} alt="JAGA" width="76" height="76" /><span>JAGA<span className="brand-sub">TECHNOLOGIES</span></span></a>
      <span className="eyebrow header-note">Independent Malaysian business</span>
      <a className="text-link" href="#contact">Let’s talk <span aria-hidden="true">↗</span></a>
    </header>
    <main id="company-main">
      <section className="company-hero wrap">
        <div className="hero-copy"><p className="eyebrow red">Company profile / Malaysia</p>
          <h1>Essential information.<br /><em>When it matters.</em></h1>
          <p className="lead">Emergency QR identification for people.<br className="desktop-break" /> Practical safety tools for businesses.</p>
          <p className="intro">JAGA Technologies is a Malaysian technology business developing digital tools that connect people with the emergency information they choose to share. We serve individual identification needs and organization-led workforce workflows.</p>
          <a className="button primary" href={enquiryUrl}>Enquire about a demonstration <span aria-hidden="true">↗</span></a>
        </div>
        <aside className="identity-sheet" aria-label="Business identity">
          <div className="sheet-top"><span className="eyebrow">JAGA / At a glance</span><span className="red" aria-hidden="true">↗</span></div>
          <img className="hero-logo" src={business.logo} alt="JAGA — Protect · Life · Rescue" width="210" height="210" />
          <div className="sheet-bottom"><p>Built around people.<br /><strong>Designed for real situations.</strong></p><span>{business.location}</span></div>
        </aside>
      </section>

      <section className="section wrap" aria-labelledby="purpose"><div className="section-label"><span className="eyebrow red">01 / Our purpose</span><h2 id="purpose">Technology with<br />a practical purpose.</h2></div>
        <div className="purpose-grid"><article><h3>Our mission</h3><p>Make essential emergency information easier to access, while giving people and organizations clear control over the information they share.</p></article><article><h3>Our vision</h3><p>A future in which useful digital identification supports everyday safety, from an individual’s journey to an organization’s workforce.</p></article></div>
      </section>

      <section className="section wrap" aria-labelledby="solutions"><div className="section-heading"><div><p className="eyebrow red">02 / Current platform capabilities</p><h2 id="solutions">One platform.<br />Personal and workforce needs.</h2></div><p>Existing platform functions are outlined below. Availability and rollout requirements can be confirmed in a demonstration.</p></div>
        <div className="solution-grid">{solutions.map(solution => <article className="solution" key={solution.number}><span className="eyebrow red">{solution.number}</span><h3>{solution.title}</h3><p>{solution.text}</p></article>)}</div>
        <aside className="development-note"><strong>In development</strong><p>Payment and supplementary notification integrations are being developed separately. Do not rely on automated SMS, email delivery or automatic emergency dispatch. AI-assisted business tools are an area of interest, not an advertised emergency service.</p></aside>
      </section>

      <section className="process-band"><div className="wrap section"><p className="eyebrow">03 / How it works</p><h2>A scan. A profile.<br /><em>Information that can help.</em></h2>
        <ol className="steps"><li><span>01</span><h3>Prepare the profile</h3><p>The owner or authorized workforce administrator records relevant information through the consent workflow.</p></li><li><span>02</span><h3>Connect the QR</h3><p>A digital QR or linked physical sticker provides a direct route to the authorized emergency profile.</p></li><li><span>03</span><h3>View and act</h3><p>A person scanning can view information made available and use the listed emergency contact details.</p></li></ol>
        <p className="safety-note">JAGA is an information tool. It does not replace 999, ambulance services or professional emergency response. Public profile viewing does not depend on an SMS provider being available.</p>
      </div></section>

      <section className="section wrap" aria-labelledby="use-cases"><div className="section-label"><span className="eyebrow red">04 / Where it fits</span><h2 id="use-cases">For the people<br />behind the work.</h2></div><div className="use-cases"><article><h3>Contractors & field teams</h3><p>Give authorized teams a consistent way to organize worker emergency profiles and QR assignments.</p></article><article><h3>Workforce administrators</h3><p>Bring worker records, consent and emergency contacts into a structured administrative workflow.</p></article><article><h3>Individuals & riders</h3><p>Make selected emergency information accessible through personal QR identification.</p></article></div></section>

      <section className="section wrap founder-section" aria-labelledby="founder"><div><p className="eyebrow red">05 / Founder</p><h2 id="founder">A builder’s approach<br />to everyday problems.</h2></div><div><h3>{founder.name}</h3><p className="founder-role">{founder.role}, {business.name}</p><p>{founder.introduction}</p><a className="text-link" href="/founder">View business contact card <span aria-hidden="true">↗</span></a></div></section>

      <section className="registration wrap" aria-labelledby="business-details"><h2 id="business-details" className="eyebrow">Registered business details</h2><dl><div><dt>Registered name</dt><dd>{business.registeredName}</dd></div><div><dt>SSM registration</dt><dd>{business.registration}</dd></div><div><dt>Business structure</dt><dd>{business.structure}</dd></div><div><dt>Based in</dt><dd>{business.location}</dd></div></dl></section>

      <section className="contact-section wrap" id="contact"><p className="eyebrow red">Let’s start a conversation</p><h2>Explore JAGA<br />for your organization.</h2><p>Discuss your workforce needs or request a platform demonstration.</p><div className="actions"><a className="button primary" href={enquiryUrl}>Email a business enquiry ↗</a><a className="button secondary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp JAGA ↗</a></div><a className="contact-email" href={`mailto:${business.email}`}>{business.email}</a><p className="small">Business telephone: <a href={`tel:${business.phone}`}>{business.displayPhone}</a></p></section>
    </main>
    <footer className="company-footer wrap"><span>JAGA Technologies · Malaysia</span><a href={business.website}>jagamy.com ↗</a><span>Company profile</span></footer>
  </div>;
}
