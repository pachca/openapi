#!/usr/bin/env node

import { execute } from '@oclif/core';

// В канал Node пишет асинхронно, а команда выходит сразу после записи: без этого длинный ответ приходил бы обрезанным
for (const stream of [process.stdout, process.stderr]) stream._handle?.setBlocking?.(true);

await execute({ dir: import.meta.url });
