/** Original application guidance, kept separate from rated engineering data. */
export type MachinePurchaseDetails = {
  overview: string;
  requirements: string[];
  priceFactors: string[];
  trial: string;
};

export const MACHINE_DETAILS_UPDATED_AT = '2026-12-11';

export const MACHINE_PURCHASE_DETAILS: Record<string, MachinePurchaseDetails> = {
  'automatic-carton-taping-with-box-strapping': {
    overview: 'A carton taping and strapping line closes the top and bottom carton flaps with adhesive tape, then secures the carton with plastic straps. Specify the complete carton range and packed weight so the taping section, strap arch and conveyor transfers can be matched. A quotation for a tape sealer alone does not describe the same scope as an integrated taping and strapping line.',
    requirements: ['Smallest and largest carton length, width, height and gross weight', 'Tape width, strap width, strap positions and required cartons per minute', 'Infeed and outfeed heights, accumulation space and operator access', 'Electrical supply and any compressed-air connection shown in the final line drawing'],
    priceFactors: ['Tape sealer and strapper supplied together or separately', 'Manual adjustment versus automatic carton-size changeover', 'Arch size, conveyor length, controls and guarding'],
    trial: 'Run filled cartons through both stations. Check tape contact on every flap, strap placement, carton crushing and the output of the complete line, including transfers.',
  },
  'semi-automatic-web-sealer-with-shrink-tunnel-bottles': {
    overview: 'This configuration combines operator-prepared bottle groups with web sealing and heat shrinking. Bottle diameter, height, group pattern and whether a supporting tray is used determine the pack envelope. Measure output in finished bundles as well as individual bottles: a bottle-per-minute figure alone cannot establish the number of saleable multipacks produced in a shift.',
    requirements: ['Bottle dimensions, filled weight and bottles per bundle', 'Finished bundle length, width and height, including any tray', 'Film grade, thickness and the required operator loading arrangement', 'Approved machine footprint, tunnel heat clearance, electrical load and pneumatic requirements'],
    priceFactors: ['Sealing-bar width and tunnel opening', 'Bottle grouping, pusher arrangement and film handling', 'Conveyor and cooling sections included in the supply'],
    trial: 'Prepare the intended bundle with filled bottles. Inspect group stability, seal position, film shrink and bottle distortion while timing operator loading and complete finished packs.',
  },
  'web-sealer-machine': {
    overview: 'A web sealer applies and seals shrink film around a product or prepared group before the pack enters a shrink tunnel. The right configuration depends on how products arrive, how groups are formed and how much operator handling is practical. Compare automatic and semi-automatic models using the same pack format, film and accepted-output measurement rather than treating the whole range as one machine.',
    requirements: ['Product or bundle dimensions, weight and stability', 'Individual packs or grouped products, with the required group pattern', 'Film type and thickness, sealing clearance and tunnel compatibility', 'Available floor plan, electrical supply and line interface'],
    priceFactors: ['Automatic feeding versus operator loading', 'Sealing system, tunnel dimensions and heating arrangement', 'Collation, conveyors, controls and installation scope'],
    trial: 'Test the smallest and largest intended packs, record usable output and compare seal quality, shrink finish and changeover work across the shortlisted configurations.',
  },
  'automatic-turntable-machine': {
    overview: 'A bottle turntable provides a rotary transfer or accumulation point at the start or end of a filling line. Container base shape, diameter, stability and the adjoining conveyor determine how bottles enter and leave the table. This bottle-handling turntable serves a different purpose from the large rotating platform used by a pallet stretch wrapper.',
    requirements: ['Bottle diameter, height, material and whether bottles arrive empty or filled', 'Conveyor width, transfer height and direction of rotation', 'Required accumulation time and available table footprint', 'Electrical connection, speed-control needs and access for cleaning'],
    priceFactors: ['Table diameter and construction material', 'Guide arrangement, transfer sections and speed control', 'Integration with the upstream or downstream line controls'],
    trial: 'Run the least stable and widest containers through the transfer. Check tipping, bottle contact, accumulation and restart behaviour at the adjoining conveyor.',
  },
  'automatic-capping-machine': {
    overview: 'An automatic bottle capper positions or tightens the selected closure on containers moving through the line. Cap geometry, neck finish and the required closing torque need to be reviewed together. Screw capping, ROPP closing and induction foil sealing are different operations, so a price or specification for one cannot be used to define the others.',
    requirements: ['Actual bottle neck drawing, cap samples and closure type', 'Bottle diameter, height and support required during tightening', 'Acceptable closing torque, cap inspection and required output', 'Cap-feeding layout, conveyor interface, electrical supply and any air requirement'],
    priceFactors: ['Cap sorting and feeding equipment included', 'Number and type of capping heads', 'Container change parts, torque control and line integration'],
    trial: 'Use production bottles and caps to assess cross-threading, closure damage and repeatable closing torque. Include container changeovers and line stops in the acceptance run.',
  },
  'automatic-bottle-labeling-machine': {
    overview: 'A self-adhesive labeling machine applies a pressure-sensitive label to a moving bottle. The container surface, label artwork and roll winding direction influence the required application arrangement. Round-bottle wrap-around work and front/back placement on shaped containers should be assessed separately; adding more label faces can change both the configuration and sustainable line speed.',
    requirements: ['Bottle samples, shape, diameter and usable labeling area', 'Label width, height, gap, roll core and winding direction', 'Front, back or wrap-around placement and acceptable position tolerance', 'Conveyor height, electrical supply, coding and product-detection requirements'],
    priceFactors: ['Number of label applicators and container orientation equipment', 'Servo or stepper drive and change parts', 'Date coding, inspection, rejection and conveyor scope'],
    trial: 'Apply production labels to representative filled containers. Inspect skew, bubbles, overlap and adhesion, including transparent bottles or labels where used.',
  },
  'automatic-liquid-filling-line-setup': {
    overview: 'A complete liquid filling line coordinates container feeding, dosing, capping and labeling. The slowest station and the transfer between stations determine accepted line output. Define the product, fill quantity and every container format before selecting the filler, then agree how the other stations handle changeovers, accumulation, cleaning and rejected containers.',
    requirements: ['Product viscosity, temperature, foaming tendency and material compatibility', 'Fill volume, bottle, cap and label samples for every format', 'Required accepted bottles per hour and changeover frequency', 'Full line layout, utilities, cleaning process and drainage where applicable'],
    priceFactors: ['Stations included: feeding, filling, capping, labeling and packing', 'Filling technology, head count and product-contact material', 'Conveyors, automation, cleaning equipment and commissioning'],
    trial: 'Measure filled, closed and correctly labeled bottles at the end of the line. Record fill variation, rejects, stops, cleaning and the time needed to change to another format.',
  },
  'auger-filler-machine': {
    overview: 'An auger filler meters powder using a rotating screw and a dosing assembly selected for the product. Bulk density, flow behaviour and moisture can affect delivered mass even when the programmed screw movement stays the same. Review the actual powder and target weight before choosing the auger tooling, hopper arrangement and method of container handling.',
    requirements: ['Powder sample, bulk density, flow behaviour and moisture sensitivity', 'Target fill weight, acceptable variation and container opening', 'Dust-control needs, cleaning method and product-contact material', 'Container indexing, electrical supply and any pneumatic or extraction connections'],
    priceFactors: ['Dosing range, auger tooling and drive selection', 'Hopper size, agitation and dust-handling provisions', 'Weigh feedback, container handling and cleaning access'],
    trial: 'Weigh repeated fills at the start, middle and end of a hopper run. Check product settling, dust escape, bridging and container-mouth contamination as well as output.',
  },
  '6-head-liquid-filling-machine': {
    overview: 'A six-head filler doses a group of containers through six filling positions. The correct dosing system depends on the liquid, fill volume, bottle opening and foaming behaviour. Assess the repeatability of each head individually and then the output of the complete filling cycle, including bottle entry, positioning and discharge.',
    requirements: ['Liquid sample, viscosity, temperature and compatibility requirements', 'Minimum and maximum fill quantities and bottle-neck dimensions', 'Accuracy acceptance method and output required at each fill volume', 'Product supply, conveyor heights, cleaning arrangements, electrical supply and air needs'],
    priceFactors: ['Dosing principle, fill range and nozzle design', 'Diving nozzles, anti-drip provisions and container change parts', 'Contact materials, cleaning scope and downstream interfaces'],
    trial: 'Collect and weigh samples from all six heads at representative fill sizes. Record spills, foam, bottle indexing and accepted bottles per hour during a sustained run.',
  },
  'automatic-web-sealer-with-shrink-tunnel-bottles': {
    overview: 'An automatic bottle shrink-wrapping line brings bottles into the selected grouping and passes the film-wrapped bundle through a tunnel. Grouping equipment and conveyor design must suit the bottle format and the supply rate from upstream equipment. State output in both bottles and completed bundles, with the actual number of bottles per bundle recorded.',
    requirements: ['Bottle diameter, height, fill weight and bundle pattern', 'Minimum and maximum pack envelope, including trays if used', 'Upstream bottle rate, accumulation space and film specification', 'Approved overall layout, tunnel clearance, electrical load and compressed-air specification'],
    priceFactors: ['Collator and infeed arrangement', 'Sealing width, tunnel size and cooling section', 'Controls, format change parts and conveyor interfaces'],
    trial: 'Run filled bottles at the required group pattern and inspect seal quality, shrink finish, pack stability and bottle condition. Include accumulation, restarts and a format change.',
  },
  'portable-shrink-tunnel': {
    overview: 'A portable shrink tunnel provides a compact heated passage for packs that have already been wrapped in suitable shrink film. Tunnel opening, conveyor support and the pack heat tolerance govern suitability. Portability describes the machine arrangement; electrical connection, ventilation and safe positioning still need to be checked at every operating location.',
    requirements: ['Wrapped pack length, width, height and weight', 'Film type, thickness and the sealing equipment used upstream', 'Required finish and accepted output after heat exposure', 'Operating footprint, ventilation, electrical load and cooling space'],
    priceFactors: ['Tunnel opening and heated length', 'Conveyor type, heating controls and insulation', 'Stand, mobility arrangement and upstream sealing equipment'],
    trial: 'Pass the actual wrapped product through the tunnel, varying conveyor speed and temperature within the approved operating range. Check the underside, corners and heat-sensitive parts.',
  },
  'shrink-tunnel-machine': {
    overview: 'A shrink tunnel heats film around a previously wrapped pack while a conveyor carries it through the chamber. Opening size establishes clearance, but pack mass, film and heating time also affect results. A tunnel specification should identify the supported film, conveyor arrangement, connected electrical load and the product used to establish its output.',
    requirements: ['Wrapped pack envelope and gross weight', 'Film grade and thickness with required shrink finish', 'Tunnel opening, heated length, conveyor support and transfer height', 'Approved supply voltage, connected load, ventilation and service clearance'],
    priceFactors: ['Chamber dimensions and heating zones', 'Mesh, rod or belt conveyor arrangement', 'Insulation, controls, cooling and line integration'],
    trial: 'Inspect shrink uniformity and product temperature at the intended throughput. Include the heaviest pack and check that the conveyor supports the pack without marking it.',
  },
  'l-sealer-with-shrink-tunnel-machine': {
    overview: 'An L-sealer closes two sides of a film envelope before the pack is transferred into a shrink tunnel. The product envelope must fit the sealing area with room for film handling. For an operator-loaded configuration, measure loading, seal-cycle and transfer time together; the tunnel speed alone does not describe complete machine output.',
    requirements: ['Product length, width, height and weight', 'Film type, roll width and required sealing area', 'Operator loading position and transfer into the tunnel', 'Electrical connections, any pneumatic supply and access around hot sections'],
    priceFactors: ['Sealing-frame size and manual or assisted operation', 'Tunnel opening, conveyor and heating arrangement', 'Film handling, take-away conveyor and controls'],
    trial: 'Seal representative packs with production film, then inspect seams and shrink finish. Time the full operator cycle and repeat the trial with the largest product.',
  },
  'sleeve-shrink-wrapping-machine': {
    overview: 'A sleeve wrapper forms a film sleeve around a single product or prepared bundle and sends it through the shrinking process. The resulting pack format and any side openings need to match the handling requirement. Confirm whether the proposed configuration includes a tunnel, automatic grouping and transfer equipment rather than assuming every sleeve wrapper has the same scope.',
    requirements: ['Single-item or bundle dimensions, mass and stability', 'Film material, width and thickness with the required sleeve format', 'Manual loading or automatic product-feed arrangement', 'Final layout, electrical demand, pneumatic requirements and tunnel heat clearance'],
    priceFactors: ['Sealing and sleeve-forming arrangement', 'Group handling, tunnel and discharge equipment', 'Controls, film handling and format change parts'],
    trial: 'Wrap the actual product group and assess film placement, side openings, lifting and handling after shrinking. Check that the pack remains stable through the tunnel.',
  },
  'semi-automatic-web-sealer-with-shrink-tunnel': {
    overview: 'This box-oriented configuration combines operator loading with film sealing and tunnel shrinking. Carton stiffness, bundle arrangement and product heat sensitivity affect how the pack should be supported and wrapped. Include the time spent preparing and loading boxes when comparing accepted output with an automatically fed system.',
    requirements: ['Smallest and largest box or group dimensions and weight', 'Carton strength, bundle pattern and film specification', 'Operator loading space, conveyor height and discharge arrangement', 'Machine footprint, electrical drawing, compressed air if required and heat clearance'],
    priceFactors: ['Sealing width and tunnel envelope', 'Loading aids, pusher and film-feed arrangement', 'Conveyor extensions, cooling and control options'],
    trial: 'Use filled production cartons to check edge damage, print sensitivity, seal location and bundle stability. Measure accepted packs over repeated operator loading cycles.',
  },
  'pallet-stretch-wrapping': {
    overview: 'A pallet stretch wrapper applies tensioned stretch film around a palletized load. Selection starts with the load dimensions, weight and stability, then the available loading method and wrapping pattern. Turntable diameter, wrapping height and load capacity are separate ratings; all must suit the pallet rather than being inferred from the machine name.',
    requirements: ['Pallet footprint, maximum load height, gross weight and stability', 'Forklift, pallet-truck or conveyor loading method', 'Film width, thickness, containment requirement and wrap pattern', 'Floor condition, loading access, machine clearances and electrical supply'],
    priceFactors: ['Turntable or rotary-arm arrangement and rated load', 'Film carriage, pre-stretch and wrapping-height options', 'Ramp, weighing, automatic film handling and conveyor integration'],
    trial: 'Wrap the least stable representative load. Assess containment, film use, corner damage and safe loading/unloading; verify the agreed transport performance separately.',
  },
  'double-door-chamber-vacuum-machine-with-conveyor': {
    overview: 'A chamber vacuum machine evacuates air from suitable filled pouches and seals them inside the chamber. A double-chamber arrangement can change the loading sequence, while an integrated conveyor changes product transfer and handling. Chamber size, seal-bar length and pump specification should be considered alongside the product and bag; vacuum packaging alone does not establish shelf life.',
    requirements: ['Filled pouch dimensions, weight, material and mouth condition', 'Product temperature, moisture and required vacuum/seal cycle', 'Chamber usable clearance, seal-bar arrangement and conveyor interface', 'Electrical supply, pump service access and agreed cleaning procedure'],
    priceFactors: ['Chamber dimensions and number of sealing bars', 'Vacuum pump, controls and cycle options', 'Conveyor handling, construction material and cleaning access'],
    trial: 'Test production-filled pouches for chamber fit, evacuation, seal integrity and handling after discharge. Record the full loading and unloading cycle for each chamber.',
  },
  'heavy-duty-roller-conveyor': {
    overview: 'A heavy-duty roller conveyor supports cartons, crates or components on a series of rollers. The product base must bridge the roller spacing without tipping or snagging. Agree whether movement is by gravity or a powered drive and state load per item, load distribution and accumulation behaviour before specifying roller size or frame strength.',
    requirements: ['Smallest product base, largest footprint and maximum item weight', 'Distributed load, roller pitch and required conveyor width', 'Conveyor length, transfer height, slope and stopping points', 'Floor support, access, guards and electrical supply for powered versions'],
    priceFactors: ['Roller diameter, pitch, bearings and surface material', 'Gravity or powered drive with accumulation controls', 'Frame strength, length, stops and transfer sections'],
    trial: 'Move the smallest-base and heaviest items through transfers and stops. Check load support, starting force, product stability and controlled accumulation.',
  },
  'flexible-roller-conveyor': {
    overview: 'An expandable roller conveyor provides an adjustable transfer route for dispatch or staging areas. The extended layout, compressed storage length and curve arrangement all affect the space needed. Review how products behave on the proposed roller spacing and bends; an adjustable conveyor still needs a defined load and operating arrangement.',
    requirements: ['Product footprint, base rigidity and maximum item weight', 'Extended route, storage space, curves and end-transfer heights', 'Gravity flow or powered movement and stopping arrangements', 'Floor condition, wheel locking and safe operator access'],
    priceFactors: ['Extended length, working width and roller specification', 'Height-adjustment and mobility arrangement', 'Powered sections, stops and end connections'],
    trial: 'Move representative cartons through straight and curved layouts at the intended height settings. Check support at full extension, bends, transfer gaps and wheel stability.',
  },
  'heavy-duty-slat-chain-conveyor': {
    overview: 'A slat chain conveyor carries the product on linked slats driven along the conveyor frame. Slat construction, support and drive selection depend on item weight, contact area and the operating environment. Define point loads and transfer conditions explicitly; a chain conveyor rating from another application does not establish this conveyor capacity.',
    requirements: ['Item dimensions, contact points and maximum point/distributed load', 'Conveyor length, width, transfer heights and required speed', 'Temperature, cleaning, contamination and corrosion conditions', 'Drive location, floor supports, guarding and electrical supply'],
    priceFactors: ['Slat and chain specification with required load rating', 'Frame construction, length and support arrangement', 'Drive, speed control, guides and transfer sections'],
    trial: 'Test loaded starts, stops and transfers with the actual product support points. Check movement, slat contact and accumulation without overloading the proposed drive.',
  },
  'u-type-slat-conveyor': {
    overview: 'A U-type slat conveyor uses the specified frame and slat arrangement to support a product-transfer route. Confirm the layout drawing rather than inferring a curved conveying path from the name alone. Product support, access for cleaning and the interfaces at each end determine how the conveyor should be incorporated into the line.',
    requirements: ['Approved route and frame drawing with transfer heights', 'Product footprint, base shape and load distribution', 'Required conveying speed, start/stop pattern and guides', 'Support positions, maintenance access, guards and electrical connection'],
    priceFactors: ['Conveyor dimensions, slat material and load requirement', 'Frame design and drive arrangement', 'Guides, transfer interfaces and control integration'],
    trial: 'Use representative products to check support and alignment along the agreed route, including transfers, stops and restarts at the connected equipment.',
  },
  'pvc-belt-conveyor': {
    overview: 'A PVC belt conveyor provides a continuous surface for moving products between process or packing stations. Belt width and conveyor length are only part of the specification: product weight, belt grip, transfer gaps and cleaning conditions also matter. State whether a quote is for a complete conveyor or a rate per metre, and list the drive and supports included.',
    requirements: ['Product dimensions, base material and maximum item/line load', 'Belt width, conveyor length, speed and transfer heights', 'Incline, cleaning environment, guides and product-contact requirements', 'Drive position, floor layout and electrical supply'],
    priceFactors: ['Belt grade, width and conveyor length', 'Frame material, supports and drive power', 'VFD control, guides, sensors and transfer details'],
    trial: 'Check product grip, tracking and transfer with the lightest and heaviest items. Include starts, stops and any planned incline or accumulation.',
  },
  'modular-belt-conveyor': {
    overview: 'A modular belt conveyor carries products on interlocking plastic belt sections. Belt geometry, pitch and material should suit the product support area and the operating environment. Transfers, cleaning access and the chosen drive arrangement need to be specified together; a rating for a flat PVC conveyor cannot define a modular-belt system.',
    requirements: ['Product footprint, point loads and required belt support', 'Belt width, conveyor length, speed and transfer geometry', 'Temperature, cleaning process and product-contact requirements', 'Line height, drive position, access and electrical supply'],
    priceFactors: ['Modular belt material, pitch and surface design', 'Frame, sprockets, supports and conveyor dimensions', 'Drive, guides, cleaning access and line controls'],
    trial: 'Test the smallest products across the belt and transfer points. Check snagging, support, tracking and the intended cleaning procedure before finalizing the belt selection.',
  },
  'horizontal-band-sealer-machine': {
    overview: 'A horizontal band sealer moves the pouch mouth through heated sealing bands while the conveyor supports the pack. Horizontal presentation needs to suit the filled product: powders or liquids can spill or contaminate the seal if the pouch is not supported correctly. Match conveyor height, filled weight and material to the proposed machine.',
    requirements: ['Pouch structure, thickness, mouth width and required seal width', 'Filled pack weight and suitability for horizontal presentation', 'Conveyor support, sealing-head height and coding requirement', 'Electrical supply, feeding space and access for band replacement'],
    priceFactors: ['Sealing-head and conveyor configuration', 'Supported pouch load, material and construction', 'Coding, guides and handling accessories'],
    trial: 'Seal filled production pouches at several approved settings. Check seam continuity, product contamination, support and accepted output rather than conveyor speed alone.',
  },
  'horizontal-band-sealer-master-model': {
    overview: 'The master horizontal band sealer is a separate model selection within the horizontal pouch-sealing range. Compare the supported pouch load, conveyor arrangement and sealing assembly with the smaller horizontal model. The model name itself does not establish a faster speed or heavier load rating; those limits should appear in the agreed technical offer.',
    requirements: ['Largest filled pouch, material structure and weight', 'Seal position, mouth width and required conveyor support', 'Duty pattern, coding and operator feeding arrangement', 'Electrical connection and service access around the sealing head'],
    priceFactors: ['Model-specific sealing assembly and conveyor', 'Load support, construction and duty configuration', 'Coding unit, guides and optional discharge handling'],
    trial: 'Run the largest and heaviest intended pouches. Inspect heat consistency, sealing-band tracking and pack support over a sustained production-style run.',
  },
  'vertical-band-sealer-machine-indian-model': {
    overview: 'A vertical band sealer keeps the pouch upright while its mouth passes through the sealing assembly. Pouch height, head adjustment and conveyor support determine how filled packs are presented. Confirm the complete machine height and operating envelope as well as the listed length and width, especially when planning installation under shelves or existing line equipment.',
    requirements: ['Pouch height, width, material and filled weight', 'Required sealing height and conveyor adjustment range', 'Coding, spill control and feeding/discharge space', 'Approved overall dimensions, electrical supply and access for maintenance'],
    priceFactors: ['Conveyor and vertical-head adjustment', 'Pouch-load support and sealing assembly', 'Coding, construction material and handling options'],
    trial: 'Seal upright pouches at the minimum and maximum intended fill heights. Check stability, seal cleanliness, seam strength and consistent feeding.',
  },
  'automatic-web-sealer-with-shrink-tunnel-box': {
    overview: 'An automatic box web sealer coordinates carton feeding, film wrapping and passage through the shrink tunnel. Product orientation, box stiffness and the number of cartons per group determine the required sealing and conveying arrangement. Compare output using completed acceptable box packs and include the effect of upstream supply gaps and downstream accumulation.',
    requirements: ['Carton and bundle dimensions, packed weight and orientation', 'Carton strength, printed surface and heat-sensitive contents', 'Film specification, feed rate and required pack arrangement', 'Full machine layout, utility drawing, tunnel clearance and discharge space'],
    priceFactors: ['Automatic feeding and grouping requirements', 'Sealing width, tunnel opening and heating configuration', 'Conveyors, controls, cooling and change parts'],
    trial: 'Run the weakest and largest representative cartons with production film. Inspect crushing, heat effects, seam location and the stability of the finished bundle.',
  },
  'band-sealer-machine': {
    overview: 'A continuous band sealer closes compatible pouches as the sealing bands carry the pouch mouth through heating and cooling sections. Orientation, pouch load and support must match the product being packed. Specify seal width and the packaging material, then validate sealing at the intended output; belt travel speed and finished pouches per minute are different measurements.',
    requirements: ['Pouch laminate or film specification and thickness', 'Pouch dimensions, filled mass and horizontal/vertical presentation', 'Seal width, coding and any gas-flushing requirement', 'Electrical drawing, operator feeding area and conveyor support'],
    priceFactors: ['Orientation, sealing-head design and conveyor capacity', 'Coding and gas-flushing equipment where specified', 'Construction material and product handling'],
    trial: 'Test filled pouches with representative contamination risks and fill levels. Inspect cooled seals and measure acceptable pouches per minute over repeated feeding cycles.',
  },
  'tube-sealing-machine': {
    overview: 'A tube sealing machine closes the open end of a compatible filled tube. Tube material, diameter and wall construction determine the appropriate sealing process; a tube filler is a different machine function. Establish the required closure finish, batch coding and leak acceptance method using actual filled tubes before selecting the sealing configuration.',
    requirements: ['Tube material, diameter, length and wall specification', 'Filled height, headspace and product residue near the open end', 'Required closure, trimming and batch-code format', 'Electrical supply, pneumatic needs if specified and operator workstation space'],
    priceFactors: ['Sealing technology and tube-size tooling', 'Coding, trimming and tube-holding arrangement', 'Manual loading versus automated handling'],
    trial: 'Seal production-filled tubes and inspect leaks, distortion, closure appearance and coding. Repeat with all intended tube sizes and materials.',
  },
  'impulse-sealing-machine': {
    overview: 'An impulse sealer applies a timed heating pulse to close compatible thermoplastic bags or pouches. Jaw length, seal width and material thickness determine the appropriate sealing assembly. Include the time needed to position, heat, cool and remove each pack when defining output for an operator-controlled sealing station.',
    requirements: ['Bag material, thickness, mouth width and required seal length', 'Filled bag weight and support during the sealing cycle', 'Required jaw operation, cooling time and operator access', 'Electrical supply, workstation height and service access'],
    priceFactors: ['Seal length, width and heating arrangement', 'Hand, foot or assisted jaw operation', 'Stand, support table, coding and spare sealing parts'],
    trial: 'Use actual filled bags and inspect the full cooled seam for weak areas, burn-through and wrinkles. Measure the complete handling and sealing cycle.',
  },
  'dh-sealing-machine': {
    overview: 'The DH bag sealer should be specified around the bag material, seal geometry and product-handling requirement. Confirm the heating arrangement and model configuration in the technical offer rather than inferring them from the DH name. Bag support and a clean, correctly positioned mouth are important when assessing repeatable seals on heavier filled packs.',
    requirements: ['Bag construction, thickness, mouth width and required seam', 'Filled weight, support height and operator handling method', 'Heating arrangement, jaw control and cooling requirement', 'Electrical drawing, workstation layout and maintenance access'],
    priceFactors: ['Sealing-jaw dimensions and heating configuration', 'Pedestal and filled-bag support arrangement', 'Controls, coding and duty requirement'],
    trial: 'Run the intended bag structures with representative fill levels. Check seam strength after cooling, wrinkles and the repeatability of operator positioning.',
  },
  'pneumatic-vertical-sealing-machine-flame-proof': {
    overview: 'A pneumatic vertical bag sealer uses the specified jaw and support arrangement to close upright filled bags. For a machine described as flame proof, the required hazardous-area classification and the certification of the supplied equipment need separate verification. A pneumatic actuator or a flame-proof label alone does not establish suitability for a particular gas, dust or operating zone.',
    requirements: ['Bag material, seal length, filled weight and required support', 'Compressed-air pressure, flow and quality from the approved utility schedule', 'Site hazardous-area classification and required equipment documentation', 'Approved electrical arrangement, earthing, guarding and installation method'],
    priceFactors: ['Sealing assembly, pneumatic system and bag support', 'Equipment suitable for the specified hazardous-area classification', 'Controls, documentation and installation scope'],
    trial: 'Agree a sample-sealing acceptance test and have the site technical team verify equipment documentation and installation suitability before use in a classified area.',
  },
  'mobile-sealer-machine': {
    overview: 'A mobile bag sealer brings the sealing station to a suitable filled bag or liner position. The height of the bag mouth, load support and available access determine the practical arrangement. Movement between stations should be considered separately from operation: the support, wheel locking and utility connections need to suit the chosen working position.',
    requirements: ['Bag or liner material, mouth width and required seal', 'Filled bag dimensions, weight and support surface', 'Operating height, travel route and wheel-locking arrangement', 'Electrical connection, cable routing and any pneumatic supply'],
    priceFactors: ['Sealing-head dimensions and adjustment range', 'Mobile stand, load support and positioning aids', 'Heating control, coding and utility arrangement'],
    trial: 'Position the machine at the actual bagging station. Check access to the full bag mouth, seam quality, load support and stability during repeated sealing cycles.',
  },
};

const SLUG_ALIASES: Record<string, string> = {
  'semi-automatic-web-sealer-with-shrink-tunnel-box': 'semi-automatic-web-sealer-with-shrink-tunnel',
  'l-sealer-with-shrink-tunnel-machine-indian': 'l-sealer-with-shrink-tunnel-machine',
  'mini-horizontal-band-sealer': 'horizontal-band-sealer-machine',
  'master-horizontal-band-sealer': 'horizontal-band-sealer-master-model',
  'master-vertical-band-sealer': 'vertical-band-sealer-machine-indian-model',
  'pallet-stretch-wrapping-machine': 'pallet-stretch-wrapping',
  'heavy-duty-slate-chain-conveyor': 'heavy-duty-slat-chain-conveyor',
  'u-type-slate-conveyor': 'u-type-slat-conveyor',
};

export const machinePurchaseDetails = (slug: string) =>
  MACHINE_PURCHASE_DETAILS[SLUG_ALIASES[slug] || slug];

export function machineDetailsModifiedAt(slug: string, storedDate: string) {
  const dates = [storedDate, ...(machinePurchaseDetails(slug) ? [MACHINE_DETAILS_UPDATED_AT] : [])]
    .map(value => new Date(value)).filter(value => Number.isFinite(value.getTime()));
  return dates.length ? new Date(Math.max(...dates.map(value => value.getTime()))) : undefined;
}
