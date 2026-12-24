# Google Business schedule and newly generated campaign images

The 180-article campaign has a matching Google Business update for each article. Planned Google publication is 30 minutes after the website article, at **10:30 and 16:30 Asia/Kolkata**, from **25 December 2026 through 24 March 2027**. Each update has its own article introduction and tracked Learn More link.

The user's existing, authorized Chrome session is used for Google's native post scheduler. The private admin calendar at `https://spectrapackmachines.com/admin/blogs/campaign` reports actual queue receipts rather than treating a prepared export as a scheduled post. A saved future post that Google still marks Pending is shown separately as awaiting Google review. Google controls moderation and publication.

The browser workflow checks the description, date, time, schedule switch, article link and new image before final submission. It records an intent before clicking Post, and reconciles any uncertain outcome before retrying. Saved schedule fields are read back for the first posts and periodic samples. Final Google list reconciliation checks scheduled dates. Existing older business posts are preserved.

## Images

**18 newly generated topic illustrations** serve the 18 editorial groups, ten relevant articles per illustration. All 180 website hero images, Pinterest exports and derived social previews point to the new set in `public/images/campaign/`. Google posts upload the corresponding new PNG directly. Old catalog photos are not used as campaign post images.

Images were generated with built-in imagegen on 24 December 2026. They use the plain company name, website address and an Application illustration label. They represent applications rather than claiming to photograph an actual offered model. All prompts and final project paths are recorded in [generated-image-prompts.json](./generated-image-prompts.json).

## Verification and maintenance

The existing article text and website publication times are preserved. `campaign:build` normalizes Windows line endings before parsing Markdown, so article introductions remain paragraph-length after checkout on Windows.

Validation: `npm run verify:campaign`, `npm run verify:campaign-worker`, production build, private receipt readback and anonymous-access checks. Publication counts are stored in private Supabase site settings; no browser login credentials are stored in the repository.

Once an update is saved in Google's native schedule, its future publication does not require this computer or Chrome to stay open. The 180-row `native-schedule-prepared.json` is preparation material, not provider proof. Actual delivery evidence is maintained separately in the private calendar and task delivery report.
