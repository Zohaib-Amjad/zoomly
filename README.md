# Zoomly v0.2

Zoomly has all eight toolkits: **SEO**, **AI Visibility**, **Traffic & Market**, **Content**, **Local**, **Social**, **Advertising** and **PR**. Built with Next.js 16 (App Router), TypeScript and Tailwind CSS 4. Everything runs on free sources, and every number comes from the user's own data or a live free source: the app ships with no sample or made-up figures.

- **Site Audit**: crawls a website (up to 100 pages), checks 28 things per page and site (status codes, broken links, titles, descriptions, H1, noindex, viewport, mixed content, alt text, word count, canonical, Open Graph, structured data, speed, redirects, robots.txt, sitemap) and gives a 0 to 100 health score, issues with fixes, a pages table, CSV export and audit history.
- Site audits are capped at `ZOOMLY_AUDIT_HOURLY_LIMIT` (default 30) per visitor per hour.
- **Page checker**: paste a page's HTML to check one page (works without the server).
- **Search Console**: import Google's Performance export (ZIP or CSVs), or connect with Google sign-in for live data. Shows clicks, impressions, CTR, position, daily trend, top queries, pages, countries, devices, and "Quick wins" (queries ranked 4 to 20).

- **AI Visibility**: asks AI models the questions your customers ask and shows whether they name your brand, in what position, which competitors they name, whether they link your site, share of voice, questions where only competitors appear, and history. Two ways to get answers:
  - **Paste answers myself (free, no setup)**: Zoomly lists each question; you ask it on the free ChatGPT, Gemini, Claude or Perplexity website and paste the answer back.
  - **Ask automatically**: switched on per model by an API key on the server. **Free option: Gemini.** Get a free key at Google AI Studio (aistudio.google.com, "Get API key") and set `GEMINI_API_KEY`. The free tier has daily limits; when Google Search grounding runs out, Zoomly answers without it. `OPENAI_API_KEY`, `PERPLEXITY_API_KEY` and `ANTHROPIC_API_KEY` also work, but those are paid, so leave them unset if you don't want any charges. Optional model overrides: `GEMINI_MODEL`, `OPENAI_MODEL`, `PERPLEXITY_MODEL`, `CLAUDE_MODEL`. Checks are capped at `ZOOMLY_AI_HOURLY_LIMIT` (default 120) per visitor per hour.

- **Traffic & Market** (free, no keys):
  - *Your traffic*: from your Search Console data: clicks by day, trend, share of clicks from brand searches, top pages, countries, devices.
  - *You and your competitors*: for up to 6 websites, the popularity rank from the free Tranco list of the top 1 million sites (with its change over 4 weeks), pages in the sitemap, website platform, and analytics and ad trackers found on the home page. Monthly visits are optional numbers you type in from any free traffic checker, to get a share of traffic. Capped at `ZOOMLY_MARKET_HOURLY_LIMIT` (default 30) comparisons per visitor per hour.

- **Content** (free):
  - *Topics from your searches*: your Search Console queries grouped into topics (brand searches and words found in most searches left out), with impressions, clicks, position and the next step (write, improve or keep), plus the questions people ask.
  - *Check a draft*: paste plain text or HTML, give the search phrase and title; Zoomly scores it (title, intro, length, subheadings, phrase use, reading ease, long sentences, related searches covered). Runs in the browser.
  - *AI writing help*: a content brief or suggested improvements from the first AI model with a key, free Gemini first (`api/content-ai`, capped by `ZOOMLY_CONTENT_HOURLY_LIMIT`, default 40 an hour). With no key, copy the prompt into any free AI chat.

**Local**: checks that the website shows the same business name, phone and address as the Google listing (reads the home page and up to 4 contact or about pages), writes LocalBusiness structured data with opening hours, reads pasted reviews (average, star spread, what people praise or complain about, reply drafts for reviews without a reply) and imports the Business Profile Performance CSV. Free; Google's Business Profile API needs an approved project, so reviews come in by paste or export.

**Social**: reads the free post exports from Meta Business Suite (Facebook, Instagram), LinkedIn page analytics and X analytics, in the browser. Shows posts, reach, engagements and engagement rate per network, the best day and 3-hour slot to post (from the user's own posts), and top posts. Also a caption checker (length, text before the cut-off, hashtags, links, a call to action) and a posting plan with CSV download. Zoomly doesn't post for you.

**Advertising**: reads a Google Keyword Planner export (free with a Google Ads account) and ranks keywords by searches per unit of bid, marks ones you already rank top 3 for, and lists searches from Search Console where ads could cover you while your page ranks low. Reads Google Ads or Meta Ads Manager campaign reports for spend, cost per conversion, return on ad spend and money spent with no conversions. Shows which competitors have ad tracking (from the Traffic & Market scan) with links to Google's Ads Transparency Center and the Meta and LinkedIn ad libraries. Also a Google search ad checker and a UTM link builder.

**PR**: finds news and blog articles that name your brand and up to 3 competitors in the last 7, 30 or 90 days, from two free sources with no keys: the GDELT news index and Google News search feeds. Shows share of voice, the latest mentions (new ones marked since your last check), the outlets that cover you most, and outlets to pitch (they wrote about a competitor but not you). Words to leave out handle a different company with the same name. Also a media contacts list kept in the browser, with CSV download. Capped at `ZOOMLY_PR_HOURLY_LIMIT` (default 20) checks per visitor per hour. GDELT asks for about one request every 5 seconds, so a check with competitors takes up to half a minute.

### What can't be real without a paid source

Zoomly shows nothing it can't back with a real source. Three things Semrush has need paid data, so Zoomly doesn't show them: search volume and keyword difficulty for any keyword (use the free Keyword Planner export in Advertising), competitors' visit numbers and keywords (type in visits from a free checker in Traffic & Market), and the full backlink index.

## Run it

Needs Node 22.

```
npm install
npm run dev            # http://localhost:3000 while you work
npm run build          # production build
npm start              # serves the build on $PORT (3000 if unset)
npm test               # 60 tests: crawler against a local test site, plus every toolkit's logic
npm run typecheck      # TypeScript check
npm run build:preview  # static no-server preview in dist-preview/
```

## Live Search Console (optional)


1. In Google Cloud Console, create a project, enable the "Google Search Console API", and create an OAuth client (Web application).
2. Add the redirect URL `https://YOUR-DOMAIN/api/gsc-callback` (and `http://localhost:3000/api/gsc-callback` for local use).
3. Set environment variables: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET` (any random 32+ characters), and optionally `APP_URL`.

Tokens are kept only in an encrypted, HttpOnly cookie in the user's browser. Nothing is stored on the server.

## Deploy

### Railway (recommended)

Zoomly runs on Railway as one Next.js service with no extra config files:

1. On railway.com, create a project with **Deploy from GitHub repo** and pick the Zoomly repository. Railway finds `package.json`, installs with `npm ci`, builds with `npm run build` and starts with `npm start` on Node 22.
2. In the service's **Settings > Networking**, click **Generate Domain** to get a `*.up.railway.app` address.
3. Optional: in **Settings > Deploy**, set the health check path to `/api/health`.
4. Optional variables (**Variables** tab), only for the features you want:
   - `APP_URL`: the address from step 2, e.g. `https://zoomly-production.up.railway.app` (needed for Google sign-in).
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET` (16+ characters): live Search Console. Add your `APP_URL` followed by `/api/gsc-callback` as an authorised redirect address in the Google Cloud OAuth client.
   - `GEMINI_API_KEY`: free AI answers and writing help.
   - The `ZOOMLY_*_HOURLY_LIMIT` caps listed above.

Railway gives the app a `PORT` and `npm start` listens on it. Site audits stream their progress, so long crawls keep the connection busy.

Railway's Free plan ($0, no card) gives $5 of usage a month, 0.5 GB memory and one project. On it the app goes to sleep after a few minutes with no traffic (the next visit wakes it, a little slower), and custom domains aren't included. A paying customer base needs the Hobby plan ($5 a month with $5 of usage included). New accounts also get a one-time $5 trial for 30 days; outbound requests (needed for crawling and news) can be limited until Railway verifies the GitHub account.

### Vercel or any Node host

Works on Vercel as a standard Next.js project (the audit route asks for up to 300 seconds). Any Node host works with `npm run build` then `npm start`.

## Files

- `app/`: the page (`page.tsx`, `layout.tsx`, `globals.css` with the Tailwind theme) and the API routes in `app/api/<name>/route.api.ts`
- `components/App.tsx`: menu and screen switching; `components/ui.tsx`: shared UI parts; `components/views/*.tsx`: one screen per toolkit, with helpers in `components/<toolkit>/`
- `client/`: browser storage (`store.ts`) and the API helper (`context.tsx`)
- `core/*.ts`: logic that runs in the browser and on the server (page checks and scoring, AI answer analysis, market, content, local, social, ads, PR)
- `server/*.ts`: server-only code: crawler (respects robots.txt, blocks private network addresses), Google sign-in and Search Console, AI model calls, site scans, news search, request helpers
- `test/*.test.ts`: tests run with Node's own test runner; `test/fixture-site.ts` is a small local test website with known problems
- `scripts/build-preview.mjs`: builds the no-server preview (no sample data: features that need the server say so)
