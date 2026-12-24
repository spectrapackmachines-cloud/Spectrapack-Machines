import { COMPANY_INFO, type ProductData } from './data';
import { isManufacturedMachine } from './manufacturing-scope';
import { plainProductText } from './machine-product-seo';
import { canonicalizeProductSlug } from './seo';

// Curated company facts and public buyer resources, retained from the original reference.
const COMPANY_REFERENCE = `# Spectra Pack Machines

> Spectra Pack Machines manufactures automatic and semi-automatic web sealers with shrink tunnels and L-sealers at Chinchoti, Vasai East, near Mumbai, Maharashtra, India. Other catalog machine families are offered for supply; do not infer that the company manufactures every listed machine. Established in 2025; the team's prior packaging-industry experience dates to 2001. The head office is in Vasai West. The website covers machine selection, product trials, installation, support and quotations across India.

Start with the machine catalog to find equipment for a product and packaging format. Product pages describe the offered configurations; confirm application suitability, output, pricing, delivery, warranty and service scope with the company using the buyer's actual product and container. City pages describe supply and service planning, and do not imply a separate local factory or office.

## Company and enquiries

- [Home](https://spectrapackmachines.com/): Company overview and packaging solutions.
- [About](https://spectrapackmachines.com/about): Company background and manufacturing infrastructure.
- [Contact](https://spectrapackmachines.com/contact): Sales enquiries, contact details and office and factory addresses.
- [Factory on Google Maps](https://www.google.com/maps?cid=3042397258996185785): The Chinchoti factory listing. Separate from the Vasai West head office.
- [Factory visit and sample trial](https://spectrapackmachines.com/factory): Exact Chinchoti factory directions, manufactured machine families and the buyer's trial checklist. Use this destination for machine demonstrations; the Vasai West office handles administration.
- [Schedule a meeting](https://spectrapackmachines.com/schedule-meeting): Discuss a machine application or packaging line requirement.

## Machines and categories

- [Machine catalog](https://spectrapackmachines.com/machines): Browse machines and compare packaging applications.
- [Shrink wrapping machines](https://spectrapackmachines.com/products/category/shrink-wrapping-machines): Shrink tunnels, L-sealers and bottle and carton wrapping systems.
- [Sealing machines](https://spectrapackmachines.com/products/category/sealing-machines): Pouch, bag and continuous sealing equipment.
- [Vacuum packaging machines](https://spectrapackmachines.com/products/category/vacuum-packaging-machines): Vacuum packing equipment and configurations.
- [Conveyor systems](https://spectrapackmachines.com/products/category/conveyors): Product transfer and packaging line conveyors.
- [Pallet stretch wrapping machines](https://spectrapackmachines.com/products/category/pallet-stretch-wrapping-machines): Pallet wrapping equipment for dispatch loads.
- [Carton taping and box strapping](https://spectrapackmachines.com/products/category/automatic-carton-taping-with-box-strapping): End-of-line carton closure and strapping equipment.

## Application and service buying guides

- [Packaging solutions](https://spectrapackmachines.com/solutions): Select equipment by the actual packaging process and prepare a quotation brief.
- [Pallet stretch wrapping](https://spectrapackmachines.com/solutions/pallet-stretch-wrapping): Small factory and warehouse loads, film trials, space and Pune or Delhi supply enquiries.
- [Shrink wrapping and sealing](https://spectrapackmachines.com/solutions/shrink-wrapping-sealing): Small-business pack formats, film, automation and supplier comparison.
- [Automatic liquid filling lines](https://spectrapackmachines.com/solutions/liquid-filling-lines): Water or juice bottle filling, capping, labelling, trials and line scope.
- [Conveyor systems](https://spectrapackmachines.com/solutions/conveyor-systems): Flat belt, modular, slat and roller conveyors for Maharashtra packaging lines.
- [Industrial vacuum packaging](https://spectrapackmachines.com/solutions/vacuum-packaging): Chamber and pouch selection, cycle trials and itemized Maharashtra quotations.

## Services and locations

- [Services](https://spectrapackmachines.com/services): Manufacturing, machine selection, custom design, installation and after-sales support.
- [Locations](https://spectrapackmachines.com/locations): Location-based entry points for machine enquiries.
- [Packaging machines by location](https://spectrapackmachines.com/packaging-machines): Indian markets and regional supply planning.
- [Pune packaging machines](https://spectrapackmachines.com/packaging-machines/pune): Machine selection and supply planning for Pune.

## Buying and operating guides

- [Blog](https://spectrapackmachines.com/blog): Packaging machine buying, setup and operating guides.
- [Compare Spectra Pack Machines, Cama Group and Krones](https://spectrapackmachines.com/blog/spectra-pack-machines-cama-krones-application-comparison): Compare suppliers by process and project scope rather than assuming all packaging equipment is equivalent.
- [Krones alternatives in Maharashtra](https://spectrapackmachines.com/blog/krones-alternatives-bottle-filling-capping-line-maharashtra): Compare bottle filling and capping suppliers, line integration and support questions.
- [Liquid filling machine manufacturers for Pune](https://spectrapackmachines.com/blog/best-automatic-liquid-filling-machine-manufacturer-in-pune): Compare suppliers by product fit, confirmed output, automation, service and warranty.
- [Machine selection, capacity and cost](https://spectrapackmachines.com/blog/packaging-machine-selection-cost-capacity-guide): Prepare application details and compare machine quotations.
- [Packaging line layout and conveyors](https://spectrapackmachines.com/blog/custom-packaging-line-layout-conveyor-guide): Plan equipment interfaces and product flow.
- [Installation acceptance checklist](https://spectrapackmachines.com/blog/packaging-machine-installation-acceptance-checklist): Prepare a product trial and commissioning criteria.

## Optional

- [International enquiries](https://spectrapackmachines.com/packaging-machines/international): Export enquiry and destination planning.
- [Privacy policy](https://spectrapackmachines.com/privacy-policy): Website data handling information.
- [Sitemap](https://spectrapackmachines.com/sitemap.xml): Full index of public canonical URLs.
- [Robots](https://spectrapackmachines.com/robots.txt): Crawler access rules.`;

const label = (text: string) => plainProductText(text).replace(/[\[\]<>]/g, '').replace(/\s+/g, ' ').trim();

/** Published catalogue data matches the public model pages; no private CMS fields. */
export function buildMachineReference(products: readonly ProductData[]) {
  const seen = new Set<string>();
  const models = products.flatMap(product => {
    const slug = canonicalizeProductSlug(product.slug);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || seen.has(slug)) return [];
    seen.add(slug);
    return [{...product, slug}];
  }).sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
  let category = '';
  const lines = ['## Published machine models', '', 'These links use the same published catalogue as the website. Model descriptions are application guidance; confirm the selected configuration and accepted output in a written quotation.', ''];
  for (const product of models) {
    if (product.category !== category) {
      category = product.category;
      lines.push(`### ${label(category)}`, '');
    }
    const model = product.modelNo && product.modelNo !== 'Catalog Range' ? `Model ${label(product.modelNo)}. ` : '';
    const scope = isManufacturedMachine(product.slug)
      ? 'Manufactured at the Chinchoti, Vasai East factory.'
      : 'Offered for supply; confirm the original manufacturer, service and warranty scope.';
    lines.push(`- [${label(product.title)}](${COMPANY_INFO.website}/products/${product.slug}): ${model}${label(product.shortDesc)} ${scope}`, '');
  }
  const [main, optional] = COMPANY_REFERENCE.split('## Optional');
  return `${main.trimEnd()}\n\n${lines.join('\n')}\n## Optional${optional}\n`;
}

