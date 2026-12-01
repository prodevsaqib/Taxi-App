import { Building2, FileText, Plus, Printer } from "lucide-react";
import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Button, Card, Drawer, Empty, ErrorNotice, Field, Input, Modal, Notice, PageHeader, Pill, Spinner, Tabs, Toggle, usePolling, useToast } from "../../components/kit";
import { api } from "../../lib/api";
import { date, money } from "../../lib/format";

const BLANK = { name: "", contactName: "", email: "", phone: "", billingAddress: "", paymentTermsDays: 30, discountPercent: 0, poRequired: false, notes: "", active: true };

function monthRange(offset) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  const f = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { from: f(start), to: f(end) };
}

/** Printable VAT invoice (opens the browser's print dialog; save as PDF from there). */
function printInvoice(inv, company, market) {
  const w = window.open("", "_blank", "width=820,height=1000");
  if (!w) return;
  const rows = inv.lines
    .map((l) => `<tr><td>${date(l.date, market)}</td><td>${l.bookingId}</td><td>${l.passenger}</td><td>${l.route}${l.reference ? `<br><small>Ref ${l.reference}</small>` : ""}</td><td style="text-align:right">${money(l.amount, market)}</td></tr>`)
    .join("");
  w.document.write(`<!doctype html><html><head><title>${inv.id}</title><style>
    body{font:14px/1.45 system-ui,sans-serif;color:#0f172a;margin:40px}h1{font-size:26px;margin:0}table{width:100%;border-collapse:collapse;margin-top:20px}
    th,td{padding:8px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top}th{font-size:12px;text-transform:uppercase;color:#64748b}
    .top{display:flex;justify-content:space-between;gap:20px}.tot{margin-left:auto;width:280px;margin-top:16px}.tot div{display:flex;justify-content:space-between;padding:4px 0}
    .muted{color:#64748b}</style></head><body>
    <div class="top"><div><h1>Invoice</h1><div class="muted">${inv.id}</div></div>
    <div style="text-align:right"><strong>${company.name}</strong><br>${company.address || ""}${company.postcode ? `<br>${company.postcode}` : ""}<br>${company.email || ""}
    ${inv.vat?.number ? `<br>VAT no. ${inv.vat.number}` : ""}${company.licensing?.operatorLicenceNumber ? `<br>PHV operator licence ${company.licensing.operatorLicenceNumber}` : ""}</div></div>
    <div class="top" style="margin-top:24px"><div><strong>Bill to</strong><br>${inv.accountName}<br>${(inv.billingAddress || "").replace(/\n/g, "<br>")}</div>
    <div style="text-align:right">Issued ${date(inv.issuedAt, market)}<br>Due ${date(inv.dueAt, market)}<br>Period ${date(inv.periodFrom, market)} – ${date(inv.periodTo, market)}</div></div>
    <table><thead><tr><th>Date</th><th>Booking</th><th>Passenger</th><th>Journey</th><th style="text-align:right">Amount</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="tot">${inv.vat?.rate ? `<div><span>Net</span><span>${money(inv.net, market)}</span></div><div><span>VAT ${inv.vat.rate}%</span><span>${money(inv.vat.amount, market)}</span></div>` : ""}
    <div style="font-weight:700;border-top:2px solid #0f172a;margin-top:4px;padding-top:8px"><span>Total</span><span>${money(inv.total, market)}</span></div></div>
    <script>window.onload=()=>window.print()</script></body></html>`);
  w.document.close();
}

export default function Accounts() {
  const { company, market, role } = useOutletContext();
  const toast = useToast();
  const canEdit = ["owner", "admin"].includes(role);
  const [tab, setTab] = useState("accounts");
  const accounts = usePolling(() => api.accounts(), [], 0);
  const invoices = usePolling(() => api.invoices(), [], 0);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(BLANK);
  const [invoiceFor, setInvoiceFor] = useState(null);
  const [period, setPeriod] = useState(monthRange(-1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const openEdit = (a) => {
    setEditing(a || "new");
    setForm(a ? { ...BLANK, ...a } : BLANK);
    setError(null);
  };

  async function saveAccount() {
    setBusy(true);
    setError(null);
    try {
      if (editing === "new") await api.createAccount(form);
      else await api.updateAccount(editing.id, form);
      toast("Account saved");
      setEditing(null);
      accounts.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function createInvoice() {
    setBusy(true);
    setError(null);
    try {
      const inv = await api.createInvoice(invoiceFor.id, period);
      toast(`Invoice ${inv.id} created · ${inv.totalFormatted}`);
      setInvoiceFor(null);
      invoices.reload();
      setTab("invoices");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function setInvoiceStatus(inv, status) {
    try {
      await api.setInvoiceStatus(inv.id, status);
      invoices.reload();
      toast(`Invoice marked ${status}`);
    } catch (err) {
      toast(err.message, "red");
    }
  }

  return (
    <div className="k-page">
      <PageHeader
        title="Accounts & invoices"
        subtitle="Business customers book on account and get one VAT invoice a month."
        actions={canEdit && (
          <Button icon={Plus} onClick={() => openEdit(null)}>
            New account
          </Button>
        )}
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "accounts", label: "Accounts", count: accounts.data?.length },
          { value: "invoices", label: "Invoices", count: invoices.data?.length },
        ]}
      />

      {tab === "accounts" && (
        <Card padded={false}>
          <ErrorNotice error={accounts.error} onRetry={accounts.reload} />
          {accounts.loading && !accounts.data ? (
            <Spinner />
          ) : accounts.data?.length ? (
            <div className="k-table-wrap">
              <table className="k-table k-table-cards">
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Contact</th>
                    <th>Terms</th>
                    <th>Discount</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {accounts.data.map((a) => (
                    <tr key={a.id}>
                      <td data-label="Account">
                        <strong>{a.name}</strong>
                        <div className="k-muted k-small k-mono">{a.id}</div>
                      </td>
                      <td data-label="Contact">
                        {a.contactName || "—"}
                        <div className="k-muted k-small">{a.email}</div>
                      </td>
                      <td data-label="Terms">{a.paymentTermsDays} days</td>
                      <td data-label="Discount">{a.discountPercent ? `${a.discountPercent}%` : "—"}</td>
                      <td data-label="Status">
                        <Pill tone={a.active ? "green" : "gray"}>{a.active ? "Active" : "Closed"}</Pill>
                      </td>
                      <td data-label="">
                        {canEdit && (
                          <div className="k-row" style={{ justifyContent: "flex-end" }}>
                            <Button size="sm" variant="secondary" icon={FileText} onClick={() => setInvoiceFor(a)}>
                              Invoice
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => openEdit(a)}>
                              Edit
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty icon={Building2} title="No account customers yet" action={canEdit && <Button size="sm" icon={Plus} onClick={() => openEdit(null)}>Add an account</Button>}>
              Hotels, offices, schools and care homes usually book on account.
            </Empty>
          )}
        </Card>
      )}

      {tab === "invoices" && (
        <Card padded={false}>
          <ErrorNotice error={invoices.error} onRetry={invoices.reload} />
          {invoices.loading && !invoices.data ? (
            <Spinner />
          ) : invoices.data?.length ? (
            <div className="k-table-wrap">
              <table className="k-table k-table-cards">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Account</th>
                    <th>Period</th>
                    <th>Due</th>
                    <th>Status</th>
                    <th className="k-num">Total</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {invoices.data.map((inv) => (
                    <tr key={inv.id}>
                      <td data-label="Invoice" className="k-mono">
                        {inv.id}
                      </td>
                      <td data-label="Account">{inv.accountName}</td>
                      <td data-label="Period">
                        {date(inv.periodFrom, market)} – {date(inv.periodTo, market)}
                      </td>
                      <td data-label="Due">{date(inv.dueAt, market)}</td>
                      <td data-label="Status">
                        <Pill status={inv.status} />
                      </td>
                      <td data-label="Total" className="k-num k-strong">
                        {money(inv.total, market)}
                      </td>
                      <td data-label="">
                        <div className="k-row" style={{ justifyContent: "flex-end" }}>
                          <Button size="sm" variant="secondary" icon={Printer} onClick={() => printInvoice(inv, company, market)}>
                            Print / PDF
                          </Button>
                          {canEdit && inv.status === "unpaid" && (
                            <Button size="sm" variant="ghost" onClick={() => setInvoiceStatus(inv, "paid")}>
                              Mark paid
                            </Button>
                          )}
                          {canEdit && inv.status !== "void" && (
                            <Button size="sm" variant="ghost" onClick={() => setInvoiceStatus(inv, "void")}>
                              Void
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty icon={FileText} title="No invoices yet">
              Create one from an account to bill its completed jobs.
            </Empty>
          )}
        </Card>
      )}

      {editing && (
        <Drawer
          open
          onClose={() => setEditing(null)}
          title={editing === "new" ? "New account" : editing.name}
          footer={
            <>
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button loading={busy} onClick={saveAccount} disabled={!form.name}>
                Save account
              </Button>
            </>
          }
        >
          {error && <Notice tone="red">{error}</Notice>}
          <div className="k-form-grid">
            <Field label="Business name" required className="k-span-2">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Contact name">
              <Input value={form.contactName || ""} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
            </Field>
            <Field label="Invoice email">
              <Input type="email" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="Phone">
              <Input value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Payment terms (days)">
              <Input type="number" min={0} max={90} value={form.paymentTermsDays} onChange={(e) => setForm({ ...form, paymentTermsDays: e.target.value })} />
            </Field>
            <Field label="Discount %">
              <Input type="number" min={0} max={50} value={form.discountPercent} onChange={(e) => setForm({ ...form, discountPercent: e.target.value })} />
            </Field>
            <Field label="Purchase order">
              <Toggle checked={form.poRequired} onChange={(c) => setForm({ ...form, poRequired: c })} label="PO / reference required" />
            </Field>
            <Field label="Billing address" className="k-span-2">
              <textarea className="k-input" value={form.billingAddress || ""} onChange={(e) => setForm({ ...form, billingAddress: e.target.value })} />
            </Field>
            {editing !== "new" && (
              <Field label="Status">
                <Toggle checked={form.active} onChange={(c) => setForm({ ...form, active: c })} label={form.active ? "Active" : "Closed"} />
              </Field>
            )}
          </div>
        </Drawer>
      )}

      <Modal
        open={Boolean(invoiceFor)}
        onClose={() => setInvoiceFor(null)}
        title={`Invoice ${invoiceFor?.name || ""}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setInvoiceFor(null)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={createInvoice}>
              Create invoice
            </Button>
          </>
        }
      >
        {error && <Notice tone="red">{error}</Notice>}
        <p className="k-muted">Bills every completed account job in the period that has not been invoiced yet.</p>
        <div className="k-row-wrap">
          <Button size="sm" variant="secondary" onClick={() => setPeriod(monthRange(-1))}>
            Last month
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setPeriod(monthRange(0))}>
            This month
          </Button>
        </div>
        <div className="k-form-grid">
          <Field label="From">
            <Input type="date" value={period.from} onChange={(e) => setPeriod({ ...period, from: e.target.value })} />
          </Field>
          <Field label="To">
            <Input type="date" value={period.to} onChange={(e) => setPeriod({ ...period, to: e.target.value })} />
          </Field>
        </div>
        {company.tax?.registered ? <p className="k-small k-muted">VAT at {company.tax.rate}% is shown on the invoice (VAT no. {company.tax.number}).</p> : <p className="k-small k-muted">You are not set up as VAT registered, so no VAT is shown.</p>}
      </Modal>
    </div>
  );
}
