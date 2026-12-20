import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const source = path.resolve('assets/counterstock-icon.svg');
const png = path.resolve('build/counterstock-icon.png');
fs.mkdirSync(path.dirname(png), { recursive: true });
await sharp(source).resize(512, 512).png().toFile(png);

const androidRoot = path.resolve('android/app/src/main/res');
const densities = {
  mdpi: { icon: 48, foreground: 108 },
  hdpi: { icon: 72, foreground: 162 },
  xhdpi: { icon: 96, foreground: 216 },
  xxhdpi: { icon: 144, foreground: 324 },
  xxxhdpi: { icon: 192, foreground: 432 }
};

for (const [density, sizes] of Object.entries(densities)) {
  const dir = path.join(androidRoot, 'mipmap-' + density);
  fs.mkdirSync(dir, { recursive: true });
  await sharp(source).resize(sizes.icon, sizes.icon).png().toFile(path.join(dir, 'ic_launcher.png'));
  await sharp(source).resize(sizes.icon, sizes.icon).png().toFile(path.join(dir, 'ic_launcher_round.png'));
  // Android adaptive icons use a 108dp foreground canvas with a safe inset.
  await sharp(source)
    .resize(Math.round(sizes.foreground * 0.72), Math.round(sizes.foreground * 0.72), { fit: 'contain' })
    .extend({
      top: Math.round(sizes.foreground * 0.14),
      bottom: sizes.foreground - Math.round(sizes.foreground * 0.14) - Math.round(sizes.foreground * 0.72),
      left: Math.round(sizes.foreground * 0.14),
      right: sizes.foreground - Math.round(sizes.foreground * 0.14) - Math.round(sizes.foreground * 0.72),
      background: { r: 7, g: 27, b: 99, alpha: 0 }
    })
    .png()
    .toFile(path.join(dir, 'ic_launcher_foreground.png'));
}

const adaptiveDir = path.join(androidRoot, 'mipmap-anydpi-v26');
fs.mkdirSync(adaptiveDir, { recursive: true });
const adaptiveXml = (round = false) => `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;
fs.writeFileSync(path.join(adaptiveDir, 'ic_launcher.xml'), adaptiveXml());
fs.writeFileSync(path.join(adaptiveDir, 'ic_launcher_round.xml'), adaptiveXml(true));

const valuesDir = path.join(androidRoot, 'values');
fs.mkdirSync(valuesDir, { recursive: true });
fs.writeFileSync(path.join(valuesDir, 'ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#071B63</color>
</resources>
`);

const icoBuffers = await Promise.all([16, 24, 32, 48, 64, 128, 256].map(size => sharp(source).resize(size, size).png().toBuffer()));
fs.writeFileSync(path.resolve('build/icon.ico'), await pngToIco(icoBuffers));
fs.copyFileSync(png, path.resolve('icon-512.png'));
await sharp(source).resize(192, 192).png().toFile(path.resolve('icon-192.png'));
console.log('CounterStock standard, adaptive Android, Windows and web icons generated.');
