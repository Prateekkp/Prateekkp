import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const FONT_DIR = path.join(ROOT_DIR, 'node_modules', '@fontsource', 'jetbrains-mono', 'files');

let regularFontBuf = null;
let boldFontBuf = null;

async function loadFonts() {
  if (!regularFontBuf) {
    regularFontBuf = await fs.readFile(path.join(FONT_DIR, 'jetbrains-mono-latin-400-normal.woff2'));
  }
  if (!boldFontBuf) {
    boldFontBuf = await fs.readFile(path.join(FONT_DIR, 'jetbrains-mono-latin-700-normal.woff2'));
  }
}

/**
 * Deduplicate characters and always include space so metrics stay valid.
 */
function uniqueChars(text) {
  const set = new Set([' ', ...Array.from(text)]);
  return Array.from(set).join('');
}

/**
 * Subset JetBrains Mono (400 and 700) to only the characters used in a card
 * and return an inline @font-face CSS block with base64 WOFF2 data URIs.
 */
export async function buildSubsetFontCss(text, { includeBold = true } = {}) {
  await loadFonts();
  const chars = uniqueChars(text);

  const regularSub = await subsetFont(regularFontBuf, chars, { targetFormat: 'woff2' });
  const regularB64 = Buffer.from(regularSub).toString('base64');

  let css = `@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 400;
  src: url('data:font/woff2;base64,${regularB64}') format('woff2');
}`;

  if (includeBold) {
    const boldSub = await subsetFont(boldFontBuf, chars, { targetFormat: 'woff2' });
    const boldB64 = Buffer.from(boldSub).toString('base64');
    css += `
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 700;
  src: url('data:font/woff2;base64,${boldB64}') format('woff2');
}`;
  }

  return css;
}
