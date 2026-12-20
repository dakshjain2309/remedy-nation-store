'use client';

import { useActionState } from 'react';
import {
  createShipment,
  updateShipment,
  type ShipmentActionState,
} from '../../shipping/actions';

export type ShipmentFormData = {
  id: string;
  courier_name: string;
  tracking_number: string;
  tracking_url: string | null;
  status: string;
  dispatched_at: string | null;
  delivered_at: string | null;
};

const initialState: ShipmentActionState = {};
const SHIPMENT_STATUSES = [
  'ready',
  'shipped',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'returned',
  'cancelled',
];

export default function ShipmentForm({
  orderId,
  shipment,
}: {
  orderId: string;
  shipment: ShipmentFormData | null;
}) {
  const actionToRun = shipment ? updateShipment : createShipment;
  const [state, action, pending] = useActionState(actionToRun, initialState);

  return (
    <form action={action} className="mt-4 space-y-4">
      <input type="hidden" name="order_id" value={orderId} />
      {shipment && (
        <input type="hidden" name="shipment_id" value={shipment.id} />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Courier partner" name="courier_name" required maxLength={200}
          defaultValue={shipment?.courier_name ?? ''} />
        <Field label="Tracking / AWB number" name="tracking_number" required maxLength={200}
          defaultValue={shipment?.tracking_number ?? ''} />
      </div>

      <Field
        label="Tracking URL (HTTPS)"
        name="tracking_url"
        type="url"
        maxLength={2048}
        placeholder="https://courier.example/track/..."
        defaultValue={shipment?.tracking_url ?? ''}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm font-medium text-gray-700">
          Shipment status
          <select
            name="status"
            defaultValue={shipment?.status ?? 'ready'}
            required
            className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900"
          >
            {SHIPMENT_STATUSES.map((status) => (
              <option key={status} value={status}>{formatStatus(status)}</option>
            ))}
          </select>
        </label>
        <Field
          label="Dispatch date"
          name="dispatched_at"
          type="date"
          defaultValue={shipment?.dispatched_at ? shipment.dispatched_at.slice(0, 10) : ''}
        />
        <Field
          label="Delivery date"
          name="delivered_at"
          type="date"
          defaultValue={shipment?.delivered_at ? shipment.delivered_at.slice(0, 10) : ''}
        />
      </div>

      <p className="text-xs text-gray-500">
        Shipment status is separate from the order fulfilment and payment statuses.
      </p>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-lg bg-gray-900 px-5 py-2 text-sm font-semibold text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? 'Saving…' : shipment ? 'Save shipment' : 'Create shipment'}
      </button>
    </form>
  );
}

function Field({
  label,
  name,
  type = 'text',
  required = false,
  maxLength,
  placeholder,
  defaultValue,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  maxLength?: number;
  placeholder?: string;
  defaultValue: string;
}) {
  return (
    <label className="block text-sm font-medium text-gray-700">
      {label}
      <input
        name={name}
        type={type}
        required={required}
        maxLength={maxLength}
        placeholder={placeholder}
        defaultValue={defaultValue}
        className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal text-gray-900"
      />
    </label>
  );
}

function formatStatus(status: string) {
  return status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}
