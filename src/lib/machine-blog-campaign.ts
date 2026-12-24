import type { BlogRecord } from './cms';
import records from '../content/machine-blog-campaign.json';

export const MACHINE_CAMPAIGN_ID = 'machine-guides-20261225-20270324';
export const MACHINE_CAMPAIGN = records;
export type CampaignArticle = typeof records[number];

export function isCampaignArticleDue(article: CampaignArticle, now = Date.now()) {
  return Date.parse(article.publishAt) <= now;
}

export function campaignBlog(article: CampaignArticle): BlogRecord {
  return {
    id: `campaign-${article.sequence}`, slug: article.slug, title: article.title,
    excerpt: article.excerpt,
    content: JSON.stringify({ body: article.body, leftImage: article.image, leftImageAlt: article.imageAlt }),
    image: article.image, categoryId: '', featuredProductId: '',
    seoTitle: article.title, seoDesc: article.excerpt, published: true,
    createdAt: article.publishAt, updatedAt: article.publishAt,
    productSlugs: [article.productSlug], serviceSlugs: ['consultation'], relatedGuideSlugs: [],
  };
}

export function listDueCampaignBlogs(now = Date.now()) {
  return MACHINE_CAMPAIGN.filter(article => isCampaignArticleDue(article, now)).map(campaignBlog);
}

export function getDueCampaignBlog(slug: string, now = Date.now()) {
  const article = MACHINE_CAMPAIGN.find(item => item.slug === slug && isCampaignArticleDue(item, now));
  return article ? campaignBlog(article) : null;
}

export function campaignPromotion(article: CampaignArticle) {
  const canonical = `https://spectrapackmachines.com/blog/${article.slug}`;
  const link = (source: string) => `${canonical}?utm_source=${source}&utm_medium=organic_social&utm_campaign=${MACHINE_CAMPAIGN_ID}`;
  const plain = article.body.split('\n\n')[0].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  return {
    canonical,
    facebook: { message: `${article.title}\n\n${plain}\n\nRead the application checks and trial checklist.\n\n#PackagingMachinery #SpectraPackMachines`, link: link('facebook') },
    googleBusiness: { languageCode: 'en', topicType: 'STANDARD', summary: `${article.title}\n\n${plain}\n\nRead the practical machine guide from Spectra Pack Machines.`, callToAction: { actionType: 'LEARN_MORE', url: link('google_business') } },
    pinterest: { title: article.title.slice(0, 100), description: `${plain}\n\nPractical packaging-machine checks from Spectra Pack Machines.`.slice(0, 500), link: link('pinterest'), image: new URL(article.image, 'https://spectrapackmachines.com').href, altText: article.imageAlt },
    medium: { title: article.title, canonicalUrl: canonical, contentFormat: 'markdown', content: `# ${article.title}\n\n${article.body.replace(/\]\(\//g, '](https://spectrapackmachines.com/')}`, tags: ['Packaging', 'Manufacturing', 'Machinery'], publishStatus: 'draft' },
    linkedin: { text: `${article.title}\n\n${plain}\n\nApplication checks and sample-trial questions: ${link('linkedin')}` },
    blogger: { title: article.title, canonicalUrl: canonical, markdown: article.body },
  };
}
