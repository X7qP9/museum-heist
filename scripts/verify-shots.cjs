/* Screenshot sanity check: dimensions, brightness and colour variety.
 * Fails when an image is blank, tiny or has the wrong viewport class. */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const DIR = path.resolve(__dirname, '..', 'smoke-out');

const decode = (buffer) => {
  let width = 0;
  let height = 0;
  let depth = 0;
  let type = 0;
  let offset = 8;
  const chunks = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const kind = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (kind === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      type = data[9];
    } else if (kind === 'IDAT') chunks.push(data);
    else if (kind === 'IEND') break;
    offset += 12 + length;
  }
  if (depth !== 8 || (type !== 6 && type !== 2)) throw new Error(`unsupported PNG ${depth}/${type}`);
  const channels = type === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = zlib.inflateSync(Buffer.concat(chunks));
  const pixels = Buffer.alloc(height * stride);
  let previous = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride));
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? line[x - channels] : 0;
      const up = previous[x];
      const upLeft = x >= channels ? previous[x - channels] : 0;
      if (filter === 1) line[x] = (line[x] + left) & 255;
      else if (filter === 2) line[x] = (line[x] + up) & 255;
      else if (filter === 3) line[x] = (line[x] + ((left + up) >> 1)) & 255;
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const pa = Math.abs(estimate - left);
        const pb = Math.abs(estimate - up);
        const pc = Math.abs(estimate - upLeft);
        line[x] = (line[x] + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft)) & 255;
      } else if (filter !== 0) throw new Error(`bad filter ${filter}`);
    }
    line.copy(pixels, y * stride);
    previous = line;
  }
  return { width, height, channels, pixels };
};

const files = fs.readdirSync(DIR).filter((name) => name.endsWith('.png')).sort();
let failed = 0;

for (const name of files) {
  const image = decode(fs.readFileSync(path.join(DIR, name)));
  const colors = new Set();
  let brightness = 0;
  for (let index = 0; index < image.pixels.length; index += image.channels) {
    colors.add(`${image.pixels[index] >> 4}:${image.pixels[index + 1] >> 4}:${image.pixels[index + 2] >> 4}`);
    brightness += (image.pixels[index] + image.pixels[index + 1] + image.pixels[index + 2]) / 3;
  }
  const mean = brightness / (image.pixels.length / image.channels);
  const desktop = name.startsWith('09-');
  const dimsOk = desktop ? image.width >= 2000 : image.width >= 700 && image.height >= 1500;
  const ok = dimsOk && colors.size >= 60 && mean >= 10;
  if (!ok) failed += 1;
  console.log(
    `${ok ? 'PASS' : 'FAIL'} ${name} ${image.width}x${image.height} colors=${colors.size} brightness=${mean.toFixed(1)}`,
  );
}

console.log(`\n${files.length - failed}/${files.length} screenshots sane`);
process.exitCode = failed > 0 ? 1 : 0;
