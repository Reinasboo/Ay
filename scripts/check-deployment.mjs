import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(root, 'dist');
const config = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const envExample = readFileSync(path.join(root, '.env.example'), 'utf8');
for (const name of [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'OWNER_USER_ID',
  'WORKSPACE_SESSION_SECRET',
  'APP_ORIGIN',
  'WEB3FORMS_ACCESS_KEY',
]) {
  assert.match(envExample, new RegExp(`^${name}=`, 'm'), `.env.example is missing ${name}.`);
}
assert.equal(config.outputDirectory, 'dist', 'Vercel must serve dist.');
assert.equal(config.framework, null, 'This project uses the Other framework preset.');
for (const filename of ['README.md', 'docs/README.md', 'docs/deployment.md', 'docs/private-workspace.md']) {
  const source = path.join(root, filename);
  assert(existsSync(source), `Missing project documentation: ${filename}.`);
  const content = readFileSync(source, 'utf8');
  for (const match of content.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    const reference = match[1];
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(reference)) continue;
    const localPath = decodeURIComponent(reference.split(/[?#]/)[0]);
    if (!localPath) continue;
    assert(existsSync(path.resolve(path.dirname(source), localPath)),
      `Missing documentation link ${reference} in ${filename}.`);
  }
}
assert(existsSync(path.join(dist, 'index.html')), 'Missing homepage.');
assert(existsSync(path.join(dist, '404.html')), 'Missing error page.');
for (const page of ['workspace.html', 'client.html']) {
  assert(existsSync(path.join(dist, page)), `Missing private workspace page: ${page}.`);
}
assert(config.rewrites?.some(rule => rule.source === '/collection/:token'), 'Missing private collection route.');
assert(existsSync(path.join(root, 'api')), 'Missing server-side workspace API.');
assert(existsSync(path.join(root, 'supabase', 'migrations', '20261120000000_private_client_workspace.sql')), 'Missing workspace database migration.');
const homeHtml = readFileSync(path.join(dist, 'index.html'), 'utf8');
assert.doesNotMatch(homeHtml, /class="motion-credits"|Motion credits/i, 'The public homepage must not display motion credits.');
const socialImagePath = path.join(dist, 'assets', 'evayoung-social-v2.jpg');
assert(existsSync(socialImagePath), 'Missing branded social preview image.');
for (const [filename, route] of [['index.html', '/'], ['services.html', '/services'], ['portfolio.html', '/portfolio']]) {
  const html = readFileSync(path.join(dist, filename), 'utf8');
  const image = html.match(/<meta property="og:image" content="([^"]+)">/)?.[1];
  const twitterImage = html.match(/<meta name="twitter:image" content="([^"]+)">/)?.[1];
  const canonical = html.match(/<link rel="canonical" href="([^"]+)">/)?.[1];
  const openGraphUrl = html.match(/<meta property="og:url" content="([^"]+)">/)?.[1];
  assert(image, `Missing Open Graph image metadata in ${filename}.`);
  assert(canonical, `Missing canonical URL in ${filename}.`);
  assert.equal(openGraphUrl, canonical, `Open Graph URL must match the canonical URL in ${filename}.`);
  assert.equal(twitterImage, image, `Twitter image metadata must match Open Graph in ${filename}.`);
  assert.equal(new URL(image).pathname, '/assets/evayoung-social-v2.jpg', `Unexpected social image in ${filename}.`);
  assert.equal(new URL(image).origin, new URL(canonical).origin, `Social image and page origins must match in ${filename}.`);
  assert.equal(new URL(canonical).pathname, route, `Unexpected canonical route in ${filename}.`);
  assert.match(html, /<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml">/, `Missing Evayoung favicon in ${filename}.`);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/, `Missing large-image Twitter card metadata in ${filename}.`);
  assert.match(html, /<meta property="og:description" content="[^"]+">/, `Missing Open Graph description in ${filename}.`);
}
assert.match(homeHtml, /class="booking-form" action="https:\/\/api\.web3forms\.com\/submit"/, 'Homepage booking form must submit to Web3Forms.');
assert(homeHtml.includes('web3forms-config.js'), 'Homepage must load the Web3Forms access-key configuration.');
assert.match(homeHtml, /name="name"/, 'Booking form must collect a name.');
assert.match(homeHtml, /name="email"/, 'Booking form must collect a reply email.');
assert.match(homeHtml, /name="service_type"/, 'Booking form must collect a service type.');
assert.match(homeHtml, /name="message"/, 'Booking form must collect an enquiry message.');
for (const page of ['services.html', 'portfolio.html']) {
  assert(existsSync(path.join(dist, page)), `Missing ${page}.`);
  const html = readFileSync(path.join(dist, page), 'utf8');
  assert(html.includes('form-submit.js'), `${page} must load the form submission handler.`);
  assert(html.includes('web3forms-config.js'), `${page} must load the Web3Forms access-key configuration.`);
  if (page === 'portfolio.html') {
    assert.match(html, /id="category-count">03 CATEGORIES \/ 37 PHOTOS<\/span>/, 'Portfolio category summary must match the curated photo count.');
  }
}
const pagesScript = readFileSync(path.join(dist, 'pages.js'), 'utf8');
assert.doesNotMatch(`${homeHtml}\n${pagesScript}`, /class="form-privacy"|web3forms\.com\/privacy/i, 'The public enquiry forms must not show a Web3Forms privacy disclaimer.');
assert.match(pagesScript, /class="booking-form" action="https:\/\/api\.web3forms\.com\/submit"/, 'Services and categories contact form must submit to Web3Forms.');
const web3FormsConfig = readFileSync(path.join(dist, 'web3forms-config.js'), 'utf8').trim();
const expectedAccessKey = process.env.WEB3FORMS_ACCESS_KEY?.trim() || 'YOUR_WEB3FORMS_ACCESS_KEY';
assert.equal(web3FormsConfig, `window.WEB3FORMS_ACCESS_KEY = ${JSON.stringify(expectedAccessKey)};`, 'Web3Forms access-key configuration does not match the build environment.');
assert.doesNotMatch(`${homeHtml}\n${pagesScript}`, /formsubmit\.co|FormSubmit|_subject|_template|_honey/, 'Old FormSubmit fields and endpoints must be removed.');

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const filename = path.join(directory, entry.name);
    return entry.isDirectory() ? files(filename) : [filename];
  });
}

const allFiles = files(dist);
const apiFiles = files(path.join(root, 'api'));
const apiFunctionCount = apiFiles.filter(file => file.endsWith('.js')).length;
assert(apiFunctionCount <= 12, `Vercel Hobby allows at most 12 Serverless Functions; found ${apiFunctionCount}.`);
for (const [source, destination] of [
  ['/api/owner/publish', '/api/owner/collection?action=publish'],
  ['/api/owner/selection-reopen', '/api/owner/collection?action=reopen-selections'],
]) {
  assert(config.rewrites?.some(rewrite => rewrite.source === source && rewrite.destination === destination),
    `Missing API rewrite from ${source} to ${destination}.`);
}
let checkedReferences = 0;
function checkReference(reference, source) {
  if (!reference || /^(?:[a-z][a-z\d+.-]*:|#|\/\/)/i.test(reference)) return;
  const clean = decodeURIComponent(reference.split(/[?#]/)[0]);
  if (!clean) return;
  const absolute = clean.startsWith('/')
    ? path.join(dist, clean.slice(1))
    : path.resolve(path.dirname(source), clean);
  const relative = path.relative(dist, absolute);
  assert(!relative.startsWith('..') && !path.isAbsolute(relative), `Asset escapes dist: ${reference}`);
  assert(existsSync(absolute), `Missing local asset ${reference} in ${path.relative(root, source)}`);
  checkedReferences++;
}

for (const filename of allFiles) {
  if (filename.endsWith('.html')) {
    const html = readFileSync(filename, 'utf8');
    assert(/<meta\s+charset=["']?utf-8/i.test(html), `Missing UTF-8 declaration: ${filename}`);
    for (const match of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/g)) checkReference(match[1], filename);
    const ids = [...html.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)].map(match => match[1]);
    assert.equal(ids.length, new Set(ids).size, `Duplicate HTML IDs in ${filename}`);
  }
  if (filename.endsWith('.css')) {
    for (const match of readFileSync(filename, 'utf8').matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/g)) checkReference(match[1] ?? match[2] ?? match[3], filename);
  }
  if (filename.endsWith('.js')) {
    const result = spawnSync(process.execPath, ['--check', filename], { encoding: 'utf8' });
    assert.equal(result.status, 0, `Invalid JavaScript: ${path.relative(root, filename)}\n${result.stderr}`);
  }
}

for (const filename of apiFiles) {
  if (!filename.endsWith('.js')) continue;
  const result = spawnSync(process.execPath, ['--check', filename], { encoding: 'utf8' });
  assert.equal(result.status, 0, `Invalid API JavaScript: ${path.relative(root, filename)}\n${result.stderr}`);
}

const photoCatalog = JSON.parse(readFileSync(path.join(root, 'scripts/photo-catalog.json'), 'utf8'));
const sources = photoCatalog.assignments.map(photo => photo.source);
assert.equal(new Set(sources).size, sources.length, 'A source photograph is assigned more than once.');
for (const [role, count] of Object.entries({ intro: 14, hero: 5, gallery: 37, story: 3, 'story-thumb': 3, about: 3, category: 7 })) {
  assert.equal(photoCatalog.assignments.filter(photo => photo.role === role).length, count, `Expected ${count} curated ${role} photos.`);
}
for (const photo of photoCatalog.assignments) {
  assert(existsSync(path.join(dist, photo.asset)), `Missing curated photograph ${photo.asset}.`);
}

// The gallery and cinematic intro reference these files dynamically.
const galleryAssets = new Set(photoCatalog.assignments
  .filter(photo => photo.role === 'gallery')
  .map(photo => photo.asset));
const seriesWindow = {};
runInNewContext(readFileSync(path.join(dist, 'series.js'), 'utf8'), { window: seriesWindow });
const seriesPhotos = Array.from(seriesWindow.photoSeries).flatMap(album => {
  assert(album.title && album.ids.length, 'Every series needs a title and cover.');
  assert(['weddings', 'portraits', 'family'].includes(album.category), 'Unknown series filter.');
  return album.ids;
});
assert.deepEqual(seriesPhotos.sort((a, b) => a - b), Array.from(galleryAssets, (_, i) => i + 1),
  'Each gallery photograph must appear in exactly one series.');
for (let photo = 1; photo <= galleryAssets.size; photo++) {
  assert(galleryAssets.has(`assets/photo-${photo}.jpg`), `Missing gallery catalog entry for photograph ${photo}.`);
}
for (let photo = 1; photo <= 14; photo++) assert(existsSync(path.join(dist, `assets/intro-photo-${photo}.jpg`)), `Missing intro photograph ${photo}.`);
for (const name of ['camera-shutter', 'soft-scroll']) {
  const animation = JSON.parse(readFileSync(path.join(dist, `assets/lottie/${name}.json`), 'utf8'));
  assert(animation.layers?.length && animation.op > animation.ip, `Invalid Lottie asset: ${name}`);
}
const bytes = allFiles.reduce((total, filename) => total + statSync(filename).size, 0);
console.log(`Deployment check passed: ${allFiles.length} static files, ${apiFunctionCount} API files, ${checkedReferences} local references, ${(bytes / 1024 / 1024).toFixed(2)} MB.`);
console.log('Vercel project root must include api/ and vercel.json; configure the Supabase environment variables before using the workspace.');
