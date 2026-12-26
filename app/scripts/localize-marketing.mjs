// Run from app/ with node scripts/localize-marketing.mjs. All first screens
// are static. The bilingual interactive tour is authored in the two HTML files
// below the marker and preserved verbatim. The Hebrew copy also serves /marketing/.
import { readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../public/marketing/', import.meta.url);
const copy = JSON.parse(readFileSync(new URL('marketing-translations.json', import.meta.url), 'utf8'));
const names = { en: 'English', he: 'עברית', de: 'Deutsch', fr: 'Français', nl: 'Nederlands' };
const origin = 'https://arborparentingapp.com';
const page = lang => `arbor-marketing-landing-page-${lang}.html`;
const url = lang => `${origin}/marketing/${page(lang)}`;
const art = ['area-school', 'area-words', 'together'];
const worlds = ['family-assistant', 'parenting', 'studio'];
const marker = '<!-- Authored product tour -->';
const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function escapeValues(value) {
  if (Array.isArray(value)) return value.map(escapeValues);
  if (typeof value === 'string') return escape(value);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, escapeValues(v)]));
}
const entries = Object.entries(names);

function render(lang) {
  const t = escapeValues(copy[lang]);
  const he = lang === 'he';
  const tour = lang === 'en' || he;
  const title = `Arbor — ${t.kicker}`;
  const cta = (slot, small = false) => `<a class="btn${small ? ' small' : ''}" data-entry-slot="${slot}" href="/?entry=landing&amp;start=trial&amp;lang=${he ? 'he' : 'en'}&amp;utm_source=landing&amp;utm_medium=organic&amp;utm_campaign=evergreen&amp;utm_content=${lang}_${slot}">${t.cta}</a>`;
  const schema = {
    '@context': 'https://schema.org', '@type': 'WebPage', name: title,
    url: url(lang), inLanguage: lang, description: t.description,
    about: { '@type': 'SoftwareApplication', name: 'Arbor', operatingSystem: 'Web', inLanguage: ['en', 'he'] }
  };
  const shortPage = tour ? null : `<section id="plans" class="sec offer" aria-labelledby="offer-title"><div class="wrap">
  <h2 id="offer-title">${t.offer}</h2>
  <p class="lead">Arbor Plus · ${t.price}</p>
  <p>${t.renewal}</p>
  ${cta('offer')}
  <p class="fine">${t.terms}</p>
  <p class="fine">${t.support}</p>
</div></section>
</main>
<footer><div class="wrap"><span>© 2026 Arbor</span><nav>${['privacy', 'terms', 'support'].map((p, i) => `<a href="/${p}">${t.legal?.[i]}</a>`).join('')}</nav></div></footer>
</body>
</html>`;
  let end = shortPage;
  if (tour) {
    const parts = readFileSync(new URL(page(lang), dir), 'utf8').split(marker);
    if (parts.length !== 2) throw new Error(`Expected one tour marker in ${lang}`);
    end = `<section class="hero" id="parent-tour" aria-labelledby="tour-title"><div class="wrap">
  <div class="hero-copy">
    <h2 id="tour-title">${t.tour}</h2>
    <p class="lead">${t.intro}</p>
    <div class="cta-row"><a href="#guide" class="link">${t.nav[0]}</a></div>
  </div>
  ${marker}${parts[1].trimEnd()}`;
  }
  return `<!doctype html>
<html lang="${lang}" dir="${he ? 'rtl' : 'ltr'}">
<head>
<!-- Shared content from scripts/localize-marketing.mjs and marketing-translations.json -->
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${t.description}">
<meta name="theme-color" content="#fbfaf7">
<link rel="canonical" href="${url(lang)}">
${entries.map(([code]) => `<link rel="alternate" hreflang="${code}" href="${url(code)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${origin}/marketing/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Arbor">
<meta property="og:locale" content="${t.locale}">
<meta property="og:url" content="${url(lang)}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${t.description}">
<meta property="og:image" content="${origin}/og/arbor-invite-1200x630.png">
<meta property="og:image:alt" content="Arbor">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/brand/arbor-mark-128.webp">
<link rel="preload" href="/fonts/text/${he ? 'ibm-plex-sans-hebrew-normal-400-hebrew' : 'instrument-sans-normal-latin'}.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/text/${he ? 'frank-ruhl-libre-normal-hebrew' : 'fraunces-normal-latin'}.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/marketing/arbor-living-v3.css">
<script type="application/ld+json">${JSON.stringify(schema)}</script>
${tour ? `<script type="importmap">{"imports":{"three":"/marketing/vendor/three-0.170.module.min.js"}}</script>
<script>document.documentElement.classList.add('js');if(/[?&]film=1/.test(location.search))document.documentElement.classList.add('filmonly','recording')</script>` : ''}
<script type="module" src="/marketing/arbor-conversion-v12.js"></script>
</head>
<body>
<a class="skip" href="#main">${t.skip}</a>
${tour ? '<canvas id="forms" aria-hidden="true"></canvas>' : ''}
<header class="top" id="top-bar"><div class="wrap">
  <a class="brand" href="#top"><img src="/brand/arbor-mark-128.webp" alt="" width="34" height="34">Arbor</a>
  <nav aria-label="Arbor">
    <a href="#worlds">${t.nav[0]}</a>
    <a href="#${tour ? 'parent-tour' : 'example'}">${t.nav[1]}</a>
    <a href="#plans">${t.nav[2]}</a>
  </nav>
  <details class="lang-menu">
    <summary aria-label="${t.language} · ${names[lang]}">${names[lang]}</summary>
    <div class="lang-list">
      ${entries.map(([code, name]) => `<a href="/marketing/${page(code)}" lang="${code}" hreflang="${code}" dir="${code === 'he' ? 'rtl' : 'ltr'}"${code === lang ? ' aria-current="page"' : ''}>${name}</a>`).join('\n      ')}
    </div>
  </details>
  ${cta('header', true)}
</div></header>
<main id="main">
<section class="family" id="top" aria-labelledby="hero-title"><div class="wrap">
  <div class="promise">
    <p class="kicker">${t.kicker}</p>
    <h1 id="hero-title">${t.headline[0]}<br>${t.headline[1]}<br><em>${t.headline[2]}</em></h1>
    <p class="lead">${t.lead}</p>
    <div class="cta-row">${cta('hero')}<button type="button" hidden class="demo-open" aria-controls="trip-demo" aria-haspopup="dialog">${t.demo.button}</button></div>
    <p class="fine">${t.terms}</p>
  </div>
  <div class="school-trip" id="example">
    <img src="/visuals/parent/v2/together-960.webp" alt="" width="960" height="640" fetchpriority="high">
    <h2>${t.example}</h2>
    ${t.worlds.map(([label, action, example], i) => `<details name="school-trip"${i ? '' : ' open'} data-experience="${worlds[i]}">
      <summary><span aria-hidden="true">0${i+1}</span><strong>${label}</strong><span>${action}</span></summary>
      <p>${example}</p>
    </details>`).join('\n    ')}
  </div>
</div></section>
<dialog class="trip-demo" aria-labelledby="trip-title" id="trip-demo">
  <div class="demo-head">
    <h2 id="trip-title">${t.example}</h2>
    <form method="dialog"><button autofocus>${t.demo.close}</button></form>
  </div>
  <div aria-live="polite" aria-atomic="true">
    ${t.demo.steps.map(([heading, text, action], i) => `<section${i ? ' hidden' : ''}>
      <img src="/visuals/parent/v2/${['area-school','empty-weekly','area-feelings','area-words','empty-learn','together'][i]}-480.webp" alt="" width="480" height="320" loading="lazy">
      <p class="kicker">${t.worlds[Math.floor(i / 2)][0]} · <bdi>${i+1} / 6</bdi></p>
      <h3>${heading}</h3>
      <p class="line">${text}</p>
      <p>${action}</p>
    </section>`).join('\n    ')}
  </div>
  <div class="demo-track" aria-hidden="true"><div></div></div>
  <div class="demo-controls">
    <button type="button" data-back>${t.demo.back}</button>
    <button type="button" data-play="${t.demo.play}" data-pause="${t.demo.pause}" data-replay="${t.demo.replay}">${t.demo.play}</button>
    <button type="button" data-next>${t.demo.next}</button>
  </div>
  ${cta('demo')}
</dialog>
<section class="sec white" id="worlds" aria-labelledby="worlds-title"><div class="wrap">
  <h2 id="worlds-title">${t.features}</h2>
  <p class="lead">${t.control}</p>
  <div class="capabilities">
    ${t.worlds.map(([label,,, description], i) => `<article>
      <img src="/visuals/parent/v2/${art[i]}-480.webp" alt="" width="480" height="320" loading="lazy">
      <h3>${tour ? `<a href="#${['week','approaches','kids'][i]}">${label}</a>` : label}</h3>
      <p>${description}</p>
    </article>`).join('\n    ')}
  </div>
</div></section>
${end}
`;
}

const pages = entries.map(([code]) => [page(code), render(code)]);
const hebrew = pages.find(([name]) => name === page('he'))[1];
pages.push(['index.html', hebrew]);
// Existing Israeli links must serve the same claims and trial entry. Preserve
// this route's original locally hosted Hebrew display and body typefaces.
const ilFonts = `<style>
@font-face{font-family:'Frank Ruhl Libre';font-weight:300 900;font-display:swap;src:url(/fonts/text/frank-ruhl-libre-normal-hebrew.woff2) format('woff2')}
@font-face{font-family:'Heebo';font-weight:400 900;font-display:swap;src:url(/fonts/text/heebo-normal-hebrew.woff2) format('woff2')}
:root{--display:ArborDisplay,'Frank Ruhl Libre',serif}
[lang=he] body{font-family:'Heebo',ArborSans,sans-serif}
</style>`;
pages.push(['arbor-il.html', hebrew
  .replace('ibm-plex-sans-hebrew-normal-400-hebrew', 'heebo-normal-hebrew')
  .replace('</head>', ilFonts + '\n</head>')]);
for (const [name, html] of pages) {
  const file = new URL(name, dir);
  if (process.argv.includes('--check')) {
    if (readFileSync(file, 'utf8') !== html) throw new Error(`Regenerate ${name} with node scripts/localize-marketing.mjs`);
  } else writeFileSync(file, html);
}
