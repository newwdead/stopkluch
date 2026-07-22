'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(
  fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')
);
const version = manifest.version;
const releaseDir = path.join(root, 'release');
const zipName = `stopkluch-v${version}.zip`;
const zipPath = path.join(releaseDir, zipName);

const include = [
  'manifest.json',
  'README.md',
  'LICENSE',
  'icons',
  'src'
];

const excludeDirNames = new Set([
  'node_modules',
  '.git',
  'release',
  'local-docs',
  '.cursor',
  'agent-transcripts'
]);

function shouldSkip(relPosix) {
  const parts = relPosix.split('/');
  if (parts.some((p) => excludeDirNames.has(p))) return true;
  if (parts.some((p) => p.endsWith('.test.js'))) return true;
  if (relPosix === 'package.json' || relPosix === 'package-lock.json') return true;
  return false;
}

function listFiles(dir, baseRel = '') {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const abs = path.join(dir, name);
    const rel = baseRel ? `${baseRel}/${name}` : name;
    const relPosix = rel.split(path.sep).join('/');
    if (shouldSkip(relPosix)) continue;
    const st = fs.statSync(abs);
    if (st.isDirectory()) {
      out.push(...listFiles(abs, relPosix));
    } else {
      out.push(relPosix);
    }
  }
  return out;
}

fs.mkdirSync(releaseDir, { recursive: true });
if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

const files = [];
for (const entry of include) {
  const abs = path.join(root, entry);
  if (!fs.existsSync(abs)) {
    console.warn('Пропуск (нет файла):', entry);
    continue;
  }
  const st = fs.statSync(abs);
  if (st.isDirectory()) {
    files.push(...listFiles(abs, entry));
  } else if (!shouldSkip(entry)) {
    files.push(entry);
  }
}

if (files.length === 0) {
  console.error('Нет файлов для упаковки.');
  process.exit(1);
}

const staging = path.join(releaseDir, `_staging_v${version}`);
fs.rmSync(staging, { recursive: true, force: true });
fs.mkdirSync(staging, { recursive: true });

for (const rel of files) {
  const src = path.join(root, rel);
  const dest = path.join(staging, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

const psCommand = `
$ErrorActionPreference = 'Stop'
Compress-Archive -Path (Join-Path '${staging.replace(/'/g, "''")}' '*') -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force
`;

execFileSync(
  'powershell.exe',
  ['-NoProfile', '-Command', psCommand],
  { stdio: 'inherit' }
);

fs.rmSync(staging, { recursive: true, force: true });

console.log(`Готово: ${zipPath}`);
console.log(`Файлов в пакете: ${files.length}`);
