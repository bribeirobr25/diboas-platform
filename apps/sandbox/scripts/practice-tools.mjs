/**
 * Puts the packed website calculators beside the Practice page (register `5.1165`). Runs before
 * every build and dev start; without the package's file it stops, so a page that offers a
 * calculator never ships without it.
 */
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';

const HERE = import.meta.dirname;
copyFileSync(
  join(HERE, '../../../packages/practice-tools/dist/tools.js'),
  join(HERE, '../public/practice-v20/tools.js')
);
