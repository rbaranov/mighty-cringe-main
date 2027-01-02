import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { muscleGroups } from '@mighty-cringe/contracts';

const dist = new URL('../dist/', import.meta.url);
const [index, serviceWorker, manifestText] = await Promise.all([
  readFile(new URL('index.html', dist), 'utf8'),
  readFile(new URL('sw.js', dist), 'utf8'),
  readFile(new URL('manifest.webmanifest', dist), 'utf8'),
]);
const manifest = JSON.parse(manifestText);

assert.equal(manifest.display, 'standalone');
assert.equal(manifest.orientation, 'portrait-primary');
assert.match(serviceWorker, /ecorche.meshopt.glb/);
for (const asset of ['icon-512.png', ...muscleGroups.map((group) => `muscles/${group}.webp`)]) {
  assert.ok(serviceWorker.includes(asset), `${asset} must be available in the offline journal`);
}
assert.equal(manifest.start_url, '/');
assert.equal(manifest.scope, '/');
assert.equal(manifest.name, 'MightyCringe');
assert.equal(manifest.short_name, 'MightyCringe');
assert.equal(manifest.theme_color, '#f4e8cf');
assert.equal(manifest.background_color, '#f4e8cf');
assert.match(index, /rel="manifest" href="\/manifest\.webmanifest"/);
assert.match(index, /rel="icon" href="\/icon-192\.png"/);
assert.match(index, /rel="apple-touch-icon" href="\/apple-touch-icon\.png"/);
assert.deepEqual(
  manifest.icons,
  [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  'installable app icon metadata must include regular and maskable PNGs',
);
assert.equal(index.match(/registerSW\.js/g)?.length, 1, 'service worker must register once');
assert.match(serviceWorker, /precacheAndRoute/);
assert.match(serviceWorker, /createHandlerBoundToURL\("\/?index\.html"\)/);
assert.match(serviceWorker, /NavigationRoute/);
assert.match(serviceWorker, /push-handler\.js/);
assert.match(await readFile(new URL('push-handler.js', dist), 'utf8'), /notificationclick/);

const shellAssets = [...index.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(
  (match) => match[1],
);
assert.ok(shellAssets.length >= 2, 'built HTML must reference its JS and CSS shell');
for (const asset of shellAssets) {
  assert.ok(
    serviceWorker.includes(asset.slice(1)),
    `${asset} must be precached for offline launch`,
  );
}

console.log(`PWA offline shell verified: ${shellAssets.length} hashed assets are precached.`);
