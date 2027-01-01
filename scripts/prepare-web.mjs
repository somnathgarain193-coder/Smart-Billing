import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// Keep browser, Android and Windows builds in sync with the app's runtime files.
for (const name of [
  'index.html',
  'native-auth.js',
  'barcode-print.js',
  'JsBarcode-LICENSE.txt',
  'firebase-config.js',
  'advanced-pos.js',
  'support.js',
  'subscription.js',
  'admin-dashboard.js',
  'account-center.js',
  'language.js',
  'manifest.json',
  'service-worker.js',
  'version.json',
  'icon-192.png',
  'icon-512.png'
]) {
  const from = path.join(root, name);
  if (fs.existsSync(from)) fs.copyFileSync(from, path.join(out, name));
}
console.log('Prepared web assets in www/');