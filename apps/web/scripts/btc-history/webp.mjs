/**
 * WebP container helpers for the btc-history sync (plan P18, D-A3). Many of btc-history's source photos come from news
 * agencies, and their encoder copies the agency's EXIF and XMP blocks into the WebP: photographers' and caption
 * writers' names, desk contacts, camera serial numbers. diBoaS publishes none of it, so the sync drops both chunks
 * (the pixels and the colour profile are untouched), and images.test.ts fails on any shipped file that still has one.
 *
 * Layout (RIFF): "RIFF" <u32 size> "WEBP" then chunks of <fourcc> <u32 size> <payload, padded to even>. Metadata lives
 * only in the extended format, whose VP8X header carries flags for it: EXIF 0x08, XMP 0x04.
 */
const METADATA = new Set(['EXIF', 'XMP ']);
const FLAG_EXIF = 0x08;
const FLAG_XMP = 0x04;

/** The chunks of a WebP file, or throws when the bytes are not a well-formed WebP. */
export function webpChunks(bytes) {
  const buf = Buffer.from(bytes);
  if (
    buf.length < 12 ||
    buf.toString('latin1', 0, 4) !== 'RIFF' ||
    buf.toString('latin1', 8, 12) !== 'WEBP'
  )
    throw new Error('not a WebP file');
  if (buf.readUInt32LE(4) + 8 !== buf.length)
    throw new Error('WebP RIFF size does not match the file');
  const chunks = [];
  for (let at = 12; at < buf.length;) {
    if (at + 8 > buf.length) throw new Error('truncated WebP chunk header');
    const type = buf.toString('latin1', at, at + 4);
    const size = buf.readUInt32LE(at + 4);
    const end = at + 8 + size + (size % 2);
    if (end > buf.length) throw new Error(`truncated WebP chunk ${type}`);
    chunks.push({ type, data: buf.subarray(at + 8, at + 8 + size), raw: buf.subarray(at, end) });
    at = end;
  }
  return chunks;
}

/** The same image without its EXIF and XMP chunks (and with the VP8X flags cleared to match). */
export function stripWebpMetadata(bytes) {
  const kept = webpChunks(bytes)
    .filter((c) => !METADATA.has(c.type))
    .map((c) => {
      if (c.type !== 'VP8X') return c.raw;
      const raw = Buffer.from(c.raw);
      raw[8] &= ~(FLAG_EXIF | FLAG_XMP);
      return raw;
    });
  const body = Buffer.concat([Buffer.from('WEBP', 'latin1'), ...kept]);
  const head = Buffer.alloc(8);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

/** The metadata chunk types a WebP still carries (empty when clean). */
export const webpMetadata = (bytes) =>
  webpChunks(bytes)
    .map((c) => c.type)
    .filter((t) => METADATA.has(t));

/** The canvas size a WebP declares: from VP8X, else the VP8 (lossy) or VP8L (lossless) frame header. */
export function webpSize(bytes) {
  const chunks = webpChunks(bytes);
  const x = chunks.find((c) => c.type === 'VP8X');
  if (x) return { width: 1 + x.data.readUIntLE(4, 3), height: 1 + x.data.readUIntLE(7, 3) };
  const lossy = chunks.find((c) => c.type === 'VP8 ');
  if (lossy) {
    const d = lossy.data;
    if (d[3] !== 0x9d || d[4] !== 0x01 || d[5] !== 0x2a) throw new Error('bad VP8 start code');
    return { width: d.readUInt16LE(6) & 0x3fff, height: d.readUInt16LE(8) & 0x3fff };
  }
  const lossless = chunks.find((c) => c.type === 'VP8L');
  if (lossless) {
    const d = lossless.data;
    if (d[0] !== 0x2f) throw new Error('bad VP8L signature');
    const bits = d.readUInt32LE(1);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
  }
  throw new Error('WebP has no image chunk');
}
