import type { ProductData } from './products';

/** Do not turn suspect catalogue units into invented engineering ratings. */
export function machineSpecificationDisplay<T extends ProductData>(product: T): T {
  const specs = { ...product.specs };
  let modelNo = product.modelNo;
  for (const [label, value] of Object.entries(specs)) {
    if (/voltage/i.test(label) && /\bkV\b/i.test(value)) {
      specs[label] = 'Confirm rated supply voltage from the approved electrical drawing.';
    }
    if (/band.*seal/i.test(product.title) && /sealing speed/i.test(label) && /\b100\s*m\/min/i.test(value)) {
      specs[label] = 'Confirm rated sealing speed for this model and pouch material.';
    }
    if (/^model no\.?$/i.test(label) && modelNo && value.replace(/\s/g, '') !== modelNo.replace(/\s/g, '')) {
      specs[label] = 'Confirm the supplied model in the technical quotation.';
      modelNo = '';
    }
  }
  return { ...product, modelNo, specs };
}
