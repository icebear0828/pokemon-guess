/**
 * Self-hosted fonts (设计规范 · 布局与无障碍 §05). Never Google Fonts: the site has
 * to load in mainland China without a proxy.
 *
 * The two CJK families are variable fonts cut by unicode-range into about a hundred
 * slices each: a page downloads only the slices holding characters it shows, and one
 * slice serves every weight. The two Latin families load their latin subset only;
 * vite-plugins/fontAssets.ts preloads their 400 cuts.
 */
import '@fontsource-variable/noto-serif-sc/wght.css';
import '@fontsource-variable/noto-sans-sc/wght.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
