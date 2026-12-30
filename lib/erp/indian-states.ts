import type { ErpHsnCode } from './types';

export interface IndianState {
  code: string;
  name: string;
  isUT?: boolean;
}

export const INDIAN_STATES: IndianState[] = [
  { code: '01', name: 'Jammu & Kashmir', isUT: true },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh', isUT: true },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi', isUT: true },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra & Nagar Haveli and Daman & Diu', isUT: true },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep', isUT: true },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry', isUT: true },
  { code: '35', name: 'Andaman & Nicobar Islands', isUT: true },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh', isUT: true },
  { code: '97', name: 'Other Territory / Export', isUT: true },
];

export function findStateByCode(code: string): IndianState | undefined {
  return INDIAN_STATES.find((s) => s.code === code.trim().padStart(2, '0'));
}

export function findStateByName(name: string): IndianState | undefined {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return undefined;
  return (
    INDIAN_STATES.find((s) => s.name.toLowerCase() === normalized) ||
    INDIAN_STATES.find((s) => s.name.toLowerCase().includes(normalized))
  );
}

/**
 * Editable reference HSN/SAC codes commonly used in Vastu remedies, brass decor,
 * crystals, and ecommerce shipping. Clearly marked as user-configurable reference
 * data — verify applicability with a CA or official CBIC notification before filing.
 */
export const DEFAULT_HSN_CODES: ErpHsnCode[] = [
  {
    id: 'hsn-8306',
    code: '8306',
    type: 'HSN',
    description: 'Statuettes and other ornaments of base metal (brass/copper Vastu décor)',
    gst_rate: 12,
    is_exempt: false,
    is_nil_rated: false,
    notes: 'Reference rate — verify latest CBIC classification for specific alloy/finish.',
  },
  {
    id: 'hsn-7103',
    code: '7103',
    type: 'HSN',
    description: 'Precious or semi-precious stones, crystals, pyramids & tumbles',
    gst_rate: 3,
    is_exempt: false,
    is_nil_rated: false,
    notes: 'Reference rate — verify cut/unworked status before billing.',
  },
  {
    id: 'hsn-4420',
    code: '4420',
    type: 'HSN',
    description: 'Wood marquetry, wooden Vastu pyramids, plaques & ornaments',
    gst_rate: 12,
    is_exempt: false,
    is_nil_rated: false,
    notes: 'Reference rate — confirm classification per product material.',
  },
  {
    id: 'hsn-3307',
    code: '3307',
    type: 'HSN',
    description: 'Incense, agarbatti, dhoop & room fragrances',
    gst_rate: 5,
    is_exempt: false,
    is_nil_rated: false,
    notes: 'Reference rate — some unbranded incense items may be exempt.',
  },
  {
    id: 'hsn-6815',
    code: '6815',
    type: 'HSN',
    description: 'Articles of stone, marble, selenite or mineral substances',
    gst_rate: 18,
    is_exempt: false,
    is_nil_rated: false,
    notes: 'Reference rate — confirm slab with your tax advisor.',
  },
  {
    id: 'hsn-9701',
    code: '9701',
    type: 'HSN',
    description: 'Paintings, wall hangings & framed artwork',
    gst_rate: 12,
    is_exempt: false,
    is_nil_rated: false,
    notes: 'Reference rate — verify handmade vs printed classification.',
  },
  {
    id: 'hsn-7013',
    code: '7013',
    type: 'HSN',
    description: 'Glassware for table, indoor decoration & crystal balls',
    gst_rate: 18,
    is_exempt: false,
    is_nil_rated: false,
    notes: 'Reference rate.',
  },
  {
    id: 'sac-9968',
    code: '9968',
    type: 'SAC',
    description: 'Courier, postal and parcel shipping services',
    gst_rate: 18,
    is_exempt: false,
    is_nil_rated: false,
    notes: 'Applicable when charging freight/shipping separately.',
  },
  {
    id: 'sac-9983',
    code: '9983',
    type: 'SAC',
    description: 'Vastu consultation & professional advisory services',
    gst_rate: 18,
    is_exempt: false,
    is_nil_rated: false,
    notes: 'Standard service SAC code.',
  },
];

export const GST_RATE_OPTIONS = [0, 3, 5, 12, 18, 28];

export const UNIT_OPTIONS = ['PCS', 'SET', 'BOX', 'KG', 'GM', 'PACK', 'PAIR', 'NOS', 'SRV'];
