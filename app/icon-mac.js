// Mac 图标：electron-builder 要至少 512×512，icon.png 是 256 的像素画 → 按最近邻放大 4 倍成 1024（不糊）
// 用法：node icon-mac.js icon.png build/icon.png
const fs = require('fs'), zlib = require('zlib'), path = require('path');
const [src, dst, k = 4] = process.argv.slice(2);
const b = fs.readFileSync(src); let o = 8, W, H, ct, idat = [];
while (o < b.length) { const n = b.readUInt32BE(o), t = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n);
  if (t === 'IHDR') { W = d.readUInt32BE(0); H = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8 || d[12]) throw new Error('只支持 8 位、非隔行 PNG'); }
  if (t === 'IDAT') idat.push(d); o += 12 + n; }
const bpp = { 6: 4, 2: 3 }[ct]; if (!bpp) throw new Error('只支持 RGB / RGBA PNG（color type ' + ct + '）');
const raw = zlib.inflateSync(Buffer.concat(idat)), st = W * bpp, px = Buffer.alloc(H * st);
for (let y = 0; y < H; y++) { const f = raw[y * (st + 1)], r = raw.subarray(y * (st + 1) + 1, (y + 1) * (st + 1));
  for (let x = 0; x < st; x++) { const a = x >= bpp ? px[y * st + x - bpp] : 0, u = y ? px[(y - 1) * st + x] : 0, c = x >= bpp && y ? px[(y - 1) * st + x - bpp] : 0;
    let p = r[x]; if (f === 1) p += a; else if (f === 2) p += u; else if (f === 3) p += (a + u) >> 1; else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); p += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
    px[y * st + x] = p & 255; } }
const K = +k, W2 = W * K, H2 = H * K, out = Buffer.alloc(H2 * (W2 * 4 + 1));
for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const s = Math.floor(y / K) * st + Math.floor(x / K) * bpp, d = y * (W2 * 4 + 1) + 1 + x * 4;
  out[d] = px[s]; out[d + 1] = px[s + 1]; out[d + 2] = px[s + 2]; out[d + 3] = bpp === 4 ? px[s + 3] : 255; }
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = d => { let c = ~0; for (const x of d) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (~c) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), td = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const ih = Buffer.alloc(13); ih.writeUInt32BE(W2, 0); ih.writeUInt32BE(H2, 4); ih[8] = 8; ih[9] = 6;
fs.mkdirSync(path.dirname(path.resolve(dst)), { recursive: true });
fs.writeFileSync(dst, Buffer.concat([b.subarray(0, 8), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(out, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
console.log('图标', W + '×' + H, '→', W2 + '×' + H2, dst);
