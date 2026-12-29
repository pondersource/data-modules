// SPDX-License-Identifier: MIT
import {definitions, plainTrees} from './definitions.js';
import {readable, written} from './shapes.js';
import {shapeTrees, toJSONLD, toSHACL, toShEx, toTurtle} from './syntax.js';

/** All files that are made from the definitions: {path: text}. */
export function generate() {
  const files = {};
  for (const definition of definitions) {
    const {file, shacl} = definition;
    // An own file for the readable shape, so that LDO does not mix the two.
    files['shex/' + file + '.shex'] = toShEx(written(definition), file);
    files['.for-ldo/' + file + '.shex'] = toShEx(written(definition), file, {forLdo: true});
    if (!shacl) files['shacl/' + file + '.ttl'] = toSHACL(written(definition), file);
    if (definition.readable === false) continue;
    files['shex/readable/' + file + '.shex'] = toShEx(readable(definition), 'readable/' + file);
    files['shacl/readable/' + file + '.ttl'] = toSHACL(readable(definition), 'readable/' + file, {seeAlso: shacl});
  }
  for (const [name, quads] of Object.entries(shapeTrees(definitions, plainTrees))) {
    files['trees/' + name + '.jsonld'] = toJSONLD(quads);
    files['trees/' + name + '.ttl'] = toTurtle(quads);
  }
  return files;
}
