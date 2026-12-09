// Native image processing avoids Next 14's memory-heavy WebAssembly fallback.
// Limit both libvips workers and its cache for the 512 MB Render instance.
const sharp = require(process.env.NEXT_SHARP_PATH || 'sharp');
sharp.concurrency(1);
sharp.cache({ memory: 8, files: 0, items: 16 });
