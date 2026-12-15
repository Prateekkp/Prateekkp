import * as simpleIcons from 'simple-icons';

/**
 * Map friendly tool/link names to simple-icons export keys.
 */
const SIMPLE_ICON_MAP = {
  python: 'siPython',
  mysql: 'siMysql',
  postgresql: 'siPostgresql',
  mongodb: 'siMongodb',
  git: 'siGit',
  flask: 'siFlask',
  streamlit: 'siStreamlit',
  pandas: 'siPandas',
  numpy: 'siNumpy',
  'scikit-learn': 'siScikitlearn',
  scikitlearn: 'siScikitlearn',
  java: 'siOpenjdk',
  instagram: 'siInstagram',
  github: 'siGithub',
  gmail: 'siGmail',
  javascript: 'siJavascript',
  typescript: 'siTypescript',
  react: 'siReact',
  nodejs: 'siNodedotjs',
  'node.js': 'siNodedotjs',
  docker: 'siDocker',
  linux: 'siLinux',
  tensorflow: 'siTensorflow',
  pytorch: 'siPytorch',
  fastapi: 'siFastapi'
};

/**
 * Simple 24x24 line icons for tools/links not present in simple-icons.
 */
const LINE_ICONS = {
  sql: `<ellipse cx="12" cy="5.5" rx="7.5" ry="2.8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4.5 5.5v13c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8v-13" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4.5 12c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
  'power bi': `<rect x="4" y="13" width="3.5" height="7" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="10.25" y="9" width="3.5" height="11" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="16.5" y="4" width="3.5" height="16" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
  tableau: `<path d="M12 2.5v5M9.5 5h5M12 16.5v5M9.5 19h5M2.5 12h5M5 9.5v5M16.5 12h5M19 9.5v5M12 8.5v7M8.5 12h7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  linkedin: `<rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="8" cy="8.2" r="1.1" fill="currentColor"/><path d="M8 11.2v5.8M12 17v-5.8m0 1.8c0-1.5 1.2-2.2 2.4-2.2 1.3 0 2.1.8 2.1 2.4V17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  email: `<rect x="3" y="5" width="18" height="14" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.8 6.2 12 12.6l8.2-6.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  fallback: `<rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 9.5 6.5 12 9 14.5M15 9.5l2.5 2.5L15 14.5M13 8.5l-2 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
};

/**
 * Returns inner SVG markup (for a 24x24 viewBox) colored with `color`.
 */
export function getIconMarkup(name, color) {
  const key = String(name || '').trim().toLowerCase();
  const siKey = SIMPLE_ICON_MAP[key];
  if (siKey && simpleIcons[siKey]) {
    const icon = simpleIcons[siKey];
    return `<path d="${icon.path}" fill="${color}"/>`;
  }

  const lineSvg = LINE_ICONS[key] ?? LINE_ICONS.fallback;
  return lineSvg.replaceAll('currentColor', color);
}
