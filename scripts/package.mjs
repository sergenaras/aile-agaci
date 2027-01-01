import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(__dirname);
const DIST = path.join(ROOT, 'dist');
const RELEASE = path.join(ROOT, 'release');
const STAGE = path.join(RELEASE, 'aile-agaci');

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('dist/index.html bulunamadı. Önce `npm run build` çalıştırın.');
  process.exit(1);
}

fs.rmSync(RELEASE, { recursive: true, force: true });
fs.mkdirSync(STAGE, { recursive: true });

// 1. Build standalone single-file HTML (release/aile-agaci.html)
let html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');

const cssMatch = html.match(/<link[^>]+href="([^"]+\.css)"[^>]*>/);
if (cssMatch) {
  const relCss = cssMatch[1].replace(/^\/+/, '');
  const cssContent = fs.readFileSync(path.join(DIST, relCss), 'utf8');
  html = html.replace(cssMatch[0], () => `<style>\n${cssContent}\n</style>`);
}

const jsMatch = html.match(/<script[^>]+src="([^"]+\.js)"[^>]*><\/script>/);
if (jsMatch) {
  const relJs = jsMatch[1].replace(/^\/+/, '');
  const jsContent = fs.readFileSync(path.join(DIST, relJs), 'utf8');
  html = html.replace(
    jsMatch[0],
    () => `<script type="module">\n${jsContent}\n</script>`,
  );
}

const singleHtmlPath = path.join(RELEASE, 'aile-agaci.html');
fs.writeFileSync(singleHtmlPath, html, 'utf8');

// 2. Build portable cross-platform zip (release/aile-agaci-portable.zip)
const filesToCopy = [
  'server.mjs',
  'package.json',
  'start.command',
  'start.bat',
  'start.sh',
  'README.md',
  'LICENSE',
];

fs.cpSync(DIST, path.join(STAGE, 'dist'), { recursive: true });
for (const file of filesToCopy) {
  const src = path.join(ROOT, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(STAGE, file));
  }
}

for (const sh of ['start.command', 'start.sh']) {
  const target = path.join(STAGE, sh);
  if (fs.existsSync(target)) fs.chmodSync(target, 0o755);
}

const zipPath = path.join(RELEASE, 'aile-agaci-portable.zip');
if (process.platform === 'win32') {
  execSync(
    `powershell -NoProfile -Command "Compress-Archive -Path '${STAGE}' -DestinationPath '${zipPath}' -Force"`,
    { stdio: 'inherit' },
  );
} else {
  execSync(`cd "${RELEASE}" && zip -rq "aile-agaci-portable.zip" "aile-agaci"`, {
    stdio: 'inherit',
  });
}

fs.rmSync(STAGE, { recursive: true, force: true });

console.log('Paketler oluşturuldu:');
console.log(`- ${singleHtmlPath}`);
console.log(`- ${zipPath}`);
