// usage: node towebp.mjs home=section-1-1 search=section-2-1 ...
// Converts out/<name>.png to webp/<section-n-m>.webp at quality 80.
import sharp from 'sharp';
for (const pair of process.argv.slice(2)) {
    const [src, dst] = pair.split('=');
    const info = await sharp(`out/${src}.png`).webp({ quality: 80 }).toFile(`webp/${dst}.webp`);
    console.log(dst, `${Math.round(info.size / 1024)}KB`);
}
