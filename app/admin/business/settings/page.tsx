'use client';

import { useMemo, useState } from 'react';
import { validateGSTIN } from '@/lib/erp/gst';
import { GST_RATE_OPTIONS, INDIAN_STATES } from '@/lib/erp/indian-states';
import type { ErpRole } from '@/lib/erp/types';
import { useErpStore } from '@/lib/store/erp-store';
import {
  ErpNotice,
  ErpPageHeader,
  ErpTabs,
  erpBtnPrimary,
  erpInputCls,
  erpLabelCls,
  useMounted,
} from '@/components/erp/ErpUI';

const ROLE_LABELS: Record<ErpRole, { label: string; perms: string }> = {
  admin: { label: 'Administrator', perms: 'Full access to all modules, settings, reversals, and audit logs.' },
  accountant: { label: 'Accountant', perms: 'Invoices, purchases, accounting journals, GST reports, and reconciliation.' },
  sales_staff: { label: 'Sales Staff', perms: 'Quotations, invoices, customer records, and payment receipts.' },
  inventory_manager: { label: 'Inventory Manager', perms: 'Products, stock adjustments, transfers, purchases, and suppliers.' },
  readonly: { label: 'Read-Only', perms: 'View dashboards and reports without modifying financial records.' },
};

const FUTURE_INTEGRATIONS = [
  { name: 'Official GST Portal (GSP / GSP API)', status: 'Not configured' },
  { name: 'E-Invoice IRN Generation', status: 'Not configured' },
  { name: 'E-Way Bill Generation', status: 'Not configured' },
  { name: 'Automated GST Return Filing', status: 'Not configured' },
  { name: 'Bank Statement Auto-Import', status: 'Not configured' },
  { name: 'WhatsApp Invoice Delivery', status: 'Not configured' },
  { name: 'Automated Email Invoice Dispatch', status: 'Not configured' },
];

export default function BusinessSettingsPage() {
  const mounted = useMounted();
  const settings = useErpStore((s) => s.settings);
  const auditLogs = useErpStore((s) => s.auditLogs);
  const updateSettings = useErpStore((s) => s.updateSettings);

  const [tab, setTab] = useState<'profile' | 'gst' | 'documents' | 'inventory' | 'roles' | 'integrations' | 'audit'>('profile');
  const [draft, setDraft] = useState(settings);
  const [notice, setNotice] = useState<string | null>(null);

  const gstinCheck = useMemo(() => (draft.gstin.trim() ? validateGSTIN(draft.gstin) : null), [draft.gstin]);

  const handleSave = () => {
    const st = INDIAN_STATES.find((s) => s.code === draft.state_code);
    updateSettings({ ...draft, state: st?.name || draft.state });
    setNotice('Business settings saved and recorded in the audit log.');
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Business Settings"
        description="Configure Remedy Nation seller profile, GST registration, bank/UPI details, document numbering, inventory rules, roles, and audit logs."
        actions={<button type="button" onClick={handleSave} className={erpBtnPrimary}>Save settings</button>}
      />

      <ErpNotice message={notice} tone="success" onClose={() => setNotice(null)} />

      <div className="mt-5 overflow-x-auto">
        <ErpTabs
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'profile', label: 'Business Profile' },
            { id: 'gst', label: 'GST & Financial' },
            { id: 'documents', label: 'Numbering & PDF' },
            { id: 'inventory', label: 'Inventory Rules' },
            { id: 'roles', label: 'User Permissions' },
            { id: 'integrations', label: 'Integrations' },
            { id: 'audit', label: 'Audit Log', count: mounted ? auditLogs.length : 0 },
          ]}
        />
      </div>

      <section className="mt-4 rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {tab === 'profile' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div><label className={erpLabelCls}>Business name</label><input value={draft.business_name} onChange={(e) => setDraft({ ...draft, business_name: e.target.value })} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>Legal name</label><input value={draft.legal_name} onChange={(e) => setDraft({ ...draft, legal_name: e.target.value })} className={erpInputCls} /></div>
            <div>
              <label className={erpLabelCls}>GSTIN</label>
              <input maxLength={15} value={draft.gstin} onChange={(e) => setDraft({ ...draft, gstin: e.target.value.toUpperCase() })} className={`${erpInputCls} font-mono-num`} placeholder="07ABCDE1234F1Z5" />
              {gstinCheck && (
                <p className={`mt-1 text-[11px] ${gstinCheck.valid ? 'text-[#15803d]' : 'text-[#b91c1c]'}`}>
                  {gstinCheck.valid ? `Valid format/checksum · ${gstinCheck.stateName}` : gstinCheck.errors[0]}
                </p>
              )}
            </div>
            <div className="sm:col-span-2"><label className={erpLabelCls}>Address line 1</label><input value={draft.address_line1} onChange={(e) => setDraft({ ...draft, address_line1: e.target.value })} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>City</label><input value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} className={erpInputCls} /></div>
            <div>
              <label className={erpLabelCls}>State &amp; GST Code</label>
              <select value={draft.state_code} onChange={(e) => setDraft({ ...draft, state_code: e.target.value })} className={erpInputCls}>
                {INDIAN_STATES.map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name}</option>)}
              </select>
            </div>
            <div><label className={erpLabelCls}>PIN code</label><input value={draft.pin_code} onChange={(e) => setDraft({ ...draft, pin_code: e.target.value })} className={`${erpInputCls} font-mono-num`} /></div>
            <div><label className={erpLabelCls}>Phone</label><input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>Email</label><input type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>Website</label><input value={draft.website} onChange={(e) => setDraft({ ...draft, website: e.target.value })} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>Logo URL</label><input value={draft.logo_url} onChange={(e) => setDraft({ ...draft, logo_url: e.target.value })} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>Bank name</label><input value={draft.bank_name} onChange={(e) => setDraft({ ...draft, bank_name: e.target.value })} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>Bank account number</label><input value={draft.bank_account_number} onChange={(e) => setDraft({ ...draft, bank_account_number: e.target.value })} className={`${erpInputCls} font-mono-num`} /></div>
            <div><label className={erpLabelCls}>IFSC code</label><input value={draft.bank_ifsc} onChange={(e) => setDraft({ ...draft, bank_ifsc: e.target.value.toUpperCase() })} className={`${erpInputCls} font-mono-num`} /></div>
            <div><label className={erpLabelCls}>UPI ID (for invoice QR)</label><input value={draft.upi_id} onChange={(e) => setDraft({ ...draft, upi_id: e.target.value })} className={`${erpInputCls} font-mono-num`} placeholder="business@upi" /></div>
            <div><label className={erpLabelCls}>Authorized signatory</label><input value={draft.authorized_signatory_name} onChange={(e) => setDraft({ ...draft, authorized_signatory_name: e.target.value })} className={erpInputCls} /></div>
          </div>
        )}

        {tab === 'gst' && (
          <div className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={erpLabelCls}>GST registration type</label>
              <select value={draft.gst_registration_type} onChange={(e) => setDraft({ ...draft, gst_registration_type: e.target.value as typeof draft.gst_registration_type })} className={erpInputCls}>
                <option value="regular">Regular</option><option value="composition">Composition</option><option value="unregistered">Unregistered</option><option value="overseas">Overseas</option>
              </select>
            </div>
            <div>
              <label className={erpLabelCls}>Default GST rate</label>
              <select value={draft.default_gst_rate} onChange={(e) => setDraft({ ...draft, default_gst_rate: Number(e.target.value) })} className={erpInputCls}>
                {GST_RATE_OPTIONS.map((r) => <option key={r} value={r}>{r}%</option>)}
              </select>
            </div>
            <div><label className={erpLabelCls}>Payment terms (days)</label><input type="number" min="0" value={draft.default_payment_terms_days} onChange={(e) => setDraft({ ...draft, default_payment_terms_days: Number(e.target.value) })} className={`${erpInputCls} font-mono-num`} /></div>
            <div><label className={erpLabelCls}>Financial year start month</label><input type="number" min="1" max="12" value={draft.financial_year_start_month} onChange={(e) => setDraft({ ...draft, financial_year_start_month: Number(e.target.value) })} className={`${erpInputCls} font-mono-num`} /></div>
            <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer"><input type="checkbox" checked={draft.round_off_enabled} onChange={(e) => setDraft({ ...draft, round_off_enabled: e.target.checked })} /><span>Enable invoice round-off to nearest ₹1</span></label>
            <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer"><input type="checkbox" checked={draft.default_tax_inclusive} onChange={(e) => setDraft({ ...draft, default_tax_inclusive: e.target.checked })} /><span>Default to GST-inclusive pricing</span></label>
          </div>
        )}

        {tab === 'documents' && (
          <div className="space-y-4">
            <div className="max-w-md"><label className={erpLabelCls}>Number format template</label><input value={draft.number_format} onChange={(e) => setDraft({ ...draft, number_format: e.target.value })} className={`${erpInputCls} font-mono-num`} /><p className="mt-1 text-[11px] text-[#5c615a]">Tokens: {'{PREFIX}'}, {'{FY}'}, {'{FY_SHORT}'}, {'{SEQ}'}</p></div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(Object.keys(draft.prefixes) as Array<keyof typeof draft.prefixes>).map((k) => (
                <div key={k}>
                  <label className={erpLabelCls}>{k.replace(/_/g, ' ')}</label>
                  <input value={draft.prefixes[k]} onChange={(e) => setDraft({ ...draft, prefixes: { ...draft.prefixes, [k]: e.target.value.toUpperCase() } })} className={`${erpInputCls} font-mono-num`} />
                </div>
              ))}
            </div>
            <div><label className={erpLabelCls}>Default terms &amp; conditions</label><textarea rows={3} value={draft.invoice_terms} onChange={(e) => setDraft({ ...draft, invoice_terms: e.target.value })} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>Invoice footer line</label><input value={draft.invoice_footer} onChange={(e) => setDraft({ ...draft, invoice_footer: e.target.value })} className={erpInputCls} /></div>
          </div>
        )}

        {tab === 'inventory' && (
          <div className="grid max-w-xl grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className={erpLabelCls}>Default low-stock threshold</label><input type="number" min="0" value={draft.low_stock_threshold} onChange={(e) => setDraft({ ...draft, low_stock_threshold: Number(e.target.value) })} className={`${erpInputCls} font-mono-num`} /></div>
            <div>
              <label className={erpLabelCls}>Valuation method</label>
              <select value={draft.inventory_valuation_method} onChange={(e) => setDraft({ ...draft, inventory_valuation_method: e.target.value as typeof draft.inventory_valuation_method })} className={erpInputCls}>
                <option value="weighted_average">Weighted Average</option><option value="fifo">FIFO</option><option value="last_purchase">Last Purchase Price</option>
              </select>
            </div>
            <label className="sm:col-span-2 inline-flex items-center gap-2 text-[13px] cursor-pointer"><input type="checkbox" checked={draft.allow_negative_stock} onChange={(e) => setDraft({ ...draft, allow_negative_stock: e.target.checked })} /><span>Allow negative inventory on invoices (not recommended)</span></label>
          </div>
        )}

        {tab === 'roles' && (
          <div className="space-y-4">
            <p className="text-[13px] text-[#5c615a]">Role-based access policies are enforced server-side in Supabase migration <code>20261229100000_add_erp_gst_system.sql</code>. Configure team member roles there when signed into Supabase.</p>
            <div className="divide-y divide-[#e5e5e0] rounded-lg border border-[#e5e5e0] dark:divide-[#2a2f2c] dark:border-[#2a2f2c]">
              {(Object.keys(ROLE_LABELS) as ErpRole[]).map((role) => (
                <div key={role} className="flex items-start justify-between gap-4 p-4">
                  <div><p className="text-[14px] font-semibold">{ROLE_LABELS[role].label}</p><p className="text-[12px] text-[#5c615a]">{ROLE_LABELS[role].perms}</p></div>
                  <input type="radio" name="activeRole" checked={draft.active_role === role} onChange={() => setDraft({ ...draft, active_role: role })} />
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'integrations' && (
          <div className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
            {FUTURE_INTEGRATIONS.map((intg) => (
              <div key={intg.name} className="flex items-center justify-between gap-4 py-3 text-[13px]">
                <span className="font-medium">{intg.name}</span>
                <span className="text-[12px] text-[#5c615a]">{intg.status}</span>
              </div>
            ))}
            <p className="pt-4 text-[12px] text-[#5c615a]">Government filing and messaging integrations are intentionally kept inactive until authorized API credentials are configured on the server.</p>
          </div>
        )}

        {tab === 'audit' && (
          <div className="overflow-x-auto">
            {auditLogs.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[#5c615a]">No audit events logged yet.</p>
            ) : (
              <table className="w-full border-collapse text-left text-[12.5px]">
                <thead><tr className="border-b border-[#e5e5e0] text-[#5c615a] dark:border-[#2a2f2c]"><th className="py-2">Time</th><th className="py-2">Entity</th><th className="py-2">Action</th><th className="py-2">Summary</th><th className="py-2">Role</th></tr></thead>
                <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                  {auditLogs.slice(0, 60).map((log) => (
                    <tr key={log.id}>
                      <td className="py-2 font-mono-num text-[#5c615a]">{new Date(log.created_at).toLocaleString('en-IN')}</td>
                      <td className="py-2 font-mono-num">{log.entity_type}</td>
                      <td className="py-2 capitalize">{log.action}</td>
                      <td className="py-2">{log.summary}</td>
                      <td className="py-2 capitalize text-[#5c615a]">{log.actor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
