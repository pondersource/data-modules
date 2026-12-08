// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {build} from 'esbuild';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const domains={calendar:'Calendar',recipes:'Recipes',movies:'Movies',flashcards:'Flashcards'};
async function bundle(specifier,name) {
  const result=await build({
    stdin:{contents:`import { ${name} } from '${specifier}'; globalThis.selectedModule = ${name};`,resolveDir:root},
    platform:'browser',format:'esm',target:'es2020',bundle:true,minify:true,
    treeShaking:true,metafile:true,write:false,logLevel:'silent'
  });
  const output=result.outputFiles[0].contents;
  const inputs=Object.entries(Object.values(result.metafile.outputs)[0].inputs)
    .filter(([,info])=>info.bytesInOutput>0).map(([path])=>path.replaceAll('\\','/'));
  return {bytes:output.length,gzip:gzipSync(output).length,inputs};
}
for(const [domain,name] of Object.entries(domains)) {
  test(`${name}: isolated browser bundle`,async()=>{
    const direct=await bundle('@pondersource/data-modules/'+domain,name);
    const barrel=await bundle('@pondersource/data-modules',name);
    for(const other of Object.keys(domains).filter(d=>d!==domain)) {
      for(const result of [direct,barrel]) {
        assert.ok(!result.inputs.some(path=>path.endsWith('/'+other+'-module.js')||path.endsWith('/'+other+'.js')||path.endsWith('/'+other+'.ts')), `Unexpected ${other} implementation in ${domain} bundle`);
      }
    }
    console.log(JSON.stringify({domain,direct:{bytes:direct.bytes,gzip:direct.gzip},barrel:{bytes:barrel.bytes,gzip:barrel.gzip}}));
    // Allow minor output differences, not an entire unrelated dependency graph.
    assert.ok(barrel.gzip<=direct.gzip*1.05+1024,'Root import adds substantial bundle overhead');
  });
}
