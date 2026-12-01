#!/usr/bin/env node
import { nodeIo } from './io.js';
import { main } from './main.js';

// Читатель вывода закрылся (`logs -f | head`): это конец работы, а не сбой
process.stdout.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code !== 'EPIPE') throw e;
  process.exit(0);
});
process.exitCode = await main(process.argv.slice(2), nodeIo());
