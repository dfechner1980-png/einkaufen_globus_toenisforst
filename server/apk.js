'use strict';
/* Liest Paketname, Version und „ist eine Uhr-App“ aus einer APK, ohne Zusatzpakete. */
const fs = require('node:fs'), zlib = require('node:zlib');

function manifest(buf) {
  // Zentralverzeichnis über den Endsatz am Dateiende finden.
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('keine ZIP-Datei');
  let p = buf.readUInt32LE(e + 16);
  for (let n = buf.readUInt16LE(e + 10); n > 0; n--) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('ZIP beschädigt');
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    if (buf.toString('utf8', p + 46, p + 46 + nl) === 'AndroidManifest.xml') {
      const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), raw = buf.subarray(start, start + size);
      if (method === 0) return raw;
      if (method === 8) return zlib.inflateRawSync(raw, { maxOutputLength: 4e6 });
      throw new Error('unbekannte Kompression');
    }
    p += 46 + nl + xl + cl;
  }
  throw new Error('kein AndroidManifest.xml');
}

/** Binäres XML von Android: nur das, was hier gebraucht wird. */
function parse(x) {
  let strings = [], ids = [], p = x.readUInt16LE(2);
  const out = { package: '', versionCode: 0, versionName: '', watch: false, minSdk: 0 };
  const ATTR = { 0x0101021b: 'versionCode', 0x0101021c: 'versionName', 0x01010003: 'name', 0x0101020c: 'minSdkVersion' };
  while (p + 8 <= x.length) {
    const type = x.readUInt16LE(p), hs = x.readUInt16LE(p + 2), size = x.readUInt32LE(p + 4);
    if (size < 8) break;
    if (type === 0x0001) {
      const n = x.readUInt32LE(p + 8), utf8 = x.readUInt32LE(p + 16) & 0x100, so = p + x.readUInt32LE(p + 20);
      strings = [];
      for (let i = 0; i < n; i++) {
        let q = so + x.readUInt32LE(p + hs + i * 4);
        if (utf8) {
          q += x[q] & 0x80 ? 2 : 1; let len = x[q]; if (len & 0x80) { len = ((len & 0x7f) << 8) | x[q + 1]; q += 2; } else q += 1;
          strings.push(x.toString('utf8', q, q + len));
        } else {
          let len = x.readUInt16LE(q); if (len & 0x8000) { len = ((len & 0x7fff) << 16) | x.readUInt16LE(q + 2); q += 4; } else q += 2;
          strings.push(x.toString('utf16le', q, q + len * 2));
        }
      }
    } else if (type === 0x0180) {
      ids = []; for (let q = p + hs; q < p + size; q += 4) ids.push(x.readUInt32LE(q));
    } else if (type === 0x0102) {
      const tag = strings[x.readUInt32LE(p + 20)], as = x.readUInt16LE(p + 24), ac = x.readUInt16LE(p + 28);
      const attrs = {};
      for (let i = 0; i < ac; i++) {
        const a = p + hs + as + i * 20, ni = x.readUInt32LE(a + 4), raw = x.readInt32LE(a + 8), dt = x[a + 15], data = x.readUInt32LE(a + 16);
        const key = ATTR[ids[ni]] || strings[ni];
        attrs[key] = raw >= 0 ? strings[raw] : dt === 0x03 ? strings[data] : data;
      }
      if (tag === 'manifest') { out.package = String(attrs.package || ''); out.versionCode = Number(attrs.versionCode) || 0; out.versionName = String(attrs.versionName || ''); }
      if (tag === 'uses-feature' && attrs.name === 'android.hardware.type.watch') out.watch = true;
      if (tag === 'uses-sdk') out.minSdk = Number(attrs.minSdkVersion) || 0;
    }
    p += size;
  }
  return out;
}

const info = file => parse(manifest(fs.readFileSync(file)));
module.exports = { info, parse, manifest };
