const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function loadSource(filename, imports = {}) {
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  const requireFixture = name => {
    if (Object.hasOwn(imports, name)) return imports[name];
    if (name === './data') return { PRODUCTS: loadSource('src/lib/products.ts').PRODUCTS };
    if (name === './machine-operation') return loadSource('src/lib/machine-operation.ts');
    if (name === './machine-experience' || name === '@/lib/machine-experience') return loadSource('src/lib/machine-experience.ts');
    throw new Error(`Unexpected import in isolated media check: ${name}`);
  };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename })(requireFixture, module, module.exports);
  return module.exports;
}

const reviewed = {
  title: 'Band sealer operation visualisation',
  description: 'AI-generated illustration of pouch feeding, continuous sealing and discharge.',
  src: '/videos/machines/band-sealer-machine.mp4',
  poster: '/images/machine-videos/band-sealer-machine.webp',
  uploadedAt: '2026-12-28T08:00:00Z',
  durationSeconds: 6,
  source: 'higgsfield',
  reviewed: true,
  verification: { exactModel: true, fullCycle: true, backgroundFree: true, silent: true },
};

function mediaWith(entry) {
  return loadSource('src/lib/machine-videos.ts', { '@/content/machine-videos.json': { 'band-sealer-machine': entry } });
}

test('every catalog and published machine profile has a three-step operating explanation', () => {
  const { machineOperation } = loadSource('src/lib/machine-operation.ts');
  const { PRODUCTS } = loadSource('src/lib/products.ts');
  const { MACHINE_PURCHASE_DETAILS } = loadSource('src/lib/machine-purchase-details.ts');
  const slugs = new Set([...PRODUCTS.map(product => product.slug), ...Object.keys(MACHINE_PURCHASE_DETAILS)]);
  assert(slugs.size >= 33);
  for (const slug of slugs) {
    const operation = machineOperation(slug);
    assert(operation, `Operating explanation missing: ${slug}`);
    assert.equal(operation.steps.length, 3);
    assert(operation.steps.every(step => typeof step === 'string' && step.trim().length > 8));
    assert(operation.summary.length > 40);
    assert(operation.check.length > 40);
  }
  assert.equal(machineOperation('unknown-new-model'), undefined);
  assert.equal(machineOperation('__proto__'), undefined);
});

test('unreviewed, incomplete or unsafe video entries cannot create a player or video schema', () => {
  const invalid = [
    null, [], {}, 'not a video',
    { ...reviewed, reviewed: false },
    { ...reviewed, reviewed: 'true' },
    { ...reviewed, verification: undefined },
    ...['exactModel', 'fullCycle', 'backgroundFree', 'silent'].map(field => ({ ...reviewed, verification: { ...reviewed.verification, [field]: false } })),
    { ...reviewed, source: 'unknown' },
    { ...reviewed, source: 'Gemini' },
    { ...reviewed, source: '__proto__' },
    { ...reviewed, source: 'gemini', reviewed: false },
    { ...reviewed, source: 'gemini', src: 'https://gemini.example/temporary.mp4' },
    { ...reviewed, src: 'https://temporary.example/video.mp4?token=expires' },
    { ...reviewed, src: '/videos/machines/../private.mp4' },
    { ...reviewed, poster: 'data:image/png;base64,abc' },
    { ...reviewed, durationSeconds: 0 },
    { ...reviewed, durationSeconds: '6' },
    { ...reviewed, uploadedAt: '2026-12-28' },
    { ...reviewed, uploadedAt: 'not-a-date' },
    { ...reviewed, title: ' ' },
  ];
  for (const entry of invalid) {
    const media = mediaWith(entry);
    assert.equal(media.machineVideo('band-sealer-machine'), undefined);
    assert.equal(media.machineVideoSchema('band-sealer-machine', 'https://spectrapackmachines.com'), undefined);
  }
});

test('reviewed clips preserve provider metadata without a visible video caption', () => {
  const { default: MachineMedia } = loadSource('src/components/machines/MachineMedia.tsx', {
    react: { useRef: () => ({ current: null }), useState: () => [false, () => undefined], useEffect: () => undefined },
    'react/jsx-runtime': require('react/jsx-runtime'),
    'next/image': () => null,
    '@/lib/image-utils': { shouldBypassNextImageOptimization: () => false },
    './MachineMedia.module.css': {},
  });
  for (const source of ['higgsfield', 'gemini']) {
    const clip = { ...reviewed, source };
    const media = mediaWith(clip);
    assert.deepEqual(media.machineVideo('band-sealer-machine'), clip);
    const schema = media.machineVideoSchema('band-sealer-machine', 'https://spectrapackmachines.com');
    assert.equal(schema['@type'], 'VideoObject');
    assert.equal(schema.contentUrl, 'https://spectrapackmachines.com/videos/machines/band-sealer-machine.mp4');
    assert.equal(schema.thumbnailUrl[0], 'https://spectrapackmachines.com/images/machine-videos/band-sealer-machine.webp');
    assert.equal(schema.uploadDate, clip.uploadedAt);
    assert.equal(schema.duration, 'PT6S');
    assert.equal(media.heroMachineVideo('sealing-machines', '/products/band-sealer-machine'), clip);
    assert.equal(media.heroMachineVideo('sealing-machines', '/products/another-model'), undefined);
    assert.equal(media.heroMachineVideo('unknown-admin-slide', '/products/band-sealer-machine'), undefined);
    assert.equal(media.machineVideo('__proto__'), undefined);
    const figure = MachineMedia({ title: 'Band sealer', image: '/test-image.png', video: clip });
    assert.equal(figure.props['data-machine-media'], `${source}-video`);
    const caption = figure.props.children.find(child => child?.type === 'figcaption');
    assert.equal(caption, undefined);
    const screen = figure.props.children.find(child => child?.type === 'div');
    assert.equal(screen.props.children.some(child => child?.type === 'span'), false, 'Reviewed videos must have no visible operation badge');
  }
});

test('homepage excludes the nine removed slides and preserves remaining order', () => {
  const snapshot = JSON.parse(fs.readFileSync('tests/fixtures/hero-catalogue-2026-12-30.json', 'utf8'));
  const configured = snapshot.originalSlides.map(slide => ({ ...slide, accent: '', subtitle: '', description: '**Original** catalogue reference', imageAlt: slide.title, quoteHref: '/contact', highlights: [], machineCount: 1 }));
  const media = mediaWith(undefined);
  const slides = media.buildMachineVideoSlides(snapshot.products, configured);
  assert.equal(slides.length, 22);
  assert.equal(new Set(slides.map(slide => slide.id)).size, 22);
  assert.deepEqual(slides.slice(0, 3).map(slide => slide.machineSlug), ['automatic-web-sealer-with-shrink-tunnel-box', 'semi-automatic-web-sealer-with-shrink-tunnel', 'fully-automatic-l-sealer-with-shrink-tunnel-machine']);
  assert(!slides.some(slide => slide.id === 'featured-atta-packaging-line'));
  const priorityLinks = new Set(slides.slice(0, 3).map(slide => slide.detailHref));
  const semiL = 'l-sealer-with-shrink-tunnel-machine';
  const removedLinks = new Set(['/products/' + semiL, '/products/' + semiL + '-indian']);
  assert(!slides.some(slide => removedLinks.has(slide.detailHref) || slide.machineSlug === semiL));
  const retained = configured.filter(slide => slide.id !== 'featured-atta-packaging-line' && !removedLinks.has(slide.detailHref) && !['web-sealer-machines', 'sealing-machines', 'pneumatic-impulse-sealing', 'conveyors', 'shrink-wrapping-machines', 'vacuum-packaging-machines'].includes(slide.id));
  assert(!slides.some(slide => ['web-sealer-machines', 'sealing-machines', 'pneumatic-impulse-sealing', 'conveyors', 'shrink-wrapping-machines', 'vacuum-packaging-machines', 'machine-video-shrink-tunnel-machine'].includes(slide.id)));
  assert.deepEqual(slides.slice(3, -5).map(slide => slide.id), retained
    .filter(slide => !priorityLinks.has(slide.detailHref))
    .map(slide => slide.id));
  for (const original of retained) assert(slides.some(slide => slide.detailHref === original.detailHref), `Original machine destination missing: ${original.id}`);
  assert.equal(slides[2].detailHref, '/products/automatic-l-sealer-spalst-303');
  const lCard = media.categoryMachinePreview({ slug: 'l-sealer-with-shrink-tunnel' }, snapshot.products);
  assert.equal(lCard.machineSlug, slides[2].machineSlug);
  assert.equal(lCard.video, media.automaticLPreview);
  assert.equal(slides[0].productionSpec, 'Catalogue capacity: 10\u201312 boxes/min');
  assert.equal(slides[1].productionSpec, 'Catalogue capacity: 5 boxes/min');
  assert(slides.every(slide => !/[*_`]/.test(slide.description)), 'Descriptions must be plain text');
  assert.deepEqual(slides.slice(-5, -3).map(slide => slide.machineSlug), ['flexible-roller-conveyor', 'modular-belt-conveyor']);
  assert.deepEqual(slides.slice(-3).map(slide => slide.machineSlug), [
    'carton-stretch-wrapping-machine', 'vertical-band-sealer-machine-indian-model', media.augerFeeder.slug,
  ]);
  assert.equal(media.categoryMachinePreview({slug: 'band-sealing-machines'}, snapshot.products).machineSlug, slides.at(-2).machineSlug);
  assert.notEqual(media.machineIllustration('auger-filler-machine').src, media.machineIllustration(media.augerFeeder.slug).src);
  const keys = new Set();
  for (const slide of slides) {
    const hero = media.heroMachineVideo(slide.id, slide.detailHref);
    if (!hero) continue;
    const key = slide.machineSlug;
    keys.add(key);
    const preview = media.machineIllustration(key);
    const detail = media.productIllustration(key);
    assert.equal(new Set([hero.src, preview.src, detail.src]).size, 3);
    for (const file of [hero, preview, detail]) {
      assert(fs.statSync('public' + file.src).size > 0);
      assert(fs.statSync('public' + file.poster).size > 0);
    }
    assert(fs.statSync('public' + preview.src).size < 700000);
    assert.equal(media.machineVideoSchema(key, 'https://example.com'), undefined);
  }
  assert.equal(keys.size, 20);
  for (const slug of ['automatic-capping-machine', 'automatic-turntable-machine', 'piston-paste-filling-machine', 'automatic-liquid-filling-line-setup', '6-head-liquid-filling-machine']) {
    assert(keys.has(slug));
    assert.equal(media.heroMachineVideo(slug, '/products/not-this-machine'), undefined);
  }
  assert.notEqual(media.machineIllustration(media.volumetricFiller.slug).src, media.machineIllustration(media.pasteFiller.slug).src);
  for (const slug of ['flexible-roller-conveyor', 'modular-belt-conveyor', 'portable-shrink-tunnel', media.volumetricFiller.slug]) {
    assert(keys.has(slug));
    assert.equal(media.heroMachineVideo(slug, '/products/not-this-machine'), undefined);
  }
  const illustration = media.heroMachineVideo(slides[0].id, slides[0].detailHref);
  assert.equal(illustration.illustration, true);
  assert.equal(media.machineVideoSchema(slides[0].machineSlug, 'https://example.com'), undefined);
  const card = media.categoryMachinePreview({ slug: slides[0].machineSlug }, snapshot.products).video;
  assert.equal(card, media.machineIllustration(slides[0].machineSlug));
  assert(illustration.src.endsWith('-hero.webm'));
  assert(card.src.endsWith('.mp4'));
  for (const asset of [illustration.src, illustration.poster, card.src, card.poster]) assert(fs.existsSync('public' + asset));
  const pallet = slides.find(slide => slide.detailHref === '/products/pallet-stretch-wrapping');
  const palletHero = media.heroMachineVideo(pallet.id, pallet.detailHref);
  const palletCard = media.categoryMachinePreview({slug: 'pallet-stretch-wrapping'}, snapshot.products);
  assert.equal(palletCard.video, media.machineIllustration('pallet-stretch-wrapping'));
  assert.equal(media.heroMachineVideo(pallet.id, '/products/automatic-turntable-machine'), undefined);
  for (const video of [palletHero, palletCard.video]) {
    assert(fs.existsSync('public' + video.src));
    assert(fs.existsSync('public' + video.poster));
  }
  for (const slug of [slides[0].machineSlug, slides[2].machineSlug, 'pallet-stretch-wrapping']) {
    const detail = media.productIllustration(slug);
    assert.notEqual(detail.src, media.machineIllustration(slug).src);
    assert(fs.existsSync('public' + detail.src));
  }
  const automatic = media.heroMachineVideo(slides[2].id, slides[2].detailHref);
  assert.equal(automatic.src, '/videos/machines/v2-l-sealer-hero.webm');
  assert.equal(media.heroMachineVideo(slides[2].id, '/products/' + semiL), undefined);
  assert.equal(media.machineIllustration(semiL), undefined);
  for (const video of [automatic, media.automaticLPreview]) {
    assert(fs.existsSync('public' + video.src));
    assert(fs.existsSync('public' + video.poster));
  }
  assert.equal(media.heroMachineVideo(slides[1].id, slides[1].detailHref).src, '/videos/machines/v2-semi-web-hero.webm');
  assert.equal(media.machineIllustration('semi-automatic-web-sealer-with-shrink-tunnel-bottles'), undefined);
  assert.equal(media.heroMachineVideo('priority-' + semiL, '/products/' + semiL), undefined);
});

test('model identifiers and production rates do not invent specifications', () => {
  const { machineModelIdentifier, productionSpecification, plainCarouselText } = loadSource('src/lib/machine-experience.ts');
  assert.equal(machineModelIdentifier('Catalog Range'), undefined);
  assert.equal(machineModelIdentifier('SPALST-303'), 'SPALST-303');
  assert.equal(productionSpecification({ Capacity: '500 g', Voltage: '220 V' }), undefined);
  assert.equal(productionSpecification({ Speed: '3-8 m/min' }), 'Speed: 3-8 m/min');
  assert.equal(plainCarouselText('**L Sealer** by **Spectra Pack Machines**'), 'L Sealer by Spectra Pack Machines');
});

test('category hero videos match the machine linked by the displayed slide', () => {
  const { resolveHeroSlidesForDisplay } = loadSource('src/lib/home-hero.ts', {
    './categories': { getCategoryShowcase: () => { throw new Error('Unexpected catalogue lookup'); } },
  });
  const { MACHINE_PURCHASE_DETAILS } = loadSource('src/lib/machine-purchase-details.ts');
  const clips = Object.fromEntries(Object.keys(MACHINE_PURCHASE_DETAILS).map(slug => [slug, { ...reviewed, title: slug }]));
  const media = loadSource('src/lib/machine-videos.ts', { '@/content/machine-videos.json': clips });
  const categoryIds = ['sealing-machines', 'shrink-wrapping-machines', 'heavy-duty-shrink-tunnel-machines', 'conveyors', 'conveyor-systems'];
  for (const id of categoryIds) {
    const [slide] = resolveHeroSlidesForDisplay([{
      id, accent: '', categoryName: '', title: '', subtitle: '', description: '', imageAlt: '',
      detailHref: '/products', quoteHref: '/contact', sourceType: 'default',
    }]);
    const clip = media.heroMachineVideo(id, slide.detailHref);
    assert(clip, `No machine selected for ${id}`);
    if (id === 'heavy-duty-shrink-tunnel-machines') {
      assert.equal(slide.detailHref, '/products/portable-shrink-tunnel');
      assert.equal(clip.src, '/videos/machines/v2-portable-hero.webm');
      assert.equal(media.heroMachineVideo(id, '/products/shrink-tunnel-machine'), undefined);
    } else {
      assert.equal(`/products/${clip.title}`, slide.detailHref, `Hero video and linked model differ for ${id}`);
    }
  }
});

test('every enabled video has exported media files before it can be published', () => {
  const manifest = JSON.parse(fs.readFileSync('src/content/machine-videos.json', 'utf8'));
  const media = loadSource('src/lib/machine-videos.ts', { '@/content/machine-videos.json': manifest });
  for (const slug of Object.keys(manifest)) {
    const video = media.machineVideo(slug);
    if (manifest[slug]?.reviewed === true) assert(video, `Invalid reviewed video metadata: ${slug}`);
    if (!video) continue;
    assert(fs.existsSync(`public${video.src}`), `Missing exported video: ${slug}`);
    assert(fs.existsSync(`public${video.poster}`), `Missing exported poster: ${slug}`);
  }
});

test('known hero summaries end in complete sentences and the volumetric filler keeps its complete name', () => {
  const { machineHeroSummary, machineHeroTitle } = loadSource('src/lib/machine-experience.ts');
  for (const slug of ['6-head-liquid-filling-machine', 'auger-filler-machine', 'automatic-bottle-labeling-machine', 'automatic-liquid-filling-line-setup', 'semi-automatic-volumetric-piston-liquid-filling-machine']) {
    const summary = machineHeroSummary(slug, 'The machine is used to.');
    assert(/[.!?]$/.test(summary));
    assert(!/\b(and|other|to|filling|capping)[.!?]*$/i.test(summary), summary);
  }
  assert(machineHeroTitle('semi-automatic-volumetric-piston-liquid-filling-machine', 'Semi-Automatic Volumetric Piston Liquid').endsWith('Filling Machine'));
});

test('category hover candidates require the matching product and a verified ten-second complete background-free cycle', () => {
  const alpha = { slug: 'band-sealer-machine', title: 'Band sealer', image: '/alpha.png', category: 'Sealing', categorySlug: 'sealing' };
  const beta = { slug: 'another-model', title: 'Another model', image: '/beta.png', category: 'Another range', categorySlug: 'another' };
  const category = { name: 'Sealing', slug: 'sealing', image: '/alpha.png', description: '', accent: '', machineCount: 1, sortOrder: 0 };
  const clip = { ...reviewed, durationSeconds: 10 };
  const withManifest = manifest => loadSource('src/lib/machine-videos.ts', { '@/content/machine-videos.json': manifest });
  const media = withManifest({ 'band-sealer-machine': clip, 'another-model': { ...clip, title: 'Unrelated model' } });
  const selected = media.categoryMachinePreview(category, [beta, alpha]);
  assert.equal(selected.machineSlug, alpha.slug);
  assert.equal(selected.image, alpha.image);
  assert.equal(selected.video.title, clip.title);
  assert.equal(withManifest({ 'band-sealer-machine': { ...clip, durationSeconds: 6 } }).categoryMachinePreview(category, [alpha]).video, undefined);
  assert.equal(withManifest({ 'band-sealer-machine': { ...clip, verification: { ...clip.verification, fullCycle: false } } }).categoryMachinePreview(category, [alpha]).video, undefined);
  assert.equal(media.categoryMachinePreview({ ...category, name: 'Unknown', slug: 'unknown' }, [beta, alpha]).video, undefined);
  const webm = { ...clip, src: '/videos/machines/band-sealer-machine.webm' };
  assert.equal(withManifest({ 'band-sealer-machine': webm }).machineVideoMimeType(webm), 'video/webm');
});

test('category previews respond to mouse and keyboard focus without autoplay on touch hover', () => {
  const slots = []; let cursor = 0;
  const marker = () => null;
  const preview = { image: '/machine.png', imageAlt: 'Matching machine', machineSlug: 'machine', video: { ...reviewed, durationSeconds: 10 } };
  const Cards = loadSource('src/components/home/CategoryMachineCards.tsx', {
    react: { useRef: () => ({ current: null }), useEffect: () => {}, useState: initial => { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = value; }]; } },
    'react/jsx-runtime': require('react/jsx-runtime'), 'next/image': marker, 'next/link': marker,
    'lucide-react': { ArrowRight: marker }, '@/lib/machine-videos': { categoryMachinePreview: () => preview },
    '@/lib/machine-experience': loadSource('src/lib/machine-experience.ts'), '@/lib/image-utils': { shouldBypassNextImageOptimization: () => false },
    '@/components/machines/MachineYouTube': loadSource('src/components/machines/MachineYouTube.tsx', {
      'react/jsx-runtime': require('react/jsx-runtime'), './MachineYouTube.module.css': {}, '@/lib/machine-demos': loadSource('src/lib/machine-demos.ts'),
    }),
    '@/components/machines/MachineMedia': marker, './CategoryMachineCards.module.css': {},
  }).default;
  const list = Cards({ categories: [{ name: 'Machines', slug: 'machines', description: '', accent: '', machineCount: 1 }], products: [] });
  const child = list.props.children[0];
  const render = () => { cursor = 0; return child.type(child.props).props.children; };
  const video = article => article.props.children[0].props.children;
  let card = render(); assert.equal(video(card).props.autoPlay, false);
  card.props.onPointerEnter({ pointerType: 'touch' }); card = render(); assert.equal(video(card).props.autoPlay, false);
  card.props.onPointerEnter({ pointerType: 'mouse' }); card = render(); assert.equal(video(card).props.autoPlay, true);
  card.props.onPointerLeave(); card = render(); assert.equal(video(card).props.autoPlay, false);
  card.props.onFocusCapture(); card = render(); assert.equal(video(card).props.autoPlay, true);
  card.props.onBlurCapture({ currentTarget: { contains: () => false }, relatedTarget: null }); card = render(); assert.equal(video(card).props.autoPlay, false);
});

test('cities feature the four sealers first without dropping other published machines', () => {
  const { marketCatalogue, marketProduct } = loadSource('src/lib/sealer-markets.ts', {
    './products': loadSource('src/lib/products.ts'),
  });
  const { products } = JSON.parse(fs.readFileSync('tests/fixtures/hero-catalogue-2026-12-30.json', 'utf8'));
  const ordered = marketCatalogue(products);
  assert.deepEqual(ordered.slice(0, 4).map(p => p.slug), [
    'automatic-web-sealer-with-shrink-tunnel-box', 'semi-automatic-web-sealer-with-shrink-tunnel',
    'automatic-l-sealer-spalst-303', 'l-sealer-with-shrink-tunnel-machine',
  ]);
  assert.equal(ordered[2].modelNo, 'SPALST-303');
  assert.equal(marketProduct('unpublished', products), undefined);
  assert.deepEqual(ordered.slice(4), products.filter(p => !ordered.slice(0, 4).some(m => m.slug === p.slug)));
});

test('YouTube demos distinguish web sealer variants and omit unmatched machines', () => {
  const { default: Demo, demosFirst } = loadSource('src/components/machines/MachineYouTube.tsx', {
    'react/jsx-runtime': require('react/jsx-runtime'), './MachineYouTube.module.css': {}, '@/lib/machine-demos': loadSource('src/lib/machine-demos.ts'),
  });
  const items = ['one', 'portable-shrink-tunnel', 'two', 'band-sealer-machine'];
  assert.deepEqual(demosFirst(items, slug => slug), [items[1], items[3], items[0], items[2]]);
  assert.equal(items[0], 'one');
  const link = slug => Demo({ slug, title: 'Machine', active: false });
  assert.equal(link('automatic-web-sealer-with-shrink-tunnel-box').props.href, 'https://www.youtube.com/watch?v=vRTH8c58LgA');
  const bottles = link('automatic-web-sealer-with-shrink-tunnel-bottles');
  assert.equal(bottles.props.href, 'https://www.youtube.com/watch?v=nMFK3LHtfgw');
  assert.equal(bottles.props.target, '_blank');
  assert.equal(bottles.props.tabIndex, -1);
  assert.equal(link('unknown'), null);
  assert.equal(link(undefined), null);
});
