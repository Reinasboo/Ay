import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const envFile = path.join(root, '.env');

if (existsSync(envFile)) {
  const fileVariables = {};
  const lines = readFileSync(envFile, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);

  for (const [index, line] of lines.entries()) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const match = trimmed.match(/^([A-Za-z_][A-Za-z\d_]*)\s*=\s*(.*)$/);
    if (!match) throw new Error(`Invalid .env entry on line ${index + 1}.`);

    let value = match[2].trim();
    if (value.startsWith('"')) {
      try {
        value = JSON.parse(value);
      } catch {
        throw new Error(`Invalid quoted value in .env on line ${index + 1}.`);
      }
    } else if (value.startsWith("'")) {
      if (!value.endsWith("'")) throw new Error(`Invalid quoted value in .env on line ${index + 1}.`);
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, '').trim();
    }

    fileVariables[match[1]] = value;
  }

  for (const [name, value] of Object.entries(fileVariables)) {
    if (process.env[name] === undefined) process.env[name] = value;
  }
}

const accessKey = process.env.WEB3FORMS_ACCESS_KEY?.trim() || 'YOUR_WEB3FORMS_ACCESS_KEY';
writeFileSync(
  path.join(root, 'dist', 'web3forms-config.js'),
  `window.WEB3FORMS_ACCESS_KEY = ${JSON.stringify(accessKey)};\n`
);

const configuredOrigin = process.env.APP_ORIGIN?.trim()
  || process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  || process.env.VERCEL_URL?.trim();
const publicUrl = new URL(
  configuredOrigin
    ? (/^[a-z][a-z\d+.-]*:\/\//i.test(configuredOrigin) ? configuredOrigin : `https://${configuredOrigin}`)
    : 'http://localhost:4173',
);
if (!['http:', 'https:'].includes(publicUrl.protocol)) {
  throw new Error('APP_ORIGIN must use HTTP or HTTPS.');
}
const publicOrigin = publicUrl.origin;
const escapeAttribute = value => value
  .replaceAll('&', '&amp;')
  .replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;');
const socialImage = new URL('/assets/evayoung-social-v2.jpg', publicOrigin).href;
const socialPages = [
  {
    file: 'index.html',
    path: '/',
    title: 'Evayoung Photography | Portraits, Weddings & Events',
    description: 'Evayoung Photography offers portraits, weddings, family sessions, and event photography.',
  },
  {
    file: 'services.html',
    path: '/services',
    title: 'Services | Evayoung Photography',
    description: 'Portrait, wedding, family, fashion, and event photography by Evayoung Photography.',
  },
  {
    file: 'portfolio.html',
    path: '/portfolio',
    title: 'Photo Categories | Evayoung Photography',
    description: 'Browse the photography categories offered by Evayoung Photography.',
  },
];

for (const page of socialPages) {
  const filename = path.join(root, 'dist', page.file);
  const html = readFileSync(filename, 'utf8');
  const marker = /<!-- SOCIAL_METADATA_START -->[\s\S]*?<!-- SOCIAL_METADATA_END -->/;
  if (!marker.test(html)) throw new Error(`Missing social metadata markers in dist/${page.file}.`);

  const title = escapeAttribute(page.title);
  const description = escapeAttribute(page.description);
  const canonicalUrl = new URL(page.path, publicOrigin).href;
  const socialMetadata = [
    '<!-- SOCIAL_METADATA_START -->',
    `  <link rel="canonical" href="${canonicalUrl}">`,
    '  <meta property="og:type" content="website">',
    '  <meta property="og:site_name" content="Evayoung Photography">',
    `  <meta property="og:title" content="${title}">`,
    `  <meta property="og:description" content="${description}">`,
    `  <meta property="og:url" content="${canonicalUrl}">`,
    `  <meta property="og:image" content="${socialImage}">`,
    `  <meta property="og:image:secure_url" content="${socialImage}">`,
    '  <meta property="og:image:type" content="image/jpeg">',
    '  <meta property="og:image:width" content="1200">',
    '  <meta property="og:image:height" content="630">',
    '  <meta property="og:image:alt" content="Evayoung Photography: photos that feel like you.">',
    '  <meta name="twitter:card" content="summary_large_image">',
    `  <meta name="twitter:title" content="${title}">`,
    `  <meta name="twitter:description" content="${description}">`,
    `  <meta name="twitter:image" content="${socialImage}">`,
    '  <meta name="twitter:image:alt" content="Evayoung Photography: photos that feel like you.">',
    '<!-- SOCIAL_METADATA_END -->',
  ].join('\n');
  writeFileSync(filename, html.replace(marker, socialMetadata));
}

await import('./check-deployment.mjs');
