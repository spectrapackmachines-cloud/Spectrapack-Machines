/** Spectra indicative rates, adjusted model by model at the owner's request on 11 December 2026. */
export type MachinePriceItem = { label: string; amount: number; unit: 'machine' | 'metre' };
export type MachinePriceGuidance = {
  scope: 'machine' | 'components' | 'per-metre';
  items: MachinePriceItem[];
  note: string;
};

const machine = (amounts: number[]): MachinePriceGuidance => ({
  scope: 'machine',
  items: Array.from(new Set(amounts)).sort((a, b) => a - b).map(amount => ({ label: 'Selected machine configuration', amount, unit: 'machine' })),
  note: 'Indicative machine price; final price depends on the selected configuration and written quotation.',
});

export const MACHINE_PRICE_GUIDANCE: Record<string, MachinePriceGuidance> = {
  'semi-automatic-web-sealer-with-shrink-tunnel-bottles': machine([425000]),
  'web-sealer-machine': machine([410000, 695000]),
  'automatic-bottle-labeling-machine': machine([440000, 565000]),
  '6-head-liquid-filling-machine': machine([475000]),
  'automatic-web-sealer-with-shrink-tunnel-bottles': machine([675000, 1110000]),
  'portable-shrink-tunnel': machine([69900]),
  'shrink-tunnel-machine': machine([139000, 279000]),
  'sleeve-shrink-wrapping-machine': machine([535000, 905000]),
  'semi-automatic-web-sealer-with-shrink-tunnel': machine([432000]),
  'pallet-stretch-wrapping': machine([395000, 499000]),
  'horizontal-band-sealer-machine': machine([19500]),
  'horizontal-band-sealer-master-model': machine([129000]),
  'vertical-band-sealer-machine-indian-model': machine([118000]),
  'automatic-web-sealer-with-shrink-tunnel-box': machine([705000]),
  'band-sealer-machine': machine([16500, 142000]),
  'impulse-sealing-machine': machine([24500]),
  'pvc-belt-conveyor': {
    scope: 'per-metre', items: [{ label: 'PVC belt conveyor', amount: 34900, unit: 'metre' }],
    note: 'Indicative rate per metre. Confirm the complete conveyor price, including the selected belt width, drive, frame, supports and controls.',
  },
  'automatic-carton-taping-with-box-strapping': {
    scope: 'components', items: [
      { label: 'Carton taping station', amount: 84500, unit: 'machine' },
      { label: 'Automatic box-strapping station', amount: 258000, unit: 'machine' },
    ],
    note: 'Separate station guide prices. The complete integrated taping and strapping line, transfers and controls require a separate quotation.',
  },
  'automatic-liquid-filling-line-setup': {
    scope: 'components', items: [{ label: 'Automatic linear liquid filling station', amount: 599000, unit: 'machine' }],
    note: 'Filling-station guide price only. The complete line with feeding, capping, labeling and conveyors requires a separate quotation.',
  },
  'l-sealer-with-shrink-tunnel-machine': {
    scope: 'components', items: [{ label: 'Manual L-sealing station', amount: 43500, unit: 'machine' }],
    note: 'Manual sealing-station guide price only. This is not the price of the complete semi-automatic L-sealer and shrink-tunnel system; request the selected system quotation.',
  },
  'double-door-chamber-vacuum-machine-with-conveyor': {
    scope: 'components', items: [{ label: 'Double-chamber vacuum packing unit', amount: 172000, unit: 'machine' }],
    note: 'Base double-chamber unit guide price only. The specified conveyor and automatic handling are quoted separately.',
  },
};

export const machinePriceGuidance = (slug: string): MachinePriceGuidance | undefined => MACHINE_PRICE_GUIDANCE[slug];
export const formatMachinePrice = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
export function machinePriceSummary(pricing: MachinePriceGuidance) {
  if (pricing.scope === 'components') return 'Complete system: request quotation';
  const values = pricing.items.map(item => item.amount);
  const low = Math.min(...values), high = Math.max(...values);
  return (low === high ? formatMachinePrice(low) : formatMachinePrice(low) + '–' + formatMachinePrice(high)) + (pricing.scope === 'per-metre' ? ' per metre' : ' per machine');
}

export function machinePriceOffers(pricing: MachinePriceGuidance | undefined, url: string) {
  // Do not describe a component or a metre rate as the whole machine offer.
  if (!pricing || pricing.scope !== 'machine') return undefined;
  const values = pricing.items.map(item => item.amount);
  const low = Math.min(...values), high = Math.max(...values);
  return low === high
    ? { '@type': 'Offer', url, priceCurrency: 'INR', price: low }
    : { '@type': 'AggregateOffer', url, priceCurrency: 'INR', lowPrice: low, highPrice: high, offerCount: pricing.items.length };
}
