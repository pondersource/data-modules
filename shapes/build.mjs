// SPDX-License-Identifier: MIT
import {mkdir, rm, writeFile} from 'node:fs/promises';
import {generate} from './src/generate.js';

for (const directory of ['shacl', 'shex', 'trees', '.for-ldo']) await rm(new URL(directory, import.meta.url), {recursive: true, force: true});
for (const [path, text] of Object.entries(generate())) {
  const address = new URL(path, import.meta.url);
  await mkdir(new URL('.', address), {recursive: true});
  await writeFile(address, text);
}
