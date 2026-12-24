import { getBlogBySlug, listBlogs } from './cms';
import { getEditorialGuide, mergePublicBlogs } from './editorial-guides';
import { getDueCampaignBlog, listDueCampaignBlogs } from './machine-blog-campaign';

export async function listPublicBlogs() {
  // A CMS outage must not hide the independent, versioned guide library.
  const cmsBlogs = await listBlogs({ publishedOnly: true, access: 'public' }).catch(() => []);
  // Evaluate time after the cached CMS read: a deployment or cron is not needed
  // to release either daily article. CMS records retain precedence by slug.
  return mergePublicBlogs([...listDueCampaignBlogs(), ...cmsBlogs]);
}

export async function getPublicBlogBySlug(slug: string) {
  const cmsBlog = await getBlogBySlug(slug, { publishedOnly: true, access: 'public' }).catch(() => null);
  return cmsBlog || getEditorialGuide(slug) || getDueCampaignBlog(slug);
}
