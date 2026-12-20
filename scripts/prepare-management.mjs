import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const [from, to] of [
  ['management/index.html', 'index.html'],
  ['management/admin.js', 'admin.js'],
  ['firebase-config.js', 'firebase-config.js']
]) {
  const source = path.join(root, from);
  if (!fs.existsSync(source)) throw new Error(`Required Management app file is missing: ${from}`);
  let content = fs.readFileSync(source);
  if (from.endsWith('admin.js')) {
    const js = content.toString('utf8').replace('"../firebase-config.js"', '"./firebase-config.js"');
    content = Buffer.from(js, 'utf8');
  }
  fs.writeFileSync(path.join(out, to), content);
}
const htmlPath = path.join(out, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');
html = html.replace('<title>CounterStock Management</title>', '<title>CounterStock Management</title>');
fs.writeFileSync(htmlPath, html);
execFileSync(process.execPath, ['node_modules/esbuild/bin/esbuild', 'native-auth-entry.js', '--bundle', '--format=iife', '--outfile=www/native-auth.js'], { stdio: 'inherit' });
console.log('Prepared standalone CounterStock Management app and native authentication bridge in www/.');
