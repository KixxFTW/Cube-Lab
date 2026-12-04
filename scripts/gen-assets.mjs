import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

function shade(col, f) {
  return col.map((v) => Math.min(255, Math.round(v * f)));
}

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function makeIcon(size) {
  const px = Buffer.alloc(size * size * 4);
  const bg = [11, 15, 20];
  const top = [[0.5, 0.14], [0.835, 0.355], [0.5, 0.57], [0.165, 0.355]];
  const right = [[0.835, 0.355], [0.5, 0.57], [0.5, 0.785], [0.835, 0.57]];
  const left = [[0.165, 0.355], [0.5, 0.57], [0.5, 0.785], [0.165, 0.57]];
  const faces = [
    { poly: top, col: [245, 245, 245], f: 1.0 },
    { poly: right, col: [227, 53, 79], f: 0.85 },
    { poly: left, col: [18, 163, 90], f: 1.0 },
  ];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      let col = bg;
      for (const face of faces) {
        if (pointInPoly(u, v, face.poly)) {
          col = shade(face.col, face.f);
          break;
        }
      }
      px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = 255;
    }
  }
  return px;
}

function makeSplash(w, h) {
  const px = Buffer.alloc(w * h * 4);
  const bg = [11, 15, 20];
  for (let i = 0; i < w * h; i++) {
    px[i * 4] = bg[0]; px[i * 4 + 1] = bg[1]; px[i * 4 + 2] = bg[2]; px[i * 4 + 3] = 255;
  }
  const iconSize = Math.min(w, h) * 0.4;
  const ox = (w - iconSize) / 2;
  const oy = (h - iconSize) / 2;
  const icon = makeIcon(Math.floor(iconSize));
  const is = Math.floor(iconSize);
  for (let y = 0; y < is; y++) {
    for (let x = 0; x < is; x++) {
      const si = (y * is + x) * 4;
      const di = ((Math.floor(oy) + y) * w + Math.floor(ox) + x) * 4;
      if (di + 3 < px.length) {
        px[di] = icon[si]; px[di + 1] = icon[si + 1]; px[di + 2] = icon[si + 2]; px[di + 3] = 255;
      }
    }
  }
  return px;
}

mkdirSync("assets", { recursive: true });
writeFileSync("assets/icon-only.png", encodePNG(1024, 1024, makeIcon(1024)));
writeFileSync("assets/splash.png", encodePNG(2732, 2732, makeSplash(2732, 2732)));
writeFileSync("assets/icon-foreground.png", encodePNG(1024, 1024, makeIcon(1024)));
writeFileSync("assets/icon-background.png", encodePNG(1024, 1024, (() => {
  const px = Buffer.alloc(1024 * 1024 * 4);
  for (let i = 0; i < 1024 * 1024; i++) { px[i * 4] = 11; px[i * 4 + 1] = 15; px[i * 4 + 2] = 20; px[i * 4 + 3] = 255; }
  return px;
})()));
console.log("assets written");
