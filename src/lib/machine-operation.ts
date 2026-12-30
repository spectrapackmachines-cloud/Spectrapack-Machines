export type MachineOperation = {
  summary: string;
  steps: readonly [string, string, string];
  check: string;
};

const operations = {
  carton: {
    summary: 'Follow a filled carton through closing, taping and strapping before dispatch.',
    steps: ['Feed a closed, filled carton', 'Apply tape across the flaps', 'Strap and discharge the carton'],
    check: 'Check tape adhesion, strap position and carton condition using your actual packed weight.',
  },
  bottleBundle: {
    summary: 'See how a prepared bottle group is enclosed in film and passed through the shrink tunnel.',
    steps: ['Prepare the bottle group', 'Enclose and seal the film', 'Shrink, cool and discharge'],
    check: 'Confirm the bottles per bundle, tray requirements and stability of the finished pack.',
  },
  webSealer: {
    summary: 'Follow the pack from film enclosure and sealing into the matched shrink tunnel.',
    steps: ['Position the product or group', 'Feed and seal the shrink film', 'Transfer through the shrink tunnel'],
    check: 'Confirm feeding arrangements, pack clearances, film grade and finished-pack quality.',
  },
  turntable: {
    summary: 'A rotating table accumulates or presents bottles to the adjoining conveyor.',
    steps: ['Present stable bottles', 'Rotate and guide the containers', 'Transfer to the next station'],
    check: 'Test bottle stability, transfer direction, guide settings and adjoining conveyor height.',
  },
  capper: {
    summary: 'Follow the bottle through positioning, cap engagement and tightening.',
    steps: ['Position the bottle and cap', 'Engage and tighten the closure', 'Release the capped bottle'],
    check: 'Confirm closure fit, torque and leak testing with the intended cap and bottle samples.',
  },
  labeler: {
    summary: 'See how container presentation, label release and application work together.',
    steps: ['Space and guide the bottle', 'Dispense and apply the label', 'Discharge for placement inspection'],
    check: 'Confirm label position, container compatibility and changeover with your actual label roll.',
  },
  fillingLine: {
    summary: 'Follow the bottle between the filling, capping and labeling stations in an integrated line.',
    steps: ['Guide bottles into filling', 'Fill and close the containers', 'Label and transfer to discharge'],
    check: 'Review the included stations, product compatibility and complete-line output in a sample trial.',
  },
  auger: {
    summary: 'An auger meters a suitable powder from the hopper into a positioned container.',
    steps: ['Position the pouch or container', 'Meter the powder with the auger', 'Release and check the fill'],
    check: 'Test powder flow, dust control, fill-weight consistency and cleaning requirements.',
  },
  liquidFiller: {
    summary: 'Containers are positioned below the filling heads for a controlled dispensing cycle.',
    steps: ['Position containers below the heads', 'Dispense the selected fill', 'Release and inspect the containers'],
    check: 'Use the actual product to review viscosity, foaming, nozzle clearance and fill variation.',
  },
  shrinkTunnel: {
    summary: 'An already wrapped pack travels through the heated tunnel and leaves for cooling.',
    steps: ['Feed an appropriately wrapped pack', 'Convey through the heated tunnel', 'Cool and inspect the film finish'],
    check: 'Confirm tunnel clearance, film compatibility and heat effects on your actual product.',
  },
  lSealer: {
    summary: 'A product is enclosed in folded film, sealed on the L-bar and transferred for heat shrinking.',
    steps: ['Place the product inside the film', 'Close the L-bar sealing cycle', 'Shrink and inspect the finished pack'],
    check: 'Check film size, product clearance, seal strength and the smallest and largest pack formats.',
  },
  sleeve: {
    summary: 'A product or prepared multipack is enclosed in a film sleeve, sealed and transferred for heat shrinking.',
    steps: ['Position the product or bundle', 'Enclose and seal the film sleeve', 'Shrink, cool and inspect the pack'],
    check: 'Confirm the feeding arrangement, film compatibility, tunnel clearance and stability of the finished pack.',
  },
  pallet: {
    summary: 'The turntable and film carriage work together to wrap an appropriately prepared pallet load.',
    steps: ['Position the stable pallet load', 'Rotate and apply the stretch film', 'Finish the wrap for safe unloading'],
    check: 'Review load size, stability, film tension and access using the intended pallet configuration.',
  },
  vacuum: {
    summary: 'A suitable filled pouch is positioned in the chamber for air removal and heat sealing.',
    steps: ['Load and position the pouch mouth', 'Close the chamber, evacuate and seal', 'Vent, unload and inspect the seal'],
    check: 'Confirm chamber fit, product compatibility and seal integrity during an actual sample trial.',
  },
  vacuumRange: {
    summary: 'The selected model removes air from a compatible filled bag and seals the bag mouth.',
    steps: ['Position the bag for the selected model', 'Complete evacuation and sealing', 'Release and inspect the pack'],
    check: 'Confirm whether the quoted model uses a chamber or an external nozzle, then test bag fit, evacuation and seal integrity.',
  },
  roller: {
    summary: 'Rigid packs move across supported rollers between loading and unloading points.',
    steps: ['Place the supported carton or pack', 'Transfer across the roller section', 'Receive at the next station'],
    check: 'Confirm whether the selected conveyor is gravity-fed or powered, along with roller spacing and load support.',
  },
  conveyor: {
    summary: 'Products are supported and transferred along the selected belt or slat arrangement.',
    steps: ['Present the product at the infeed', 'Convey along the supported surface', 'Transfer smoothly at discharge'],
    check: 'Review product stability, transfer gaps, loading and working height in the agreed line layout.',
  },
  band: {
    summary: 'The pouch mouth passes through the continuous sealing path while the filled pouch is supported.',
    steps: ['Present the aligned pouch mouth', 'Guide through the sealing bands', 'Discharge and inspect the seal'],
    check: 'Confirm pouch orientation, material compatibility, filled weight and seal quality.',
  },
  tube: {
    summary: 'A compatible tube is positioned for the closing cycle and removed for inspection.',
    steps: ['Position the filled, compatible tube', 'Complete the selected sealing cycle', 'Remove and inspect the closure'],
    check: 'Confirm tube material, diameter, closure method and any coding or trimming included in the quotation.',
  },
  impulse: {
    summary: 'A prepared bag mouth is held between the jaws for the timed sealing and cooling cycle.',
    steps: ['Align the prepared bag mouth', 'Close the jaws for the sealing cycle', 'Allow cooling and release the bag'],
    check: 'Review bag material, seal length, handling and any compressed-air or safety requirements.',
  },
  bagSealer: {
    summary: 'A supported filled bag is positioned at the sealing head for the selected closing cycle.',
    steps: ['Support the bag and align its mouth', 'Complete the model-specific sealing cycle', 'Release and inspect the cooled seam'],
    check: 'Confirm the heating arrangement, jaw control, cooling requirement and bag support in the technical offer.',
  },
  mobileSealer: {
    summary: 'The mobile sealing head is secured at the bagging station before a supported bag is sealed.',
    steps: ['Secure the machine at working height', 'Support, align and seal the bag', 'Release and inspect the seam'],
    check: 'Check wheel locking, operating height, load support, cable access and the selected heating arrangement.',
  },
  pneumaticSealer: {
    summary: 'A supported upright bag is presented to the specified pneumatic sealing-jaw arrangement.',
    steps: ['Support and align the filled bag', 'Complete the pneumatic sealing cycle', 'Release and inspect the seam'],
    check: 'Confirm compressed-air requirements and have the site technical team verify the supplied equipment documentation for the intended hazardous-area classification.',
  },
} satisfies Record<string, MachineOperation>;

const profiles: Record<string, MachineOperation> = {
  'automatic-carton-taping-with-box-strapping': operations.carton,
  'semi-automatic-web-sealer-with-shrink-tunnel-bottles': operations.bottleBundle,
  'automatic-web-sealer-with-shrink-tunnel-bottles': operations.bottleBundle,
  'web-sealer-machine': operations.webSealer,
  'automatic-web-sealer-with-shrink-tunnel-box': operations.webSealer,
  'semi-automatic-web-sealer-with-shrink-tunnel': operations.webSealer,
  'semi-automatic-web-sealer-with-shrink-tunnel-box': operations.webSealer,
  'automatic-turntable-machine': operations.turntable,
  'automatic-capping-machine': operations.capper,
  'automatic-bottle-labeling-machine': operations.labeler,
  'automatic-liquid-filling-line-setup': operations.fillingLine,
  'auger-filler-machine': operations.auger,
  '6-head-liquid-filling-machine': operations.liquidFiller,
  'piston-paste-filling-machine': operations.liquidFiller,
  'semi-automatic-volumetric-piston-liquid-filling-machine': operations.liquidFiller,
  'portable-shrink-tunnel': operations.shrinkTunnel,
  'shrink-tunnel-machine': operations.shrinkTunnel,
  'chamber-shrink-tunnel': operations.shrinkTunnel,
  'l-sealer-with-shrink-tunnel-machine': operations.lSealer,
  'l-sealer-with-shrink-tunnel-machine-indian': operations.lSealer,
  'fully-automatic-l-sealer-with-shrink-tunnel-machine': operations.lSealer,
  'sleeve-shrink-wrapping-machine': operations.sleeve,
  'pallet-stretch-wrapping': operations.pallet,
  'pallet-stretch-wrapping-machine': operations.pallet,
  'pallet-stretch-wrap-machine': operations.pallet,
  'double-door-chamber-vacuum-machine-with-conveyor': operations.vacuum,
  'heavy-duty-table-top-vacuum-packaging-machines': operations.vacuumRange,
  'heavy-duty-roller-conveyor': operations.roller,
  'flexible-roller-conveyor': operations.roller,
  'heavy-duty-slat-chain-conveyor': operations.conveyor,
  'heavy-duty-slate-chain-conveyor': operations.conveyor,
  'u-type-slat-conveyor': operations.conveyor,
  'u-type-slate-conveyor': operations.conveyor,
  'pvc-belt-conveyor': operations.conveyor,
  'modular-belt-conveyor': operations.conveyor,
  'horizontal-band-sealer-machine': operations.band,
  'mini-horizontal-band-sealer': operations.band,
  'horizontal-band-sealer-master-model': operations.band,
  'master-horizontal-band-sealer': operations.band,
  'vertical-band-sealer-machine-indian-model': operations.band,
  'master-vertical-band-sealer': operations.band,
  'band-sealer-machine': operations.band,
  'tube-sealing-machine': operations.tube,
  'impulse-sealing-machine': operations.impulse,
  'dh-sealing-machine': operations.bagSealer,
  'pneumatic-vertical-sealing-machine-flame-proof': operations.pneumaticSealer,
  'mobile-sealer-machine': operations.mobileSealer,
};

export function machineOperation(slug: string): MachineOperation | undefined {
  return Object.hasOwn(profiles, slug) ? profiles[slug] : undefined;
}
