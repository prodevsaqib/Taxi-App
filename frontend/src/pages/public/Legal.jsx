import { Link, useParams } from "react-router-dom";
import { Notice } from "../../components/kit";
import { SiteFooter, SiteNav } from "../../components/Site";

/*
 * Starting-point legal text for FleetLine (the SaaS provider). It must be
 * reviewed by a UK solicitor and completed with the company's legal name,
 * registered address and ICO registration number before launch.
 */
const COMPANY = "FleetLine";
const CONTACT = "privacy@fleetline.app";
const UPDATED = "30 November 2026";

const DOCS = {
  privacy: {
    title: "Privacy notice",
    body: (
      <>
        <p>
          This notice explains how {COMPANY} uses personal data about the people who use our website and service: operators' staff, drivers and passengers. We follow the UK General Data Protection Regulation (UK GDPR) and the Data Protection Act 2018.
        </p>
        <h2>Who is responsible</h2>
        <p>
          For data about our own customers (the taxi and private hire operators who subscribe, and their staff accounts) {COMPANY} is the controller. For data about passengers and drivers that an operator puts into {COMPANY}, the operator is the controller and {COMPANY} is their processor; see our <Link to="/legal/dpa">data processing terms</Link>.
        </p>
        <h2>What we collect</h2>
        <ul>
          <li>Account details: name, work email, phone, company details, password (stored only as a salted hash).</li>
          <li>Billing details: plan, invoices and payment status. Card details are taken and stored by our payment provider, Stripe, not by us.</li>
          <li>Service data entered by operators: bookings, passenger names and phone numbers, addresses, driver and vehicle licence details, and driver locations while they are online.</li>
          <li>Technical data: IP address, browser and an audit log of actions taken in the service.</li>
        </ul>
        <h2>Why we use it and our lawful basis</h2>
        <ul>
          <li>To provide the service you signed up for (contract).</li>
          <li>To keep the service secure, prevent fraud and keep audit records (legitimate interests).</li>
          <li>To meet tax, accounting and legal duties (legal obligation).</li>
          <li>To send product news, only if you agreed (consent, which you can withdraw at any time).</li>
        </ul>
        <h2>Who we share it with</h2>
        <p>
          Hosting (Microsoft Azure), payments (Stripe), SMS delivery (Twilio) and maps (Google or OpenStreetMap tile providers), each under contract. Some of these providers process data in the United States; transfers rely on the UK Extension to the EU-US Data Privacy Framework or the UK International Data Transfer Addendum.
        </p>
        <h2>How long we keep it</h2>
        <p>
          Account data for as long as you are a customer and 6 years afterwards for tax records. Booking records for as long as the operator's licence requires (at least 12 months) and then for the retention period the operator sets, after which passenger details are anonymised automatically.
        </p>
        <h2>Your rights</h2>
        <p>
          You can ask for a copy of your data, to correct it, to erase it, to restrict or object to its use, and to move it. Passengers should contact the operator they booked with first. Email {CONTACT}. You can also complain to the Information Commissioner's Office at ico.org.uk.
        </p>
      </>
    ),
  },
  terms: {
    title: "Terms of service",
    body: (
      <>
        <p>These terms are an agreement between {COMPANY} and the business that subscribes to the service (you). By creating an account you accept them on behalf of your business.</p>
        <h2>The service</h2>
        <p>{COMPANY} provides online booking, dispatch, driver and reporting software. You are responsible for running your private hire or taxi operation, including holding the licences it needs and meeting their conditions. {COMPANY} helps you keep records and checks but does not replace your own checks.</p>
        <h2>Trial, plans and payment</h2>
        <p>New accounts get a free trial. After it, a paid plan is needed to keep taking bookings. Plans are billed monthly in advance, exclusive of VAT, and renew until cancelled. You can cancel at any time; the plan runs to the end of the period you paid for.</p>
        <h2>Your data</h2>
        <p>You own the data you put into {COMPANY}. You can export it at any time. We process personal data in it only on your instructions under our <Link to="/legal/dpa">data processing terms</Link>.</p>
        <h2>Acceptable use</h2>
        <p>Don't use the service unlawfully, try to break its security, or resell it without our agreement.</p>
        <h2>Availability and support</h2>
        <p>We aim for the service to be available around the clock and give notice of planned maintenance. Support is by email; Pro plans get priority.</p>
        <h2>Liability</h2>
        <p>Nothing limits liability that cannot be limited by law. Otherwise our total liability in any 12 months is limited to the fees you paid in that period, and we are not liable for indirect losses or lost profits.</p>
        <h2>Ending the agreement</h2>
        <p>Either side may end it at the end of a billing period. We may suspend accounts that don't pay or breach these terms. After closure we keep your data for 30 days so you can export it, then delete it.</p>
        <h2>Law</h2>
        <p>These terms are governed by the law of England and Wales.</p>
      </>
    ),
  },
  dpa: {
    title: "Data processing terms",
    body: (
      <>
        <p>These terms form part of the agreement between {COMPANY} (processor) and the operator (controller) and meet Article 28 of the UK GDPR.</p>
        <h2>Scope</h2>
        <p>Subject matter: providing booking and dispatch software. Duration: the length of the subscription. Data subjects: passengers, drivers and operator staff. Data: names, contact details, addresses and journeys, driver licence and vehicle details, driver location while online.</p>
        <h2>Our commitments</h2>
        <ul>
          <li>Process personal data only on the operator's documented instructions.</li>
          <li>Ensure staff with access are bound by confidentiality.</li>
          <li>Apply appropriate security: encryption in transit, hashed credentials, role-based access, tenant isolation and audit logging.</li>
          <li>Use only the sub-processors listed in our privacy notice and tell operators before adding new ones.</li>
          <li>Help the operator respond to data subject requests (the service includes subject access, erasure and export tools).</li>
          <li>Notify the operator without undue delay after becoming aware of a personal data breach.</li>
          <li>Delete or return personal data at the end of the service, at the operator's choice.</li>
          <li>Make available information needed to show compliance and allow reasonable audits.</li>
        </ul>
      </>
    ),
  },
  cookies: {
    title: "Cookies",
    body: (
      <>
        <p>{COMPANY} does not use advertising or tracking cookies.</p>
        <p>To keep you signed in we store a session token in your browser's local storage. It is strictly necessary for the service to work, so it does not need consent. Map tiles are loaded from our map provider, which may receive your IP address to deliver them.</p>
        <p>If we add analytics in the future we will ask for your consent first.</p>
      </>
    ),
  },
};

export default function Legal() {
  const { doc } = useParams();
  const page = DOCS[doc] || DOCS.privacy;
  return (
    <div className="k-public">
      <SiteNav />
      <article className="k-legal">
        <h1>{page.title}</h1>
        <p className="k-muted">Last updated {UPDATED}</p>
        <div style={{ marginTop: 14 }}>
          <Notice tone="amber">Template text: have it reviewed by a UK solicitor and add your registered company details and ICO number before launch.</Notice>
        </div>
        <div style={{ marginTop: 18 }}>{page.body}</div>
      </article>
      <SiteFooter />
    </div>
  );
}
