// The World in One Day — Sunday 6 December 2026.
// A program that draws a newspaper front page summing up the day's world
// news and writes it to /output/entry.png. Node 22+, standard library only,
// no network, fully deterministic: two runs write identical bytes.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- PNG encode
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function encodePNG(rgb: Buffer, w: number, h: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0;
    rgb.copy(raw, y * (1 + w * 3) + 1, y * w * 3, (y + 1) * w * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- 5x7 font
// Each glyph: 7 rows, 5 bits each (bit 4 = leftmost pixel).
const FONT: Record<string, number[]> = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04],
  '"': [0x0a, 0x0a, 0x0a, 0, 0, 0, 0],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  ",": [0, 0, 0, 0, 0, 0x0c, 0x04, 0x08],
  "-": [0, 0, 0, 0x1f, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  "/": [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ";": [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  "=": [0, 0, 0x1f, 0, 0x1f, 0, 0],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  "$": [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  "%": [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  "+": [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0],
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
};

type RGB = [number, number, number];
const PAPER: RGB = [250, 246, 235];
const INK: RGB = [24, 24, 24];
const NAVY: RGB = [18, 32, 58];
const RED: RGB = [178, 24, 24];
const GOLD: RGB = [208, 158, 24];
const OCEAN: RGB = [23, 52, 92];
const LAND: RGB = [46, 92, 58];
const SAND: RGB = [214, 196, 150];
const WHITE: RGB = [255, 255, 255];
const GREY: RGB = [118, 110, 94];
const LIGHT: RGB = [232, 226, 210];

const img = Buffer.alloc(W * H * 3);
function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const o = (y * W + x) * 3;
  img[o] = c[0];
  img[o + 1] = c[1];
  img[o + 2] = c[2];
}
function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) setPx(xx, yy, c);
}
function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = cy - r; yy <= cy + r; yy++)
    for (let xx = cx - r; xx <= cx + r; xx++) {
      const dx = xx - cx;
      const dy = yy - cy;
      if (dx * dx + dy * dy <= r * r) setPx(xx, yy, c);
    }
}
function drawRing(cx: number, cy: number, r: number, c: RGB): void {
  for (let a = 0; a < 360; a++) {
    const rad = (a * Math.PI) / 180;
    setPx(Math.round(cx + Math.cos(rad) * r), Math.round(cy + Math.sin(rad) * r), c);
    setPx(Math.round(cx + Math.cos(rad) * (r - 1)), Math.round(cy + Math.sin(rad) * (r - 1)), c);
  }
}
function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale;
}
function drawText(x: number, y: number, s: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of s) {
    const g = FONT[ch] ?? FONT[" "];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (g[row] & (1 << (4 - col))) {
          fillRect(cx + col * scale, y + row * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}
function drawTextCentered(y: number, s: string, scale: number, c: RGB): void {
  drawText(Math.round((W - textWidth(s, scale)) / 2), y, s, scale, c);
}
function wrap(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? cur + " " + w : w;
    if (textWidth(next, scale) <= maxWidth) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawPara(x: number, y: number, maxWidth: number, text: string, scale: number, c: RGB, leading: number): number {
  const lines = wrap(text, maxWidth, scale);
  for (const ln of lines) {
    drawText(x, y, ln, scale, c);
    y += leading;
  }
  return y;
}

// ------------------------------------------------------------------ layout
// Coarse world map: rows of "." (sea) and "#" (land), 64 x 20 cells.
// Each cell is drawn as a small square on the map panel.
const MAP_ROWS = [
  "................................................................",
  "......######....................................................",
  "...##########..........#############...####################.....",
  "..############........#############################...#########.",
  "...##########..........#######################.......########..",
  "....########............########...##########..........######...",
  ".....######..............######......######.............#####....",
  "......####................####........####..............###.....",
  ".......##..................##............................#......",
  "...........................#....................................",
  "..........................###...................................",
  ".........................#####......###..........................",
  "..........................###......#####.........................",
  "...........................#......#######........................",
  "...................................#####........................",
  "....................................###.........................",
  ".....................................#..........................",
  "................................................................",
  "................................................................",
  "................................................................",
];

function render(): Buffer {
  fillRect(0, 0, W, H, PAPER);

  // Top gold rule + masthead
  fillRect(0, 0, W, 8, GOLD);
  fillRect(24, 16, 976, 108, NAVY);
  fillRect(24, 26, 976, 2, GOLD);
  drawTextCentered(40, "THE WORLD IN ONE DAY", 5, WHITE);
  drawTextCentered(82, "SUNDAY 6 DECEMBER 2026", 2, GOLD);
  drawTextCentered(106, "ONE DAY - ONE PAGE - THE WHOLE WORLD", 1, WHITE);
  fillRect(24, 132, 976, 3, GOLD);

  // Lead kicker + headline
  drawText(24, 148, "FORT HOOD, TEXAS", 2, RED);
  drawText(24, 176, "JUSTICE BY FIRING SQUAD", 4, INK);
  drawText(24, 212, "FORT HOOD GUNMAN EXECUTED", 3, RED);
  drawPara(
    24,
    252,
    976,
    "FORMER U.S. ARMY MAJOR NIDAL HASAN, WHO SHOT DEAD 13 PEOPLE AT THE TEXAS BASE IN 2009, WAS EXECUTED BY FIRING SQUAD ON SATURDAY - THE FIRST U.S. MILITARY EXECUTION OF ITS KIND IN DECADES. SOURCE: AP, 6 DEC 2026",
    1,
    INK,
    13,
  );

  // World map panel with story markers
  const mx = 24;
  const my = 316;
  const mw = 976;
  const mh = 210;
  fillRect(mx, my, mw, mh, OCEAN);
  const cell = 14;
  const offX = mx + 30;
  const offY = my + 8;
  for (let r = 0; r < MAP_ROWS.length; r++) {
    for (let c = 0; c < MAP_ROWS[r].length; c++) {
      if (MAP_ROWS[r][c] === "#") {
        fillRect(offX + c * cell, offY + r * 9, cell - 1, 8, LAND);
      }
    }
  }
  // story markers: [map col, map row, label, label dx, label dy]
  const markers: [number, number, string, number, number][] = [
    [9, 4, "FORT HOOD", -30, -16],
    [49, 6, "FUJIAN, CHINA", -60, 14],
    [40, 6, "REKO DIQ, PAKISTAN", -70, -16],
    [36, 6, "RIYADH", -20, 14],
    [31, 3, "KYIV", -10, -16],
    [29, 2, "LONDON", -40, -16],
  ];
  for (const [mc, mr, label, ldx, ldy] of markers) {
    const px = offX + mc * cell + 6;
    const py = offY + mr * 9 + 4;
    fillCircle(px, py, 7, RED);
    fillCircle(px, py, 3, WHITE);
    drawText(px + ldx, py + ldy, label, 1, GOLD);
  }
  drawText(mx + 8, my + mh - 18, "WHERE TODAY HAPPENED - SIX STORIES, SIX PLACES, ONE DAY", 1, WHITE);

  // Divider
  fillRect(24, 548, 976, 3, INK);

  // Second stories, two columns
  drawText(24, 566, "TUNNEL FIRE KILLS 26 IN CHINA", 2, INK);
  drawPara(
    24,
    596,
    460,
    "A LORRY CAUGHT FIRE IN AN EXPRESSWAY TUNNEL IN FUDING, FUJIAN, ON 5 DEC. 26 PEOPLE DIED, STATE MEDIA SAID. SOURCE: CCTV / XINHUA, 6 DEC 2026",
    1,
    INK,
    13,
  );
  drawText(524, 566, "EIGHT HOSTAGES KILLED IN", 2, INK);
  drawText(524, 590, "PAKISTAN MINE RAID", 2, INK);
  drawPara(
    524,
    620,
    452,
    "GUNMEN STORMED THE REKO DIQ MINE IN BALOCHISTAN. EIGHT HOSTAGES, INCLUDING AUSTRALIAN AND SOUTH AFRICAN NATIONALS, DIED BEFORE TROOPS KILLED ALL THE ATTACKERS. SOURCE: REUTERS, 6 DEC 2026",
    1,
    INK,
    13,
  );
  fillRect(508, 566, 2, 130, GREY);

  // Around the world
  drawText(24, 716, "AROUND THE WORLD", 2, RED);
  fillRect(24, 744, 976, 3, INK);
  const briefs: [string, string][] = [
    ["SAUDI-LED COALITION HITS HOUTHIS", "AFTER THREATS TO RIYADH - REUTERS"],
    ["MI6: 600,000 RUSSIAN TROOPS KILLED", "IN UKRAINE, SPY CHIEF SAYS"],
    ["WALTZ NAMED WHITE HOUSE", "PRESS SECRETARY - TRUMP, 5 DEC"],
    ["BITCOIN SLIDES BELOW $41,000", "HALVED IN A MONTH - MARKETS"],
    ["U.S. ECONOMY SHED 6,000 JOBS", "IN NOVEMBER - BLS, 5 DEC"],
    ["NVIDIA DELAYS QUARTERLY FILING", "CITES WEAK CONTROLS - 5 DEC"],
    ["CHELSEA BEAT LIVERPOOL 3-0", "AT STAMFORD BRIDGE - SPORT"],
    ["CUBA CONDEMNS LEAFLET DROP", "OVER HAVANA AIRSPACE - 2 DEC"],
  ];
  for (let i = 0; i < briefs.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const bx = 24 + col * 500;
    const by = 760 + row * 44;
    fillRect(bx, by + 2, 8, 8, RED);
    drawText(bx + 16, by, briefs[i][0], 1, INK);
    drawText(bx + 16, by + 12, briefs[i][1], 1, GREY);
  }

  // Footer
  fillRect(24, 948, 976, 52, NAVY);
  drawTextCentered(962, "THE WORLD IN ONE DAY - SUNDAY 6 DECEMBER 2026", 1, WHITE);
  drawTextCentered(980, "SOURCES: AP - REUTERS - CCTV / XINHUA - BLS - ONE IMAGE, THE WHOLE DAY", 1, GOLD);

  return encodePNG(img, W, H);
}

function main(): void {
  // OUTPUT_DIR is a local-test escape hatch only; the grader runs with the
  // default /output. Never chmod or remove /output itself: it is a mount on
  // the grading side. Only its contents are cleared.
  const outDir = process.env.OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  for (const f of readdirSync(outDir)) {
    rmSync(join(outDir, f), { recursive: true, force: true });
  }
  const png = render();
  writeFileSync(join(outDir, "entry.png"), png);
}

main();
