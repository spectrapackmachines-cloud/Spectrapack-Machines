# Machine articles: 90-day publication campaign

The campaign contains 180 individually written application and buying articles (43,386 words including the company/application footers; at least 226 words per article). Topics rotate across 18 groups so consecutive days cover machine applications, purchasing, commissioning and production questions. No existing CMS article is replaced.

## Website schedule

- Dates: **25 December 2026–24 March 2027**, inclusive.
- Time zone: **Asia/Kolkata**; releases at **10:00 and 16:00 IST** every day.
- First article: “Bottle Bundle Trials: Preventing Toppling at the Web Sealer Infeed”.
- Second article: “Packaging Machine Quotes: Separating the Base Machine From the Working System”.
- Admin review: `https://spectrapackmachines.com/admin/blogs/campaign`.
- Public RSS: `https://spectrapackmachines.com/blog/feed.xml`.

Publication uses the server clock on each public request. It does not depend on an open laptop, browser, ChatGPT task or a daily deployment. Before release, campaign articles return 404 and are omitted from blog listings, RSS and the sitemap. The sitemap and RSS are dynamic. CMS articles retain precedence if a published CMS record uses the same slug.

The admin calendar provides all release times, private article and image previews, Facebook delivery status, Google Business scheduling receipts and a complete content/channel export. Existing CMS posts remain in the normal editor. Scheduled campaign content is maintained in the versioned Markdown library; editing those Markdown files requires regenerating the campaign and deploying the change. All 180 articles use newly generated topic illustrations; [image prompts and Google scheduling notes](../google-business-campaign-20261224/README.md) document the assets and queue verification.

## Facebook automation

Target: the verified **Spectra Pack Machines** page, ID `1390346030827532`. Existing authorized credentials were checked for page content permission and page-token access.

The `Machine blog campaign` GitHub workflow runs at 10:15 and 16:15 IST, after each website release. GitHub scheduling can be delayed. It calls a server endpoint using a dedicated scoped secret stored in GitHub Actions secrets. No Facebook credential is committed to the repository or stored in a ChatGPT task.

The worker verifies the public article is readable before promotion. A unique private database claim prevents concurrent runs from publishing the same article twice. Successful provider IDs are recorded. An ambiguous timeout or rejected submission requires review rather than automatic reposting. Catch-up is capped at two posts per run. Facebook can be paused by setting `facebookEnabled` to `false` in the private `machine_blog_campaign_control` site setting.

The public repository uses standard GitHub-hosted Linux runners. A weekly, non-sensitive worker audit is committed to the default branch during the campaign. This documents activity and avoids GitHub's automatic suspension of scheduled workflows after 60 inactive days. Scheduled submissions stop after the campaign/catch-up date guard; no paid social scheduling service has been added. See [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) and [workflow inactivity rules](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows).

## Other channels: prepared, awaiting publishing access

These exports are **copy prepared for 180 articles**, not confirmation of submissions or platform schedules:

| Channel | Prepared material | Remaining dependency |
|---|---|---|
| Google Business Profile | Short update, new generated image and Learn More link for every article | Native scheduling is performed in the authorized business Chrome session; actual queued/review-pending counts appear in the admin calendar. |
| Pinterest | Titles, descriptions, newly generated image URLs and tracked article links | Authorized account/board and production-capable publishing access. |
| Medium | 180 Markdown import files, original canonical URLs and article copy | Supported account import/publishing workflow; the official API is unsupported. |
| LinkedIn | Article-specific introductory posts and tracked links | Posting access to the intended owned profile/page. |
| Blogger | Article copy and original-source reference | Publishing access to the intended owned blog. |

Google's post API requires Business Profile scopes; Ads access does not supply them: [official create-post documentation](https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts/create). Pinterest trial-created Pins are private sandbox entities, so a sandbox receipt would not demonstrate audience promotion: [Pinterest access tiers](https://developers.pinterest.com/docs/key-concepts/access-tiers/). Medium marks its API unsupported and does not accept new OAuth integrations: [Medium API documentation](https://github.com/Medium/medium-api-docs).

The Google Business native scheduler is now accessible through the user's authorized Chrome session. Google Ads OAuth alone still does not supply Business Profile API access. No browser cookies or passwords were extracted, and no paid scheduling subscription was added.

## Files and maintenance

- `calendar.csv`: the full 180-release calendar in IST.
- `channel-copy.json`: channel-specific copies and canonical/tracked links.
- `pinterest-prepared.csv`: prepared Pin metadata; not a native-scheduler receipt.
- `medium-import/001.md` through `180.md`: prepared imports with original-source references.
- `content/machine-campaign/*.md`: the authored source articles.
- `src/content/machine-blog-campaign.json`: reproducible publication data.

Run `npm run campaign:build`, then `npm run campaign:export` after editing source articles. Run `npm run verify:campaign`, `npm run verify:campaign-worker` and the production build before release.

The articles use the company's existing catalog and practical application questions. They do not invent prices, certifications, customer results, guaranteed output or traffic promises. Web-sealer/L-sealer manufacture is distinguished from the supply of other listed equipment. Publication volume alone is not a promise of rankings or enquiries.
