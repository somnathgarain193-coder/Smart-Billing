import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// Copy every local runtime file referenced by index.html so Android/Desktop
// builds contain the same app features as the browser version.
for (const name of [
  'index.html',
  'firebase-config.js',
  'advanced-pos.js',
  'support.js',
  'admin-dashboard.js',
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