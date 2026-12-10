// Reassembles whole files from their parts. Wholes are not committed; parts are (each < 30,000 bytes).
// Convention: <file>.<ext> is stored as directory <file>.<ext>.parts/ holding numbered parts.
// Text parts concatenate byte-for-byte. Binary parts are base64 text (manifest.json in the
// .parts directory, encoding:"base64") and are decoded then concatenated.
// Run automatically via predev/prebuild/prepreview, or manually: node tools/reassemble.mjs
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCAN = ['src', 'public'];
function findParts(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const p = join(dir, e.name);
    if (e.name.endsWith('.parts')) out.push(p); else findParts(p, out);
  }
  return out;
}
for (const scan of SCAN) {
  for (const dir of findParts(join(root, scan))) {
    const wholeName = dir.slice(0, -'.parts'.length);
    const manifestPath = join(dir, 'manifest.json');
    let whole;
    if (existsSync(manifestPath)) {
      const m = JSON.parse(readFileSync(manifestPath, 'utf8'));
      whole = Buffer.concat(m.parts.map((n) => Buffer.from(readFileSync(join(dir, n), 'utf8').trim(), 'base64')));
    } else {
      const parts = readdirSync(dir).filter((n) => /\.part\d+\./.test(n))
        .sort((a, b) => parseInt(a.match(/\.part(\d+)\./)[1], 10) - parseInt(b.match(/\.part(\d+)\./)[1], 10));
      whole = Buffer.concat(parts.map((n) => readFileSync(join(dir, n))));
    }
    if (existsSync(wholeName) && readFileSync(wholeName).equals(whole)) continue;
    mkdirSync(dirname(wholeName), { recursive: true });
    writeFileSync(wholeName, whole);
    console.log(`reassemble: wrote ${relative(root, wholeName)} (${whole.length} bytes)`);
  }
}
