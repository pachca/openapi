import { readFileSync } from 'node:fs';
import * as analyzer from './analyzer.js';
import type { ResultCheck } from './errors.js';

const names: string[] | ResultCheck = JSON.parse(readFileSync(0, 'utf8'));
const dir = process.cwd();
process.stdout.write(JSON.stringify(typeof names === 'string' ? analyzer[names](dir) : analyzer.exportedErrors(dir, names)));
