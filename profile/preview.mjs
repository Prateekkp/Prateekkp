import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 4173);

function renderColumn(mode) {
  const isDark = mode === 'dark';
  const bg = isDark ? '#0D1117' : '#FFFFFF';
  const border = isDark ? '#30363D' : '#D0D7DE';
  const fg = isDark ? '#E6EDF3' : '#1F2328';
  const label = isDark ? 'GitHub Dark Mode (896px)' : 'GitHub Light Mode (896px)';

  return `
  <section class="gh-column" style="background:${bg};border:1px solid ${border};color:${fg};">
    <header class="gh-bar" style="border-bottom:1px solid ${border};">
      <strong>${label}</strong>
      <span>README.md preview</span>
    </header>
    <div class="gh-readme">
      <p class="row"><img src="/profile/cards/header-${mode}.svg" width="100%" alt="Header" /></p>
      <p class="row"><img src="/profile/cards/about-${mode}.svg" width="100%" alt="About" /></p>
      <p class="row"><img src="/profile/cards/stack-${mode}.svg" width="100%" alt="Stack" /></p>
      <p class="row pair">
        <img src="/profile/cards/stats-${mode}.svg" width="49%" alt="Stats" />
        <img src="/profile/cards/languages-${mode}.svg" width="49%" alt="Languages" />
      </p>
      <p class="row"><img src="/profile/cards/streak-${mode}.svg" width="100%" alt="Streak" /></p>
      <p class="row"><img src="/profile/cards/projects-heading-${mode}.svg" width="100%" alt="Projects" /></p>
      <p class="row pair">
        <img src="/profile/cards/project-1-${mode}.svg" width="49%" alt="Project 1" />
        <img src="/profile/cards/project-2-${mode}.svg" width="49%" alt="Project 2" />
      </p>
      <p class="row pair">
        <img src="/profile/cards/project-3-${mode}.svg" width="49%" alt="Project 3" />
        <img src="/profile/cards/project-4-${mode}.svg" width="49%" alt="Project 4" />
      </p>
      <p class="row links">
        <img src="/profile/cards/link-1-${mode}.svg" width="23%" alt="Link 1" />
        <img src="/profile/cards/link-2-${mode}.svg" width="23%" alt="Link 2" />
        <img src="/profile/cards/link-3-${mode}.svg" width="23%" alt="Link 3" />
        <img src="/profile/cards/link-4-${mode}.svg" width="23%" alt="Link 4" />
      </p>
      <p class="row"><img src="/profile/cards/footer-${mode}.svg" width="100%" alt="Footer" /></p>
    </div>
  </section>`;
}

const HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>GitHub Profile Cards Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      background: #1B1F24;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    }
    .grid {
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
      justify-content: center;
    }
    .gh-column {
      width: 930px;
      max-width: 100%;
      border-radius: 10px;
      overflow: hidden;
    }
    .gh-bar {
      display: flex;
      justify-content: space-between;
      padding: 12px 18px;
      font-size: 13px;
    }
    .gh-readme {
      width: 896px;
      max-width: 100%;
      margin: 0 auto;
      padding: 24px 16px;
    }
    .row {
      margin: 0 0 12px;
      text-align: center;
    }
    .pair {
      display: flex;
      justify-content: space-between;
      gap: 1.5%;
    }
    .links {
      display: flex;
      justify-content: space-between;
      gap: 2%;
    }
    img {
      display: inline-block;
      height: auto;
    }
  </style>
</head>
<body>
  <div class="grid">
    ${renderColumn('light')}
    ${renderColumn('dark')}
  </div>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/' || urlPath === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(HTML);
      return;
    }
    if (urlPath.startsWith('/profile/cards/') && urlPath.endsWith('.svg')) {
      const filePath = path.join(ROOT_DIR, urlPath);
      const data = await fs.readFile(filePath);
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
      res.end(data);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  } catch {
    res.writeHead(500);
    res.end('Server error');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}/`);
});
