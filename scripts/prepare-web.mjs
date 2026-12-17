
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'www');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const name of [
  'index.html',
  'firebase-config.js',
  'manifest.json',
  'service-worker.js',
  'version.json',
  'icon-192.png',
  'icon-512.png'
]) {
  const from = path.join(root, name);

  if (fs.existsSync(from)) {
    fs.copyFileSync(from, path.join(out, name));
  }
}

console.log('Prepared web assets in www/');
