import { Search } from "lucide-react";
import { useState } from "react";
import { Input } from "../../components/kit";
import { SiteFooter, SiteNav } from "../../components/Site";

const TOPICS = [
  {
    section: "Getting started",
    items: [
      ["Set up in five steps", "1. Add your operator licence under Settings → Licensing & tax. 2. Check your tariff under Settings → Fares & tariff and price a test journey. 3. Add your drivers with their PHV badge, DBS, MOT, plate and insurance. 4. Give drivers the driver app link and their PIN. 5. Share your booking page link from Settings → Branding & online booking."],
      ["Invite your dispatchers", "Settings → Staff → Add staff. Dispatchers can take bookings and run the fleet; admins can also change settings; owners manage billing."],
      ["Try it with demo data", "Use “Try the live demo” on the home page to sign in to a sample London operator."],
    ],
  },
  {
    section: "Dispatch",
    items: [
      ["How auto-allocation chooses a driver", "FleetLine offers the job to an available driver in the right vehicle class whose licences are all in date, nearest to the pick-up when their location is known, otherwise the best rated."],
      ["Pre-bookings", "A booking more than 30 minutes ahead is held as Pre-booked and released to dispatch 20 minutes before pick-up, when a driver is allocated automatically."],
      ["Reallocating or cancelling", "Open the job from the queue or Bookings list. Choose another driver or Best available, or cancel with a reason. The passenger is texted."],
      ["Waiting time", "When the driver marks Arrived, waiting time starts. Minutes beyond your free allowance are added to the fare when the passenger is on board."],
    ],
  },
  {
    section: "Licensing and compliance",
    items: [
      ["Which documents are tracked?", "PHV driver licence (badge), DVLA licence, enhanced DBS, right to work, PHV vehicle licence (plate), MOT, hire & reward insurance and V5C."],
      ["When is a driver blocked?", "If a required document is missing or expired, if their badge or plate is from a different licensing authority from yours, or if you suspend them. Blocked drivers cannot go online or be allocated."],
      ["Booking records for licensing officers", "Every booking stores who took it, when, the journey, the driver's badge, vehicle registration and plate, and the fare quoted. Export them from Bookings → Export CSV."],
    ],
  },
  {
    section: "Fares, accounts and billing",
    items: [
      ["Fixed prices and airport fees", "Settings → Fares & tariff. A fixed price matches on a postcode district (e.g. N1C) or a word in the address, in either direction."],
      ["Monthly invoices for account customers", "Accounts & invoices → Invoice. All completed, uninvoiced jobs in the period are billed, with VAT shown if you are VAT registered. Print or save as PDF."],
      ["Changing your FleetLine plan", "Plan & billing (owners only). Upgrades apply immediately."],
    ],
  },
  {
    section: "Privacy",
    items: [
      ["A passenger asks for their data", "Privacy & audit → Passenger requests. Search by mobile or email and download the file to send them. You have one month to reply."],
      ["A passenger asks to be erased", "Use Erase on the same screen. Records inside your licensing retention period are kept until it ends and then anonymised automatically."],
    ],
  },
];

export default function Help() {
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  return (
    <div className="k-public">
      <SiteNav />
      <div className="k-legal">
        <h1>Help centre</h1>
        <p className="k-muted">Answers for operators, dispatchers and drivers. Still stuck? Email support@fleetline.app.</p>
        <div className="k-row" style={{ margin: "18px 0" }}>
          <Search size={17} className="k-muted" />
          <Input placeholder="Search help" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {TOPICS.map((t) => {
          const items = t.items.filter(([h, b]) => !term || `${h} ${b}`.toLowerCase().includes(term));
          if (!items.length) return null;
          return (
            <section key={t.section}>
              <h2>{t.section}</h2>
              <div className="k-stack" style={{ gap: 8 }}>
                {items.map(([h, b]) => (
                  <details key={h} className="k-card" style={{ padding: "12px 14px" }} open={Boolean(term)}>
                    <summary style={{ fontWeight: 600, cursor: "pointer" }}>{h}</summary>
                    <p style={{ marginTop: 8 }}>{b}</p>
                  </details>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <SiteFooter />
    </div>
  );
}
