'use client';

import { useState } from 'react';

const DEVICES = [
  { label: 'Desktop', width: 1440 },
  { label: 'Tablet', width: 768 },
  { label: 'Mobile', width: 390 },
] as const;

export default function ResponsiveWebsitePreview() {
  const [selectedWidth, setSelectedWidth] = useState<number>(1440);
  const selectedDevice = DEVICES.find((device) => device.width === selectedWidth);

  return (
    <section aria-label="Responsive website preview">
      <div className="-mx-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
        <div className="flex w-max min-w-full gap-2" role="group" aria-label="Preview device">
          {DEVICES.map((device) => (
            <button
              key={device.width}
              type="button"
              aria-pressed={selectedWidth === device.width}
              onClick={() => setSelectedWidth(device.width)}
              className={`min-h-11 shrink-0 rounded-lg border px-4 py-2 text-sm font-medium ${
                selectedWidth === device.width
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-100'
              }`}
            >
              {device.label}
              <span className="ml-1.5 text-xs opacity-75">{device.width}px</span>
            </button>
          ))}
        </div>
      </div>

      <p className="mb-2 text-sm text-gray-600" aria-live="polite">
        {selectedDevice?.label} viewport - {selectedWidth}px
      </p>

      <div className="w-full min-w-0 overflow-x-auto rounded-xl border border-gray-300 bg-gray-200 p-2 sm:p-4">
        <div
          className="mx-auto"
          style={{ width: `${selectedWidth}px`, maxWidth: 'none' }}
        >
          <iframe
            title={`Remedy Nation homepage preview at ${selectedWidth}px`}
            src="/admin/content/homepage/preview/render"
            className="block border-0 bg-white shadow-lg"
            style={{ width: `${selectedWidth}px`, height: '78vh', minHeight: '640px' }}
            referrerPolicy="same-origin"
          />
        </div>
      </div>
    </section>
  );
}
