import sharp from 'sharp';

/**
 * Convert hex color string to [r, g, b].
 */
function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}

function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function mixHex(hexA, hexB, t) {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/**
 * Build 7 accent shades from theme.squares (index 1..4) by interpolating
 * between adjacent stops so both light and dark modes have 7 distinct shades.
 */
export function buildSevenAccentShades(squares) {
  const s1 = squares[1];
  const s2 = squares[2];
  const s3 = squares[3];
  const s4 = squares[4];
  return [
    s1,
    mixHex(s1, s2, 0.5),
    s2,
    mixHex(s2, s3, 0.5),
    s3,
    mixHex(s3, s4, 0.5),
    s4
  ];
}

/**
 * Reads the avatar photo, crops to the face, resizes to 40x40,
 * detects plain background connected to the border, and returns a 40x40 grid
 * of values: -1 for empty/background, or 0..6 for luminance bucket.
 */
export async function processAvatarGrid(photoPath, size = 40) {
  const { data, info } = await sharp(photoPath)
    .resize(size, size, {
      fit: 'cover',
      position: sharp.strategy.attention
    })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;

  // Compute corner average color to detect plain background
  const cornerCoords = [
    [0, 0],
    [w - 1, 0],
    [1, 0],
    [w - 2, 0]
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [cx, cy] of cornerCoords) {
    const idx = (cy * w + cx) * 3;
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR /= cornerCoords.length;
  bgG /= cornerCoords.length;
  bgB /= cornerCoords.length;

  const isBgColor = (x, y) => {
    const idx = (y * w + x) * 3;
    const dr = data[idx] - bgR;
    const dg = data[idx + 1] - bgG;
    const db = data[idx + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db) < 34;
  };

  // Flood-fill from top/left/right border pixels that match background color
  const bgMask = new Uint8Array(w * h);
  const queue = [];
  for (let x = 0; x < w; x++) {
    if (isBgColor(x, 0)) {
      bgMask[x] = 1;
      queue.push(x);
    }
  }
  for (let y = 0; y < h; y++) {
    const left = y * w;
    const right = y * w + (w - 1);
    if (!bgMask[left] && isBgColor(0, y)) {
      bgMask[left] = 1;
      queue.push(left);
    }
    if (!bgMask[right] && isBgColor(w - 1, y)) {
      bgMask[right] = 1;
      queue.push(right);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const pos = queue[head++];
    const x = pos % w;
    const y = Math.floor(pos / w);
    const neighbors = [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1]
    ];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const npos = ny * w + nx;
      if (bgMask[npos]) continue;
      if (isBgColor(nx, ny)) {
        bgMask[npos] = 1;
        queue.push(npos);
      }
    }
  }

  // Compute foreground luminance range for good contrast
  let minLum = 255;
  let maxLum = 0;
  const lums = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lums[i] = lum;
    if (!bgMask[i]) {
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
    }
  }
  const span = Math.max(1, maxLum - minLum);

  const grid = [];
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (bgMask[idx]) {
        row.push(-1);
      } else {
        const norm = (lums[idx] - minLum) / span;
        const bucket = Math.min(6, Math.max(0, Math.floor(norm * 7)));
        row.push(bucket);
      }
    }
    grid.push(row);
  }
  return grid;
}
