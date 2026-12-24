import { COMPANY_INFO, type ProductData } from './data';
import { machineBuyingGuide } from './machine-buying-guide';
import { machinePriceGuidance, machinePriceSummary, formatMachinePrice } from './machine-price-guidance';
import { isManufacturedMachine } from './manufacturing-scope';
import { L_SEALER_PRODUCT_SLUG, L_SEALER_SELECTION_FAQS } from './l-sealer-selection';
import { plainProductText } from './machine-product-seo';

/** The same answers are rendered visibly and used in the Product FAQ markup. */
export function machineSearchFaqs(product: ProductData) {
  const guide = machineBuyingGuide(product);
  const pricing = machinePriceGuidance(product.slug);
  const name = product.title.replace(/\*\*/g, '').trim();
  const price = !pricing
    ? `Request a configuration-specific quotation for ${name}. No complete-machine price is published for this model. ${guide.price}`
    : pricing.scope === 'components'
      ? `${name} requires a complete-system quotation. Published component guides are ${pricing.items.map(item => `${item.label}: ${formatMachinePrice(item.amount)} per ${item.unit}`).join('; ')}. ${pricing.note}`
      : `${machinePriceSummary(pricing)} is the published indicative guide for ${name}. ${pricing.note} Confirm GST, freight, installation, training, delivery and warranty in the written quotation.`;
  const answers = [
    { q: `What is ${name} used for?`, a: plainProductText(product.shortDesc || guide.overview || product.description) },
    { q: `Does Spectra Pack Machines manufacture ${name}?`,
      a: isManufacturedMachine(product.slug)
        ? `Yes. ${name} belongs to our web sealer and L-sealer manufacturing range at Chinchoti, Vasai East, near Mumbai. Confirm the model, pack dimensions, film, accepted output and included equipment in your written quotation.`
        : `${name} is offered for supply and application review. Spectra Pack Machines manufactures web sealers with shrink tunnels and L-sealers; other catalogue families are supply enquiries. Confirm the original manufacturer, selected model, installation, service and warranty scope in the written quotation.` },
    { q: `What should I check before buying ${name}?`, a: `${guide.overview || product.shortDesc} Selection checks: ${guide.checks.join('; ')}.` },
    { q: `What is the price of ${name} in India?`, a: price },
    { q: `How should I test ${name} before ordering?`, a: guide.trial },
    { q: `Where can I arrange a ${name} discussion or sample trial near Mumbai?`,
      a: `${isManufacturedMachine(product.slug) ? 'This machine family is manufactured at our Chinchoti factory.' : 'This machine is offered for supply; confirm its original manufacturer and the demonstration arrangement with our team.'} Our factory is at ${COMPANY_INFO.factory}. Call ${COMPANY_INFO.phone[0]} to confirm the appointment, machine availability and trial material before travelling. Use the factory visit page for the exact Google Maps listing.` },
  ];
  if (product.slug === L_SEALER_PRODUCT_SLUG) answers.unshift(...L_SEALER_SELECTION_FAQS);
  if (product.slug === 'shrink-tunnel-machine') answers.unshift(
    { q: 'What is a shrink tunnel machine, also called a heat shrink tunnel?', a: 'A shrink tunnel applies controlled heat to a product already wrapped in compatible shrink film. The film contracts around the pack as it travels through the tunnel. The tunnel is the shrinking stage; a separate sealer or wrapper prepares the film around the product.' },
    { q: 'How is a shrink tunnel different from a web sealer or L-sealer?', a: 'A web sealer forms a sleeve around a suitable bottle bundle or grouped pack. An L-sealer makes an L-shaped seal around a suitable film-enclosed product. Both can feed a shrink tunnel, which then shrinks the film. Match the sealing method, pack dimensions, film and tunnel clearance as one system.' },
  );
  if (product.slug === 'pallet-stretch-wrapping') answers.unshift(
    { q: 'Is a pallet stretch wrapping machine the same as a shrink wrapping machine?', a: 'No. Pallet stretch wrapping tensions stretch film around a unit load to help contain it. Shrink wrapping uses suitable shrink film and heat. Select the wrapping process around the pallet, load stability, handling method and transport requirements rather than treating the films or machines as interchangeable.' },
  );
  if (/web-sealer/.test(product.slug)) answers.unshift(
    { q: 'Should I choose an automatic or semi automatic bottle or carton web sealer?', a: 'Choose using the actual bundle or carton dimensions, pack stability, film, available operators and accepted finished packs per shift. A semi automatic arrangement includes operator work; an automatic arrangement needs a defined feeding, grouping and discharge scope. Compare bottle and carton formats separately and confirm the full cycle with representative samples.' },
  );
  if (/liquid-filling|6-head/.test(product.slug)) answers.push(
    { q: 'Can you supply a liquid filling line for Vasai, Palghar, Mumbai or Delhi?', a: 'We review liquid filling enquiries from our Vasai, Mumbai-region base and coordinate supply for the agreed destination. Specify the liquid, bottle, cap, label, fill quantity and accepted output. The six-head filler and a complete filling, capping and labelling line have different quotation scopes. Delhi is a supply market, not a separate Spectra Pack factory. Confirm any piston, semi automatic, hot-fill or aseptic requirement explicitly; a general catalogue entry does not establish that configuration.' },
  );
  if (/conveyor/.test(product.slug) && !/vacuum/.test(product.slug)) answers.push(
    { q: 'Do you supply packaging conveyors or raw conveyor belts in the Vasai and Mumbai region?', a: 'Our catalogue covers complete packaging conveyor arrangements, including belt, modular, slat and roller formats, offered for supply and application review from Vasai. Share the product footprint, load, transfer heights, route and required output. A raw replacement belt, an inclined conveyor and a complete packaging-line conveyor are different requirements; confirm the drawing, components and tested load in the quotation.' },
  );
  const keys = new Set(answers.map(item => item.q.toLowerCase()));
  return [...answers, ...product.faqs.filter(item => !keys.has(item.q.trim().toLowerCase()))];
}
