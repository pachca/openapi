import { readFileSync } from 'node:fs';
import { exportedErrors, unusedResults } from './analyzer.js';

const names: string[] | null = JSON.parse(readFileSync(0, 'utf8'));
const dir = process.cwd();
process.stdout.write(JSON.stringify(names ? exportedErrors(dir, names) : unusedResults(dir)));
