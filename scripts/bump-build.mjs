import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgPath = path.resolve(__dirname, '../package.json');

const raw = fs.readFileSync(pkgPath, 'utf-8');
const pkg = JSON.parse(raw);

const current = typeof pkg.buildNumber === 'number' ? pkg.buildNumber : 0;
pkg.buildNumber = current + 1;

fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');
console.log(`Bumped buildNumber: ${current} -> ${pkg.buildNumber}`);
