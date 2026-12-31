const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { require: load } = require('tsx/cjs/api');
const { getEditorialGuide, mergePublicBlogs } = load('../src/lib/editorial-guides.ts', __filename);
const posts = require('../src/lib/january-2027-guides.json');

test('January campaign unlocks one article daily at 10 IST, including direct lookups', () => {
  const slugs = new Set(posts.map(p => p.slug));
  assert.equal(slugs.size, 29);
  const visible = now => mergePublicBlogs([], now).filter(post => slugs.has(post.slug));
  for (const [i, post] of posts.entries()) {
    const at = Date.UTC(2027, 0, i + 1, 4, 30);
    assert.equal(Date.parse(post.publishedAt), at);
    assert.equal(visible(at - 1).length, i);
    assert.equal(getEditorialGuide(post.slug, at - 1), null);
    const latest = visible(at)[0];
    assert.equal(latest.slug, post.slug);
    assert.equal(latest, getEditorialGuide(post.slug, at));
    assert.equal(latest.published, true);
    assert.ok(fs.existsSync('public' + post.image));
    assert.ok(post.body.includes('/products/' + post.products[0]));
    assert.ok(post.body.includes('landing=/blog/' + post.slug));
    assert.ok(post.body.includes('https://www.youtube.com/watch?v='));
    for (const link of post.related) assert.ok(getEditorialGuide(link, at));
    const replacement = { ...latest, title: 'CMS revision' };
    assert.equal(mergePublicBlogs([replacement], at).find(p => p.slug === post.slug), replacement);
  }
  assert.equal(visible(Date.UTC(2027, 1, 1)).length, 29);
});
