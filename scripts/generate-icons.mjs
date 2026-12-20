import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const source = path.resolve('assets/counterstock-icon.svg');
const png = path.resolve('build/counterstock-icon.png');
fs.mkdirSync(path.dirname(png), { recursive: true });
await sharp(source).resize(512, 512).png().toFile(png);

const sizes = { mdpi:48, hdpi:72, xhdpi:96, xxhdpi:144, xxxhdpi:192 };
const androidRoot = path.resolve('android/app/src/main/res');
for (const [density, size] of Object.entries(sizes)) {
  const dir = path.join(androidRoot, 'mipmap-' + density);
  fs.mkdirSync(dir, { recursive: true });
  await sharp(source).resize(size, size).png().toFile(path.join(dir, 'ic_launcher.png'));
  await sharp(source).resize(size, size).png().toFile(path.join(dir, 'ic_launcher_round.png'));
}
fs.mkdirSync(path.resolve('build'), { recursive: true });
const icoBuffers = await Promise.all([16, 24, 32, 48, 64, 128, 256].map(size => sharp(source).resize(size, size).png().toBuffer()));
fs.writeFileSync(path.resolve('build/icon.ico'), await pngToIco(icoBuffers));
fs.copyFileSync(png, path.resolve('icon-512.png'));
await sharp(source).resize(192, 192).png().toFile(path.resolve('icon-192.png'));
console.log('CounterStock Android, Windows and web icons generated.');
