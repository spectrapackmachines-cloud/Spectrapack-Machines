import { listPublicBlogs } from '@/lib/public-blogs';

export const dynamic = 'force-dynamic';
const xml = (value: string) => value.replace(/[<>&"']/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[char]!));
export async function GET() {
  const blogs = await listPublicBlogs();
  const items = blogs.slice(0, 50).map(blog => {
    const url = `https://spectrapackmachines.com/blog/${blog.slug}`;
    return `<item><title>${xml(blog.title)}</title><link>${xml(url)}</link><guid isPermaLink="true">${xml(url)}</guid><description>${xml(blog.excerpt)}</description><pubDate>${new Date(blog.createdAt).toUTCString()}</pubDate></item>`;
  }).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Spectra Pack Machines — Packaging Guides</title><link>https://spectrapackmachines.com/blog</link><description>Practical machine selection, production trials and packaging-line guidance.</description><language>en-IN</language><atom:link href="https://spectrapackmachines.com/blog/feed.xml" rel="self" type="application/rss+xml"/>${items}</channel></rss>`, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'no-store' } });
}
