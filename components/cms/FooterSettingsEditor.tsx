'use client';

import { useState } from 'react';
import Footer from '@/components/storefront/Footer';
import {
  isSafeExternalHttpsUrl,
  type HomepageFooterSettings,
  type HomepageFooterSocialNetwork,
  type HomepageThemeSettings,
} from '@/lib/cms/homepage-document';

type Destination = { href: string; label: string };
type PreviewSize = 'desktop' | 'mobile';

const INPUT_CLASS =
  'mt-1 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 py-2.5 text-sm text-[#171916] outline-none transition-colors focus:border-[#1c4532] focus:ring-2 focus:ring-[#1c4532]/20 dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee] dark:focus:border-[#3d7a5c]';
const LABEL_CLASS = 'block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]';
const SOCIAL_NETWORKS: Array<{ value: HomepageFooterSocialNetwork; label: string }> = [
  { value: 'facebook', label: 'Facebook' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'twitter', label: 'X / Twitter' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'pinterest', label: 'Pinterest' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'other', label: 'Other' },
];

export default function FooterSettingsEditor({
  settings,
  themeSettings,
  destinations,
  onChange,
}: {
  settings: HomepageFooterSettings;
  themeSettings: HomepageThemeSettings;
  destinations: Destination[];
  onChange: (settings: HomepageFooterSettings) => void;
}) {
  const [previewSize, setPreviewSize] = useState<PreviewSize>('desktop');

  function update(changes: Partial<HomepageFooterSettings>) {
    onChange({ ...settings, ...changes });
  }

  function updateColumn(index: number, changes: Partial<HomepageFooterSettings['columns'][number]>) {
    update({
      columns: settings.columns.map((column, itemIndex) =>
        itemIndex === index ? { ...column, ...changes } : column
      ),
    });
  }

  function updateLink(
    columnIndex: number,
    linkIndex: number,
    changes: Partial<HomepageFooterSettings['columns'][number]['links'][number]>
  ) {
    update({
      columns: settings.columns.map((column, itemIndex) =>
        itemIndex === columnIndex
          ? {
              ...column,
              links: column.links.map((link, index) =>
                index === linkIndex ? { ...link, ...changes } : link
              ),
            }
          : column
      ),
    });
  }

  function moveColumn(index: number, offset: -1 | 1) {
    const target = index + offset;
    if (target < 0 || target >= settings.columns.length) return;
    const columns = [...settings.columns];
    [columns[index], columns[target]] = [columns[target], columns[index]];
    update({ columns });
  }

  function moveLink(columnIndex: number, linkIndex: number, offset: -1 | 1) {
    const column = settings.columns[columnIndex];
    const target = linkIndex + offset;
    if (!column || target < 0 || target >= column.links.length) return;
    const links = [...column.links];
    [links[linkIndex], links[target]] = [links[target], links[linkIndex]];
    updateColumn(columnIndex, { links });
  }

  function updateSocial(
    index: number,
    changes: Partial<HomepageFooterSettings['social_links'][number]>
  ) {
    update({
      social_links: settings.social_links.map((social, socialIndex) =>
        socialIndex === index ? { ...social, ...changes } : social
      ),
    });
  }

  function addSocial() {
    const network = SOCIAL_NETWORKS.find(
      (option) => !settings.social_links.some((social) => social.network === option.value)
    )?.value;
    if (!network || settings.social_links.length >= SOCIAL_NETWORKS.length) return;
    const label = SOCIAL_NETWORKS.find((option) => option.value === network)?.label ?? 'Other';
    update({
      social_links: [
        ...settings.social_links,
        { network, label, url: '', visible: true },
      ],
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 sm:p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <div>
          <h2 className="text-[16px] font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">Brand settings</h2>
          <p className="mt-1 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
            Update your storefront brand name, description, contact details, and copyright line.
          </p>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <TextField
            label="Brand name"
            value={settings.brand_name}
            maxLength={120}
            onChange={(brand_name) => update({ brand_name })}
          />
          <TextField
            label="Brand logo URL (optional, HTTPS)"
            value={settings.brand_logo_url}
            maxLength={2048}
            placeholder="https://"
            onChange={(brand_logo_url) => update({ brand_logo_url })}
          />
          <TextField
            label="Brand description"
            value={settings.brand_description}
            maxLength={500}
            multiline
            onChange={(brand_description) => update({ brand_description })}
          />
          <div className="flex flex-col gap-3 self-center">
            <CheckField label="Show footer" checked={settings.visible} onChange={(visible) => update({ visible })} />
            <CheckField label="Show brand block" checked={settings.brand_visible} onChange={(brand_visible) => update({ brand_visible })} />
          </div>
          <TextField
            label="Contact email (optional)"
            value={settings.contact_email}
            maxLength={254}
            onChange={(contact_email) => update({ contact_email })}
          />
          <TextField
            label="Contact phone (optional)"
            value={settings.contact_phone}
            maxLength={40}
            onChange={(contact_phone) => update({ contact_phone })}
          />
          <TextField
            label="Copyright text"
            value={settings.copyright}
            maxLength={200}
            onChange={(copyright) => update({ copyright })}
          />
          <TextField
            label="Payment information (optional)"
            value={settings.payment_text}
            maxLength={160}
            onChange={(payment_text) => update({ payment_text })}
          />
        </div>
      </section>

      <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 sm:p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">Footer columns &amp; clickable links</h2>
            <p className="mt-1 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
              Configure Shop, Support, and Information links using internal paths (e.g. /contact) or HTTPS URLs.
            </p>
          </div>
          <button
            type="button"
            disabled={settings.columns.length >= 4}
            onClick={() => update({
              columns: [...settings.columns, { title: '', links: [], visible: true }],
            })}
            className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-3.5 text-[13px] font-medium text-[#171916] hover:bg-[#efefeb] disabled:opacity-40 dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee] dark:hover:bg-[#212522] cursor-pointer"
          >
            Add column
          </button>
        </div>
        <div className="mt-4 space-y-4">
          {settings.columns.map((column, columnIndex) => (
            <fieldset key={`${column.title}-${columnIndex}`} className="rounded-lg border border-[#e5e5e0] p-4 dark:border-[#2a2f2c]">
              <legend className="px-1.5 text-[12px] font-semibold text-[#5c615a] dark:text-[#9aa097]">
                Column {columnIndex + 1}
              </legend>
              <div className="flex flex-wrap items-end gap-2">
                <TextField
                  label="Column heading"
                  value={column.title}
                  maxLength={60}
                  onChange={(title) => updateColumn(columnIndex, { title })}
                />
                <CheckField
                  label="Show column"
                  checked={column.visible}
                  onChange={(visible) => updateColumn(columnIndex, { visible })}
                />
                <button type="button" onClick={() => moveColumn(columnIndex, -1)} disabled={columnIndex === 0} aria-label={`Move column ${columnIndex + 1} up`} className="min-h-10 rounded border border-gray-300 px-3 text-sm disabled:opacity-40">↑</button>
                <button type="button" onClick={() => moveColumn(columnIndex, 1)} disabled={columnIndex === settings.columns.length - 1} aria-label={`Move column ${columnIndex + 1} down`} className="min-h-10 rounded border border-gray-300 px-3 text-sm disabled:opacity-40">↓</button>
                <button
                  type="button"
                  onClick={() => update({ columns: settings.columns.filter((_, index) => index !== columnIndex) })}
                  className="min-h-10 rounded border border-red-200 px-3 text-sm text-red-700"
                >
                  Remove column
                </button>
              </div>

              <div className="mt-4 space-y-3">
                {column.links.map((link, linkIndex) => {
                  const destinationListId = `footer-link-destinations-${columnIndex}-${linkIndex}`;
                  const destinationIsAvailable = destinations.some(
                    (destination) => destination.href === link.href
                  ) || isSafeExternalHttpsUrl(link.href);
                  return (
                    <div key={`${link.href}-${linkIndex}`} className="rounded-lg bg-[#f6f6f4] p-3.5 dark:bg-[#212522]">
                      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                        <TextField
                          label="Link label"
                          value={link.label}
                          maxLength={60}
                          onChange={(label) => updateLink(columnIndex, linkIndex, { label })}
                        />
                        <label className={LABEL_CLASS}>
                          Destination
                          <input
                            type="text"
                            value={link.href}
                            list={destinationListId}
                            maxLength={2048}
                            placeholder="/products or https://example.com"
                            onChange={(event) => updateLink(columnIndex, linkIndex, { href: event.target.value })}
                            className={INPUT_CLASS}
                          />
                          <datalist id={destinationListId}>
                            {destinations.map((destination) => (
                              <option key={destination.href} value={destination.href}>{destination.label}</option>
                            ))}
                          </datalist>
                          {!destinationIsAvailable && (
                            <span className="mt-1 block text-xs text-amber-700">
                              This link is unavailable or must use a valid HTTPS URL.
                            </span>
                          )}
                        </label>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <CheckField
                          label="Show link"
                          checked={link.visible}
                          disabled={!destinationIsAvailable && !link.visible}
                          onChange={(visible) => updateLink(columnIndex, linkIndex, { visible })}
                        />
                        <div className="flex gap-2">
                          <button type="button" onClick={() => moveLink(columnIndex, linkIndex, -1)} disabled={linkIndex === 0} aria-label={`Move ${link.label} up`} className="min-h-9 rounded border border-gray-300 px-3 text-sm disabled:opacity-40">↑</button>
                          <button type="button" onClick={() => moveLink(columnIndex, linkIndex, 1)} disabled={linkIndex === column.links.length - 1} aria-label={`Move ${link.label} down`} className="min-h-9 rounded border border-gray-300 px-3 text-sm disabled:opacity-40">↓</button>
                          <button
                            type="button"
                            onClick={() => updateColumn(columnIndex, {
                              links: column.links.filter((_, index) => index !== linkIndex),
                            })}
                            className="min-h-9 rounded border border-red-200 px-3 text-sm text-red-700"
                          >
                            Remove link
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <button
                  type="button"
                  disabled={column.links.length >= 8 || destinations.length === 0}
                  onClick={() => {
                    const destination = destinations[0];
                    if (!destination) return;
                    updateColumn(columnIndex, {
                      links: [
                        ...column.links,
                        { label: destination.label, href: destination.href, visible: true },
                      ],
                    });
                  }}
                  className="min-h-9 rounded border border-gray-300 px-3 text-sm disabled:opacity-40"
                >
                  Add link
                </button>
              </div>
            </fieldset>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 sm:p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">Social media links</h2>
            <p className="mt-1 text-[13px] text-[#5c615a] dark:text-[#9aa097]">Connect Facebook, Instagram, X / Twitter, and other HTTPS profile URLs.</p>
          </div>
          <button
            type="button"
            disabled={settings.social_links.length >= SOCIAL_NETWORKS.length}
            onClick={addSocial}
            className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-3.5 text-[13px] font-medium text-[#171916] hover:bg-[#efefeb] disabled:opacity-40 dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee] dark:hover:bg-[#212522] cursor-pointer"
          >
            Add social profile
          </button>
        </div>
        <CheckField
          label="Show social icons"
          checked={settings.social_visible}
          onChange={(social_visible) => update({ social_visible })}
        />
        <div className="mt-3 space-y-3">
          {settings.social_links.map((social, index) => (
            <div key={social.network} className="grid gap-3 rounded-lg border border-[#e5e5e0] p-3.5 dark:border-[#2a2f2c] sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:items-end">
              <label className={LABEL_CLASS}>
                Platform
                <select
                  value={social.network}
                  onChange={(event) => {
                    const network = event.target.value as HomepageFooterSocialNetwork;
                    const label = SOCIAL_NETWORKS.find((option) => option.value === network)?.label ?? 'Other';
                    updateSocial(index, { network, label });
                  }}
                  className={INPUT_CLASS}
                >
                  {SOCIAL_NETWORKS.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                      disabled={option.value !== social.network && settings.social_links.some((item) => item.network === option.value)}
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <TextField
                label="HTTPS profile URL"
                value={social.url}
                maxLength={2048}
                placeholder="https://"
                onChange={(url) => updateSocial(index, { url })}
              />
              <button
                type="button"
                onClick={() => update({
                  social_links: settings.social_links.filter((_, itemIndex) => itemIndex !== index),
                })}
                className="min-h-10 rounded border border-red-200 px-3 text-sm text-red-700"
              >
                Remove
              </button>
              <CheckField
                label="Show this icon"
                checked={social.visible}
                onChange={(visible) => updateSocial(index, { visible })}
              />
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 sm:p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <h2 className="text-[16px] font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">Design and colour</h2>
        <p className="mt-1 text-[13px] text-[#5c615a] dark:text-[#9aa097]">Use the picker or enter a six-digit hexadecimal color.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <ColorField label="Footer background" value={settings.background_color} onChange={(background_color) => update({ background_color })} />
          <ColorField label="Column heading" value={settings.heading_color} onChange={(heading_color) => update({ heading_color })} />
          <ColorField label="Link" value={settings.link_color} onChange={(link_color) => update({ link_color })} />
          <ColorField label="Link hover" value={settings.link_hover_color} onChange={(link_hover_color) => update({ link_hover_color })} />
          <ColorField label="Brand name" value={settings.brand_name_color} onChange={(brand_name_color) => update({ brand_name_color })} />
          <ColorField label="Brand description" value={settings.brand_description_color} onChange={(brand_description_color) => update({ brand_description_color })} />
          <ColorField label="Social icon" value={settings.social_icon_color} onChange={(social_icon_color) => update({ social_icon_color })} />
          <ColorField label="Divider" value={settings.divider_color} onChange={(divider_color) => update({ divider_color })} />
          <ColorField label="Copyright and payment text" value={settings.text_color} onChange={(text_color) => update({ text_color })} />
          <SelectField label="Font size" value={String(settings.font_size)} options={[12, 14, 16, 18, 20, 22, 24].map((value) => ({ value: String(value), label: `${value}px` }))} onChange={(value) => update({ font_size: Number(value) })} />
          <SelectField label="Font weight" value={String(settings.font_weight)} options={[400, 500, 600, 700].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => update({ font_weight: Number(value) as HomepageFooterSettings['font_weight'] })} />
          <SelectField label="Column spacing" value={String(settings.column_spacing)} options={[8, 12, 16, 20, 24, 32, 40, 48, 56, 64].map((value) => ({ value: String(value), label: `${value}px` }))} onChange={(value) => update({ column_spacing: Number(value) })} />
          <SelectField label="Top padding" value={String(settings.padding_top)} options={[16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96].map((value) => ({ value: String(value), label: `${value}px` }))} onChange={(value) => update({ padding_top: Number(value) })} />
          <SelectField label="Bottom padding" value={String(settings.padding_bottom)} options={[16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96].map((value) => ({ value: String(value), label: `${value}px` }))} onChange={(value) => update({ padding_bottom: Number(value) })} />
          <SelectField label="Border radius" value={String(settings.border_radius)} options={[0, 4, 8, 12, 16, 20, 24].map((value) => ({ value: String(value), label: `${value}px` }))} onChange={(value) => update({ border_radius: Number(value) })} />
        </div>
      </section>

      <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 sm:p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <h2 className="text-[16px] font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">Responsive layout</h2>
        <p className="mt-1 text-[13px] text-[#5c615a] dark:text-[#9aa097]">Column counts and alignment respond to the footer preview width.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SelectField label="Desktop columns" value={String(settings.desktop_columns)} options={[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => update({ desktop_columns: Number(value) })} />
          <SelectField label="Tablet columns" value={String(settings.tablet_columns)} options={[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => update({ tablet_columns: Number(value) })} />
          <SelectField label="Mobile columns" value={String(settings.mobile_columns)} options={[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => update({ mobile_columns: Number(value) })} />
          <SelectField label="Desktop text alignment" value={settings.desktop_alignment} options={alignmentOptions} onChange={(desktop_alignment) => update({ desktop_alignment: desktop_alignment as HomepageFooterSettings['desktop_alignment'] })} />
          <SelectField label="Tablet text alignment" value={settings.tablet_alignment} options={alignmentOptions} onChange={(tablet_alignment) => update({ tablet_alignment: tablet_alignment as HomepageFooterSettings['tablet_alignment'] })} />
          <SelectField label="Mobile text alignment" value={settings.mobile_alignment} options={alignmentOptions} onChange={(mobile_alignment) => update({ mobile_alignment: mobile_alignment as HomepageFooterSettings['mobile_alignment'] })} />
        </div>
      </section>

      <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 sm:p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">Live footer preview</h2>
            <p className="mt-1 text-[13px] text-[#5c615a] dark:text-[#9aa097]">Uses the exact storefront Footer component with your current settings.</p>
          </div>
          <div className="flex gap-2" role="group" aria-label="Footer preview size">
            {(['desktop', 'mobile'] as const).map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={previewSize === size}
                onClick={() => setPreviewSize(size)}
                className={`min-h-9 rounded-lg border px-3.5 text-[13px] font-medium cursor-pointer ${
                  previewSize === size
                    ? 'border-[#1c4532] bg-[#1c4532] text-white dark:border-[#3d7a5c] dark:bg-[#3d7a5c]'
                    : 'border-[#e5e5e0] bg-white text-[#171916] hover:bg-[#efefeb] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee]'
                }`}
              >
                {size === 'desktop' ? 'Desktop' : 'Mobile'}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-gray-100 p-2 sm:p-4">
          <div
            className="mx-auto overflow-hidden rounded-md border border-gray-300 bg-white shadow-sm"
            style={{
              width: previewSize === 'mobile' ? 390 : '100%',
              maxWidth: '100%',
              minWidth: previewSize === 'desktop' ? 640 : undefined,
            }}
          >
            <Footer
              settings={settings}
              themeSettings={themeSettings}
              usePublishedSettings={false}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

function TextField({
  label,
  value,
  maxLength,
  placeholder,
  multiline = false,
  onChange,
}: {
  label: string;
  value: string;
  maxLength: number;
  placeholder?: string;
  multiline?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className={`${LABEL_CLASS} block`}>
      {label}
      {multiline ? (
        <textarea
          value={value}
          maxLength={maxLength}
          rows={4}
          onChange={(event) => onChange(event.target.value)}
          className={INPUT_CLASS}
        />
      ) : (
        <input
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          className={INPUT_CLASS}
        />
      )}
    </label>
  );
}

function CheckField({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={`flex min-h-10 items-center gap-2 text-[13px] text-[#171916] dark:text-[#f1f2ee] ${disabled ? 'opacity-50' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 accent-[#1c4532] dark:accent-[#3d7a5c]"
      />
      {label}
    </label>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={LABEL_CLASS}>
      {label}
      <span className="mt-1 flex items-center gap-3 rounded-lg border border-[#e5e5e0] bg-white p-2 dark:border-[#2a2f2c] dark:bg-[#111312]">
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 w-10 cursor-pointer border-0 bg-transparent p-0"
          aria-label={`${label} color`}
        />
        <input
          value={value}
          maxLength={7}
          onChange={(event) => onChange(event.target.value)}
          className="font-mono-num min-w-0 flex-1 border-0 bg-transparent text-[13px] font-normal text-[#171916] outline-none dark:text-[#f1f2ee]"
          aria-label={`${label} hexadecimal value`}
          spellCheck={false}
        />
      </span>
    </label>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <label className={LABEL_CLASS}>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className={INPUT_CLASS}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

const alignmentOptions = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
];
