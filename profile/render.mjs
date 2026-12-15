import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildSubsetFontCss } from './lib/font.mjs';
import { getIconMarkup } from './lib/icons.mjs';
import { textToPixelMatrix } from './lib/pixel-font.mjs';
import { buildSevenAccentShades, processAvatarGrid } from './lib/avatar.mjs';
import { buildSampleGithubData } from './lib/sample-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT_DIR, 'README.md');

function escapeXml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function shortHash(text) {
  return crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 7);
}

function wrapText(text, maxChars, maxLines = 3) {
  const words = String(text ?? '').trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  // If words remain, append ellipsis to last line
  const usedWords = lines.join(' ').split(/\s+/).length;
  if (usedWords < words.length && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = last.slice(0, Math.max(0, maxChars - 3)) + '...';
  }
  return lines;
}

function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00Z');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

function computeStreaks(calendar) {
  const days = [];
  for (const w of calendar?.weeks ?? []) {
    for (const d of w.contributionDays ?? []) {
      days.push(d);
    }
  }
  days.sort((a, b) => a.date.localeCompare(b.date));

  let longestLen = 0;
  let longestStart = '';
  let longestEnd = '';
  let runLen = 0;
  let runStart = '';

  for (const d of days) {
    if (d.contributionCount > 0) {
      if (runLen === 0) runStart = d.date;
      runLen++;
      if (runLen > longestLen) {
        longestLen = runLen;
        longestStart = runStart;
        longestEnd = d.date;
      }
    } else {
      runLen = 0;
    }
  }

  // Current streak: walk backwards from last day (allow last day to be 0 if day before > 0)
  let currentLen = 0;
  let currentStart = '';
  let currentEnd = '';
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].contributionCount === 0) {
    idx--;
  }
  if (idx >= 0 && days[idx].contributionCount > 0) {
    currentEnd = days[idx].date;
    while (idx >= 0 && days[idx].contributionCount > 0) {
      currentStart = days[idx].date;
      currentLen++;
      idx--;
    }
  }

  const longestDates = new Set();
  if (longestLen > 0) {
    for (const d of days) {
      if (d.date >= longestStart && d.date <= longestEnd) {
        longestDates.add(d.date);
      }
    }
  }

  return {
    days,
    totalContributions: calendar?.totalContributions ?? 0,
    longest: { len: longestLen, start: longestStart, end: longestEnd, dates: longestDates },
    current: { len: currentLen, start: currentStart, end: currentEnd }
  };
}

function levelToIndex(level, count) {
  if (level === 'FOURTH_QUARTILE') return 4;
  if (level === 'THIRD_QUARTILE') return 3;
  if (level === 'SECOND_QUARTILE') return 2;
  if (level === 'FIRST_QUARTILE') return 1;
  if (level === 'NONE') return 0;
  if (count >= 7) return 4;
  if (count >= 5) return 3;
  if (count >= 3) return 2;
  if (count >= 1) return 1;
  return 0;
}

function sampleBadge(theme, x, y) {
  return `
  <g transform="translate(${x}, ${y})">
    <rect x="0" y="0" width="96" height="22" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    <text x="48" y="15" text-anchor="middle" font-size="11" font-weight="700" fill="${theme.secondaryText}">Sample data</text>
  </g>`;
}

async function wrapSvg({ width, height, title, textForFont, theme, styles, body }) {
  const fontCss = await buildSubsetFontCss(textForFont);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <style>
    ${fontCss}
    text {
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .pop-sq {
      transform-box: fill-box;
      transform-origin: center;
    }
    ${styles}
    @media (prefers-reduced-motion: reduce) {
      * {
        animation: none !important;
        transition: none !important;
      }
    }
  </style>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="14" fill="${theme.card}" stroke="${theme.border}" stroke-width="1"/>
  ${body}
</svg>
`;
}

/* ---------------- 1. HEADER (1280x420) ---------------- */
async function renderHeader(config, theme, mode, avatarGrid) {
  const width = 1280;
  const height = 420;
  const shades7 = buildSevenAccentShades(theme.squares);

  // Left: 40x40 avatar grid
  const avCell = 7;
  const avGap = 1.5;
  const avPitch = avCell + avGap;
  const avX0 = 42;
  const avY0 = 41;
  const avRects = [];

  for (let r = 0; r < avatarGrid.length; r++) {
    for (let c = 0; c < avatarGrid[r].length; c++) {
      const bucket = avatarGrid[r][c];
      let fill = theme.squares[0];
      if (bucket >= 0) {
        const idx = mode === 'light' ? 6 - bucket : bucket;
        fill = shades7[idx];
      }
      const delay = ((r + c) * 0.018).toFixed(3);
      const x = (avX0 + c * avPitch).toFixed(1);
      const y = (avY0 + r * avPitch).toFixed(1);
      avRects.push(
        `<rect class="pop-sq av-sq" x="${x}" y="${y}" width="${avCell}" height="${avCell}" rx="1.6" fill="${fill}" style="animation-delay:${delay}s"/>`
      );
    }
  }

  // Right: 5x7 pixel font on a contribution graph grid
  const nameMatrix = textToPixelMatrix(config.name);
  const nameRows = nameMatrix.length; // 7
  const nameCols = nameMatrix[0].length;
  const gridRows = 9;
  const gridCols = Math.max(nameCols + 4, 44);
  const colOffset = Math.floor((gridCols - nameCols) / 2);
  const rowOffset = 1;

  const gCell = 13.5;
  const gGap = 3.2;
  const gPitch = gCell + gGap;
  const gx0 = 432;
  const gy0 = 56;

  // Deterministic PRNG for initial random contribution graph
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const nameRects = [];
  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const nr = r - rowOffset;
      const nc = c - colOffset;
      const isName =
        nr >= 0 && nr < nameRows && nc >= 0 && nc < nameCols && nameMatrix[nr][nc];
      const bgLevel = rand() > 0.68 ? (rand() > 0.5 ? 2 : 1) : 0;
      const bgFill = theme.squares[bgLevel];
      const x = (gx0 + c * gPitch).toFixed(1);
      const y = (gy0 + r * gPitch).toFixed(1);

      if (isName) {
        const delay = (0.4 + c * 0.032).toFixed(3);
        const sweepDelay = (1.9 + c * 0.025).toFixed(3);
        nameRects.push(
          `<rect class="pop-sq" x="${x}" y="${y}" width="${gCell}" height="${gCell}" rx="3" fill="${bgFill}"/>` +
            `<rect class="pop-sq name-lit" x="${x}" y="${y}" width="${gCell}" height="${gCell}" rx="3" fill="${theme.squares[4]}" style="animation-delay:${delay}s"/>` +
            `<rect class="pop-sq name-sweep" x="${x}" y="${y}" width="${gCell}" height="${gCell}" rx="3" fill="${mode === 'light' ? '#FFFFFF' : '#FBF3EC'}" style="animation-delay:${sweepDelay}s"/>`
        );
      } else {
        nameRects.push(
          `<rect class="pop-sq" x="${x}" y="${y}" width="${gCell}" height="${gCell}" rx="3" fill="${bgFill}"/>`
        );
      }
    }
  }

  const roleLines = wrapText(config.role, 54, 2);
  const roleSvg = roleLines
    .map(
      (line, idx) =>
        `<text x="434" y="${258 + idx * 30}" font-size="21" font-weight="700" fill="${theme.text}">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  const locY = 258 + roleLines.length * 30 + 18;
  const locText = `${config.location}  •  @${config.username}`;

  const styles = `
    .av-sq {
      animation: sqPop 12s linear infinite;
    }
    .name-lit {
      animation: nameLit 12s linear infinite;
    }
    .name-sweep {
      opacity: 0;
      animation: nameSweep 12s linear infinite;
    }
    @keyframes sqPop {
      0%, 4% { opacity: 0; transform: scale(0.35); }
      11%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.35); }
    }
    @keyframes nameLit {
      0%, 6% { opacity: 0; transform: scale(0.4); }
      14%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes nameSweep {
      0%, 16% { opacity: 0; }
      20% { opacity: 0.65; }
      26%, 100% { opacity: 0; }
    }
  `;

  const body = `
  <g>${avRects.join('')}</g>
  <g>${nameRects.join('')}</g>
  ${roleSvg}
  <rect x="434" y="${locY - 12}" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
  <text x="456" y="${locY}" font-size="16" font-weight="400" fill="${theme.secondaryText}">${escapeXml(locText)}</text>
  `;

  return wrapSvg({
    width,
    height,
    title: `${config.name} — ${config.role}`,
    textForFont: `${config.role} ${locText}`,
    theme,
    styles,
    body
  });
}

/* ---------------- 2. ABOUT (git log --graph) ---------------- */
async function renderAbout(config, theme) {
  const commits = config.about ?? [];
  const width = 1280;
  const rowH = 56;
  const startY = 88;
  const height = startY + commits.length * rowH + 26;
  const lineLen = Math.max(40, (commits.length - 1) * rowH);

  let textForFont = 'git log --graph --oneline (HEAD -> main) ';
  const rowsSvg = [];

  for (let i = 0; i < commits.length; i++) {
    const c = commits[i];
    const y = startY + i * rowH;
    const hash = shortHash(`${c.message}|${c.date}|${i}`);
    const delay = (0.25 + i * 0.35).toFixed(2);
    const isHead = i === 0;
    const msgX = isHead ? 330 : 185;
    const msgText = wrapText(c.message, isHead ? 62 : 76, 1)[0] ?? '';

    textForFont += `${hash} ${c.message} ${c.date} `;

    rowsSvg.push(`
    <g class="commit-row" style="animation-delay:${delay}s">
      <rect x="50" y="${y - 11}" width="14" height="14" rx="3.5" fill="${isHead ? theme.squares[4] : theme.squares[3]}" stroke="${theme.card}" stroke-width="2"/>
      <text x="86" y="${y}" font-size="15" font-weight="700" fill="${theme.squares[3]}">${hash}</text>
      ${
        isHead
          ? `<rect x="164" y="${y - 15}" width="150" height="22" rx="5" fill="${theme.squares[1]}" stroke="${theme.squares[3]}" stroke-width="1"/>
             <text x="239" y="${y}" text-anchor="middle" font-size="13" font-weight="700" fill="${theme.squares[4]}">(HEAD -&gt; main)</text>`
          : ''
      }
      <text x="${msgX}" y="${y}" font-size="16" font-weight="${isHead ? '700' : '400'}" fill="${theme.text}">${escapeXml(msgText)}</text>
      <text x="1238" y="${y}" text-anchor="end" font-size="14" font-weight="400" fill="${theme.secondaryText}">${escapeXml(c.date)}</text>
    </g>`);
  }

  const styles = `
    .branch-line {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: drawBranch 12s linear infinite;
    }
    .commit-row {
      animation: commitPop 12s linear infinite;
    }
    @keyframes drawBranch {
      0%, 3% { stroke-dashoffset: ${lineLen}; }
      22%, 85% { stroke-dashoffset: 0; }
      93%, 100% { stroke-dashoffset: ${lineLen}; }
    }
    @keyframes commitPop {
      0%, 4% { opacity: 0; transform: translateX(-8px); }
      12%, 85% { opacity: 1; transform: translateX(0); }
      93%, 100% { opacity: 0; transform: translateX(-8px); }
    }
  `;

  const body = `
  <rect x="42" y="28" width="10" height="10" rx="2.5" fill="${theme.squares[3]}"/>
  <text x="62" y="38" font-size="13" font-weight="700" fill="${theme.secondaryText}">git log --graph --oneline</text>
  <line class="branch-line" x1="57" y1="${startY - 4}" x2="57" y2="${startY - 4 + lineLen}" stroke="${theme.squares[2]}" stroke-width="3" stroke-linecap="round"/>
  ${rowsSvg.join('\n')}
  `;

  return wrapSvg({
    width,
    height,
    title: 'About — git log',
    textForFont,
    theme,
    styles,
    body
  });
}

/* ---------------- 3. STACK (8 tiles per row) ---------------- */
async function renderStack(config, theme) {
  const stack = (config.stack ?? []).slice(0, 16);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(stack.length / cols));
  const width = 1280;
  const tileW = 136;
  const tileH = 104;
  const gap = 14;
  const x0 = Math.round((width - (cols * tileW + (cols - 1) * gap)) / 2);
  const y0 = 64;
  const height = y0 + rows * tileH + (rows - 1) * gap + 32;

  let textForFont = 'TECH STACK ';
  const tiles = [];

  for (let i = 0; i < stack.length; i++) {
    const name = stack[i];
    textForFont += name + ' ';
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = x0 + c * (tileW + gap);
    const y = y0 + r * (tileH + gap);
    const delay = (i * 0.085).toFixed(3);
    const iconColor = theme.squares[4];
    const iconSvg = getIconMarkup(name, iconColor);

    tiles.push(`
    <g class="pop-sq stack-tile" style="animation-delay:${delay}s">
      <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <svg x="${x + tileW / 2 - 17}" y="${y + 20}" width="34" height="34" viewBox="0 0 24 24">
        ${iconSvg}
      </svg>
      <text x="${x + tileW / 2}" y="${y + 82}" text-anchor="middle" font-size="13" font-weight="700" fill="${theme.text}">${escapeXml(name)}</text>
    </g>`);
  }

  const styles = `
    .stack-tile {
      animation: tileFlip 12s linear infinite;
    }
    @keyframes tileFlip {
      0%, 4% { opacity: 0; transform: scaleY(0.15); }
      11%, 84% { opacity: 1; transform: scaleY(1); }
      92%, 100% { opacity: 0; transform: scaleY(0.15); }
    }
  `;

  const body = `
  <rect x="42" y="28" width="10" height="10" rx="2.5" fill="${theme.squares[3]}"/>
  <text x="62" y="38" font-size="13" font-weight="700" fill="${theme.secondaryText}">TECH STACK</text>
  ${tiles.join('\n')}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Tech Stack',
    textForFont,
    theme,
    styles,
    body
  });
}

/* ---------------- 4. STATS (half width 630x340) ---------------- */
async function renderStats(ghData, theme) {
  const width = 630;
  const height = 340;
  const s = ghData.stats;
  const items = [
    { label: 'Commits', value: s.commits ?? 0 },
    { label: 'PRs', value: s.prs ?? 0 },
    { label: 'Issues', value: s.issues ?? 0 },
    { label: 'Stars', value: s.stars ?? 0 },
    { label: 'Repos', value: s.repos ?? 0 }
  ];

  let textForFont = 'GITHUB STATS Sample data 0123456789 ';
  for (const it of items) textForFont += it.label + ' ';

  const maxBlocks = 10;
  const blockW = 54;
  const blockH = 14;
  const blockGap = 4;
  const colW = 106;
  const startX = 48;
  const baseY = 286;

  const towers = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const cx = startX + i * colW + blockW / 2;
    const x = startX + i * colW;
    // Log scale so small numbers still show clearly
    const blocks =
      it.value <= 0
        ? 1
        : Math.min(maxBlocks, Math.max(1, Math.round(Math.log10(it.value + 1) * 3.1)));

    for (let b = 0; b < blocks; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(4, 1 + Math.floor((b / maxBlocks) * 4));
      const delay = (i * 0.14 + b * 0.05).toFixed(3);
      towers.push(
        `<rect class="pop-sq stat-block" x="${x}" y="${by}" width="${blockW}" height="${blockH}" rx="3.5" fill="${theme.squares[shadeIdx]}" style="animation-delay:${delay}s"/>`
      );
    }

    const topY = baseY - blocks * (blockH + blockGap) - 10;
    const numDelay = (i * 0.14 + blocks * 0.05).toFixed(3);
    towers.push(
      `<text class="stat-num" x="${cx}" y="${topY}" text-anchor="middle" font-size="16" font-weight="700" fill="${theme.text}" style="animation-delay:${numDelay}s">${it.value}</text>`
    );
    towers.push(
      `<text x="${cx}" y="310" text-anchor="middle" font-size="13" font-weight="400" fill="${theme.secondaryText}">${escapeXml(it.label)}</text>`
    );
  }

  const styles = `
    .stat-block {
      animation: blockDrop 12s linear infinite;
    }
    .stat-num {
      animation: numFade 12s linear infinite;
    }
    @keyframes blockDrop {
      0%, 4% { opacity: 0; transform: translateY(-20px); }
      11%, 84% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(-10px); }
    }
    @keyframes numFade {
      0%, 6% { opacity: 0; }
      13%, 84% { opacity: 1; }
      92%, 100% { opacity: 0; }
    }
  `;

  const body = `
  <rect x="34" y="28" width="10" height="10" rx="2.5" fill="${theme.squares[3]}"/>
  <text x="54" y="38" font-size="13" font-weight="700" fill="${theme.secondaryText}">GITHUB STATS</text>
  ${ghData.isSample ? sampleBadge(theme, 506, 22) : ''}
  ${towers.join('\n  ')}
  `;

  return wrapSvg({
    width,
    height,
    title: 'GitHub Stats',
    textForFont,
    theme,
    styles,
    body
  });
}

/* ---------------- 5. LANGUAGES (half width 630x340, 10x10 grid) ---------------- */
function allocatePercentages(langs) {
  const total = langs.reduce((acc, l) => acc + l.size, 0);
  if (total <= 0) {
    return [{ name: 'None', pct: 100 }];
  }
  const top = langs.slice(0, 4);
  const restSize = langs.slice(4).reduce((acc, l) => acc + l.size, 0);
  const entries = [...top];
  if (restSize > 0) entries.push({ name: 'Other', size: restSize });

  const raw = entries.map((e) => ({
    name: e.name,
    exact: (e.size / total) * 100,
    pct: Math.floor((e.size / total) * 100)
  }));
  let rem = 100 - raw.reduce((acc, r) => acc + r.pct, 0);
  const byFrac = [...raw].sort((a, b) => (b.exact - b.pct) - (a.exact - a.pct));
  for (let i = 0; i < byFrac.length && rem > 0; i++) {
    byFrac[i].pct++;
    rem--;
  }
  return raw.filter((r) => r.pct > 0);
}

async function renderLanguages(ghData, theme) {
  const width = 630;
  const height = 340;
  const entries = allocatePercentages(ghData.languages ?? []);
  const palette = [
    theme.squares[4],
    theme.squares[3],
    theme.squares[2],
    theme.squares[1],
    theme.squares[0]
  ];

  // Expand to 100 cells
  const cells = [];
  for (let i = 0; i < entries.length; i++) {
    const color = palette[i % palette.length];
    for (let k = 0; k < entries[i].pct; k++) {
      cells.push(color);
    }
  }
  while (cells.length < 100) cells.push(theme.squares[0]);

  let textForFont = 'LANGUAGES Sample data 0123456789% ';
  for (const e of entries) textForFont += e.name + ' ';

  const cell = 19;
  const gap = 4;
  const pitch = cell + gap;
  const gx0 = 36;
  const gy0 = 78;
  const gridRects = [];

  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gx0 + c * pitch;
    const y = gy0 + r * pitch;
    const delay = (i * 0.018).toFixed(3);
    gridRects.push(
      `<rect class="pop-sq lang-sq" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3.5" fill="${cells[i]}" style="animation-delay:${delay}s"/>`
    );
  }

  const legend = entries
    .map((e, i) => {
      const ly = 96 + i * 42;
      const color = palette[i % palette.length];
      return `
      <rect x="296" y="${ly - 13}" width="16" height="16" rx="4" fill="${color}" stroke="${theme.border}" stroke-width="1"/>
      <text x="324" y="${ly}" font-size="15" font-weight="700" fill="${theme.text}">${escapeXml(e.name)}</text>
      <text x="588" y="${ly}" text-anchor="end" font-size="15" font-weight="700" fill="${theme.secondaryText}">${e.pct}%</text>`;
    })
    .join('\n');

  const styles = `
    .lang-sq {
      animation: langPop 12s linear infinite;
    }
    @keyframes langPop {
      0%, 4% { opacity: 0; transform: scale(0.35); }
      10%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.35); }
    }
  `;

  const body = `
  <rect x="34" y="28" width="10" height="10" rx="2.5" fill="${theme.squares[3]}"/>
  <text x="54" y="38" font-size="13" font-weight="700" fill="${theme.secondaryText}">LANGUAGES</text>
  ${ghData.isSample ? sampleBadge(theme, 506, 22) : ''}
  ${gridRects.join('\n  ')}
  ${legend}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Languages',
    textForFont,
    theme,
    styles,
    body
  });
}

/* ---------------- 6. STREAK (1280x320) ---------------- */
async function renderStreak(ghData, theme) {
  const width = 1280;
  const height = 310;
  const weeks = (ghData.calendar?.weeks ?? []).slice(-52);
  const streakInfo = computeStreaks(ghData.calendar);

  const cell = 13;
  const gap = 3;
  const pitch = cell + gap;
  const gx0 = 42;
  const gy0 = 96;

  const rects = [];
  let longestIdx = 0;

  for (let w = 0; w < weeks.length; w++) {
    const days = weeks[w].contributionDays ?? [];
    for (let d = 0; d < days.length; d++) {
      const day = days[d];
      const x = gx0 + w * pitch;
      const y = gy0 + d * pitch;
      const lvl = levelToIndex(day.contributionLevel, day.contributionCount);
      const fill = theme.squares[lvl];
      const delay = (w * 0.022 + d * 0.015).toFixed(3);
      const isLongest = streakInfo.longest.dates.has(day.date);

      rects.push(
        `<rect class="pop-sq cal-sq" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${fill}" style="animation-delay:${delay}s"/>`
      );

      if (isLongest) {
        const lDelay = (1.5 + longestIdx * 0.055).toFixed(3);
        longestIdx++;
        rects.push(
          `<rect class="pop-sq streak-hl" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${theme.squares[4]}" stroke="${theme.text}" stroke-width="1.2" style="animation-delay:${lDelay}s"/>`
        );
      }
    }
  }

  const curRange =
    streakInfo.current.len > 0
      ? `${formatShortDate(streakInfo.current.start)} - ${formatShortDate(streakInfo.current.end)}`
      : 'No active streak';
  const longRange =
    streakInfo.longest.len > 0
      ? `${formatShortDate(streakInfo.longest.start)} - ${formatShortDate(streakInfo.longest.end)}`
      : 'No streak';

  const statsX = 918;
  const statCards = [
    { label: 'Total Contributions', val: `${streakInfo.totalContributions}`, sub: 'Last 12 months' },
    { label: 'Current Streak', val: `${streakInfo.current.len} days`, sub: curRange },
    { label: 'Longest Streak', val: `${streakInfo.longest.len} days`, sub: longRange }
  ];

  let textForFont = 'CONTRIBUTION STREAK Sample data 0123456789 ';
  for (const sc of statCards) textForFont += `${sc.label} ${sc.val} ${sc.sub} `;

  const statBlocks = statCards
    .map((sc, i) => {
      const y = 76 + i * 70;
      return `
      <rect x="${statsX}" y="${y}" width="320" height="58" rx="8" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <text x="${statsX + 16}" y="${y + 24}" font-size="12" font-weight="400" fill="${theme.secondaryText}">${escapeXml(sc.label)}</text>
      <text x="${statsX + 16}" y="${y + 45}" font-size="18" font-weight="700" fill="${theme.text}">${escapeXml(sc.val)}</text>
      <text x="${statsX + 304}" y="${y + 45}" text-anchor="end" font-size="12" font-weight="400" fill="${theme.secondaryText}">${escapeXml(sc.sub)}</text>`;
    })
    .join('\n');

  const styles = `
    .cal-sq {
      animation: calPop 12s linear infinite;
    }
    .streak-hl {
      animation: streakPop 12s linear infinite;
    }
    @keyframes calPop {
      0%, 3% { opacity: 0; transform: scale(0.4); }
      10%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes streakPop {
      0%, 10% { opacity: 0; transform: scale(0.5); }
      16%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.5); }
    }
  `;

  const body = `
  <rect x="42" y="28" width="10" height="10" rx="2.5" fill="${theme.squares[3]}"/>
  <text x="62" y="38" font-size="13" font-weight="700" fill="${theme.secondaryText}">CONTRIBUTION STREAK</text>
  ${ghData.isSample ? sampleBadge(theme, 1140, 22) : ''}
  ${rects.join('\n  ')}
  ${statBlocks}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Contribution Streak',
    textForFont,
    theme,
    styles,
    body
  });
}

/* ---------------- 7. PROJECTS (heading + 4 half-width cards) ---------------- */
async function renderProjectsHeading(theme) {
  const width = 1280;
  const height = 68;
  const textForFont = 'FEATURED PROJECTS';
  const sqs = Array.from({ length: 12 }, (_, i) => {
    const x = 1040 + i * 16;
    const delay = (i * 0.06).toFixed(2);
    return `<rect class="pop-sq h-sq" x="${x}" y="27" width="12" height="12" rx="3" fill="${theme.squares[1 + (i % 4)]}" style="animation-delay:${delay}s"/>`;
  }).join('');

  const styles = `
    .h-sq { animation: hPop 12s linear infinite; }
    @keyframes hPop {
      0%, 4% { opacity: 0; transform: scale(0.4); }
      12%, 85% { opacity: 1; transform: scale(1); }
      93%, 100% { opacity: 0; transform: scale(0.4); }
    }
  `;

  const body = `
  <rect x="42" y="28" width="12" height="12" rx="3" fill="${theme.squares[4]}"/>
  <text x="66" y="39" font-size="15" font-weight="700" fill="${theme.text}">FEATURED PROJECTS</text>
  ${sqs}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Featured Projects',
    textForFont,
    theme,
    styles,
    body
  });
}

async function renderProjectCard(project, index, theme) {
  const width = 630;
  const height = 228;
  const descLines = wrapText(project.description, 52, 3);
  const tags = (project.tags ?? []).slice(0, 3);

  let textForFont = `${project.name} ${project.description} ${project.language} ${tags.join(' ')} `;

  const topSquares = Array.from({ length: 8 }, (_, i) => {
    const x = 34 + i * 16;
    const delay = (index * 0.15 + i * 0.05).toFixed(2);
    return `<rect class="pop-sq p-sq" x="${x}" y="24" width="11" height="11" rx="2.5" fill="${theme.squares[1 + ((i + index) % 4)]}" style="animation-delay:${delay}s"/>`;
  }).join('');

  const descSvg = descLines
    .map(
      (line, idx) =>
        `<text x="34" y="${102 + idx * 24}" font-size="14" font-weight="400" fill="${theme.secondaryText}">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  // Bottom row: language dot + tags
  let tagX = 596;
  const tagSvgs = [];
  for (let i = tags.length - 1; i >= 0; i--) {
    const t = tags[i];
    const w = Math.max(54, t.length * 8.2 + 20);
    tagX -= w;
    tagSvgs.push(`
    <rect x="${tagX}" y="176" width="${w}" height="24" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    <text x="${tagX + w / 2}" y="192" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.secondaryText}">${escapeXml(t)}</text>`);
    tagX -= 8;
  }

  const styles = `
    .p-sq { animation: pPop 12s linear infinite; }
    .p-body { animation: pFade 12s linear infinite; }
    @keyframes pPop {
      0%, 4% { opacity: 0; transform: scale(0.35); }
      12%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.35); }
    }
    @keyframes pFade {
      0%, 4% { opacity: 0; transform: translateY(6px); }
      13%, 84% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(6px); }
    }
  `;

  const body = `
  ${topSquares}
  <g class="p-body" style="animation-delay:${(index * 0.1).toFixed(2)}s">
    <text x="34" y="68" font-size="20" font-weight="700" fill="${theme.text}">${escapeXml(project.name)}</text>
    ${descSvg}
    <rect x="34" y="182" width="12" height="12" rx="3" fill="${theme.squares[4]}"/>
    <text x="54" y="193" font-size="13" font-weight="700" fill="${theme.text}">${escapeXml(project.language)}</text>
    ${tagSvgs.join('')}
  </g>
  `;

  return wrapSvg({
    width,
    height,
    title: `Project: ${project.name}`,
    textForFont,
    theme,
    styles,
    body
  });
}

/* ---------------- 8. LINKS (4 buttons, 300x84 each) ---------------- */
async function renderLinkCard(link, index, theme) {
  const width = 300;
  const height = 84;
  const iconSvg = getIconMarkup(link.icon || link.label, theme.squares[4]);

  const accentSquares = [0, 1, 2].map((i) => {
    const delay = (index * 0.12 + i * 0.08).toFixed(2);
    return `<rect class="pop-sq l-sq" x="${244 + i * 12}" y="37" width="9" height="9" rx="2" fill="${theme.squares[2 + (i % 3)]}" style="animation-delay:${delay}s"/>`;
  }).join('');

  const styles = `
    .l-sq { animation: lPop 12s linear infinite; }
    @keyframes lPop {
      0%, 4% { opacity: 0; transform: scale(0.35); }
      12%, 85% { opacity: 1; transform: scale(1); }
      93%, 100% { opacity: 0; transform: scale(0.35); }
    }
  `;

  const body = `
  <rect x="20" y="20" width="44" height="44" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
  <svg x="30" y="30" width="24" height="24" viewBox="0 0 24 24">
    ${iconSvg}
  </svg>
  <text x="80" y="48" font-size="16" font-weight="700" fill="${theme.text}">${escapeXml(link.label)}</text>
  ${accentSquares}
  `;

  return wrapSvg({
    width,
    height,
    title: link.label,
    textForFont: link.label,
    theme,
    styles,
    body
  });
}

/* ---------------- 9. FOOTER (1280x104) ---------------- */
async function renderFooter(theme) {
  const width = 1280;
  const height = 104;
  const leftText = '$ git push origin main';
  const rightText = 'Everything up-to-date';
  const barCount = 28;
  const barX0 = 360;
  const barSquares = [];

  for (let i = 0; i < barCount; i++) {
    const x = barX0 + i * 19;
    const shade = theme.squares[1 + Math.floor((i / barCount) * 4)];
    const delay = (i * 0.055).toFixed(3);
    barSquares.push(
      `<rect x="${x}" y="44" width="14" height="14" rx="3" fill="${theme.squares[0]}"/>` +
        `<rect class="pop-sq f-sq" x="${x}" y="44" width="14" height="14" rx="3" fill="${shade}" style="animation-delay:${delay}s"/>`
    );
  }

  const styles = `
    .f-sq { animation: fPop 12s linear infinite; }
    .f-done { animation: fDone 12s linear infinite; }
    @keyframes fPop {
      0%, 4% { opacity: 0; transform: scale(0.4); }
      11%, 85% { opacity: 1; transform: scale(1); }
      93%, 100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes fDone {
      0%, 16% { opacity: 0; }
      22%, 85% { opacity: 1; }
      93%, 100% { opacity: 0; }
    }
  `;

  const body = `
  <text x="42" y="57" font-size="16" font-weight="700" fill="${theme.text}">${escapeXml(leftText)}</text>
  ${barSquares.join('')}
  <text class="f-done" x="1238" y="57" text-anchor="end" font-size="16" font-weight="700" fill="${theme.squares[4]}">${escapeXml(rightText)}</text>
  `;

  return wrapSvg({
    width,
    height,
    title: 'Footer — git push origin main',
    textForFont: `${leftText} ${rightText}`,
    theme,
    styles,
    body
  });
}

/* ---------------- README GENERATOR ---------------- */
function pictureTag(name, alt, widthAttr) {
  return `<picture>
    <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg" />
    <img alt="${escapeXml(alt)}" src="profile/cards/${name}-light.svg" width="${widthAttr}" />
  </picture>`;
}

function generateReadme(config) {
  const projects = (config.projects ?? []).slice(0, 4);
  const links = (config.links ?? []).slice(0, 4);

  const projectRows = [];
  for (let i = 0; i < projects.length; i += 2) {
    const pair = projects.slice(i, i + 2);
    const items = pair
      .map(
        (p, j) =>
          `<a href="${escapeXml(p.link)}">${pictureTag(`project-${i + j + 1}`, `${p.name} — ${p.description}`, '49%')}</a>`
      )
      .join('\n  ');
    projectRows.push(`<p align="center">\n  ${items}\n</p>`);
  }

  const linkItems = links
    .map(
      (l, i) =>
        `<a href="${escapeXml(l.url)}">${pictureTag(`link-${i + 1}`, `${l.label} profile link`, '23%')}</a>`
    )
    .join('\n  ');

  return `<p align="center">
  ${pictureTag('header', `${config.name} — ${config.role}`, '100%')}
</p>

<p align="center">
  ${pictureTag('about', 'About — git log graph', '100%')}
</p>

<p align="center">
  ${pictureTag('stack', 'Tech Stack', '100%')}
</p>

<p align="center">
  ${pictureTag('stats', 'GitHub Stats', '49%')}
  ${pictureTag('languages', 'Most Used Languages', '49%')}
</p>

<p align="center">
  ${pictureTag('streak', 'GitHub Contribution Streak', '100%')}
</p>

<p align="center">
  ${pictureTag('projects-heading', 'Featured Projects', '100%')}
</p>

${projectRows.join('\n\n')}

<p align="center">
  ${linkItems}
</p>

<p align="center">
  ${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}
</p>
`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));

  let ghData;
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    ghData = JSON.parse(raw);
    ghData.isSample = false;
  } catch {
    ghData = buildSampleGithubData(config.username);
  }

  const photoPath = path.resolve(ROOT_DIR, config.photo || 'visuals/avatar.jpg');
  const avatarGrid = await processAvatarGrid(photoPath, 40);

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const jobs = [];
  for (const mode of ['light', 'dark']) {
    const theme = config.theme[mode];

    jobs.push(['header', mode, await renderHeader(config, theme, mode, avatarGrid)]);
    jobs.push(['about', mode, await renderAbout(config, theme)]);
    jobs.push(['stack', mode, await renderStack(config, theme)]);
    jobs.push(['stats', mode, await renderStats(ghData, theme)]);
    jobs.push(['languages', mode, await renderLanguages(ghData, theme)]);
    jobs.push(['streak', mode, await renderStreak(ghData, theme)]);
    jobs.push(['projects-heading', mode, await renderProjectsHeading(theme)]);

    const projects = (config.projects ?? []).slice(0, 4);
    for (let i = 0; i < projects.length; i++) {
      jobs.push([`project-${i + 1}`, mode, await renderProjectCard(projects[i], i, theme)]);
    }

    const links = (config.links ?? []).slice(0, 4);
    for (let i = 0; i < links.length; i++) {
      jobs.push([`link-${i + 1}`, mode, await renderLinkCard(links[i], i, theme)]);
    }

    jobs.push(['footer', mode, await renderFooter(theme)]);
  }

  for (const [name, mode, svg] of jobs) {
    const outFile = path.join(CARDS_DIR, `${name}-${mode}.svg`);
    await fs.writeFile(outFile, svg, 'utf8');
  }

  const readme = generateReadme(config);
  await fs.writeFile(README_PATH, readme, 'utf8');

  console.log(
    `Rendered ${jobs.length} SVG cards to profile/cards/ (${ghData.isSample ? 'sample data' : 'real GitHub data'}) and updated README.md.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
