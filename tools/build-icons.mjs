/** Draws the app icon (a farm journal with a sprout) and writes icon.png and icon.ico. */
import { writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";

const PALETTE = {
  ".": [0, 0, 0, 0], k: [59, 32, 16, 255], b: [139, 78, 36, 255], l: [184, 115, 58, 255],
  p: [255, 232, 180, 255], s: [226, 184, 116, 255], g: [79, 138, 47, 255], h: [128, 190, 74, 255],
  y: [240, 184, 56, 255],
};
const ART = [
  "................",
  "..kkkkkkkkkkkk..",
  ".kbllllllllllbk.",
  ".kblppppppppsbk.",
  ".kblphhpppppsbk.",
  ".kblphghpphpsbk.",
  ".kblpphgphgpsbk.",
  ".kblppphghppsbk.",
  ".kblppppgpppsbk.",
  ".kblppppgpppsbk.",
  ".kblppyygyypsbk.",
  ".kblssssssssssk.",
  ".kbbbbbbbbbbbbk.",
  ".kblppppppppppk.",
  "..kkkkkkkkkkkk..",
  "................",
];

function png(size) {
  const scale = size / ART.length;
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = [0];
    for (let x = 0; x < size; x++) row.push(...PALETTE[ART[Math.floor(y / scale)][Math.floor(x / scale)]]);
    rows.push(Buffer.from(row));
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0)),
  ]);
}

function ico(sizes) {
  const images = sizes.map(png);
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  images.forEach((image, i) => {
    const at = 6 + 16 * i;
    header.set([sizes[i] % 256, sizes[i] % 256, 0, 0, 1, 0, 32, 0], at);
    header.writeUInt32LE(image.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += image.length;
  });
  return Buffer.concat([header, ...images]);
}

const target = (name) => new URL(`../src-tauri/icons/${name}`, import.meta.url);
writeFileSync(target("icon.png"), png(512));
writeFileSync(target("icon.ico"), ico([16, 32, 48, 256]));
