import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const srcDir = path.join(root, 'src');
const distDir = path.join(root, 'dist');
const outFile = path.join(distDir, 'st-eldran-patch.js');

const files = readdirSync(srcDir)
  .filter((f) => f.endsWith('.js'))
  .sort();

if (!files.length) throw new Error('src 目录为空');

const chunks = files.map((f) => {
  const code = readFileSync(path.join(srcDir, f), 'utf8').trimEnd();
  return `\n/* ================= ${f} ================= */\n${code}\n`;
});

const banner = `/*! ST-Eldran-Patch v${pkg.version} | 艾尔德兰角色卡补丁 | built ${new Date().toISOString()} */\n`;
const bundle = `${banner}(function () {\n'use strict';\nconst VERSION = ${JSON.stringify(pkg.version)};\n${chunks.join('')}\n})();\n`;

if (!existsSync(distDir)) mkdirSync(distDir, { recursive: true });
writeFileSync(outFile, bundle, 'utf8');

execFileSync(process.execPath, ['--check', outFile], { stdio: 'inherit' });

const buf = readFileSync(outFile);
const hash = createHash('sha256').update(buf).digest('hex').slice(0, 16);
const versionJson = {
  version: pkg.version,
  buildHash: hash,
  builtAt: new Date().toISOString(),
  bundle: 'dist/st-eldran-patch.js',
};
writeFileSync(path.join(distDir, 'version.json'), JSON.stringify(versionJson, null, 2) + '\n', 'utf8');

console.log(`[st-eldran-patch] build ok -> dist/st-eldran-patch.js (${(buf.byteLength / 1024).toFixed(1)} KB, hash=${hash})`);
