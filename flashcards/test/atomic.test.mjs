// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const p = "https://atomicdata.dev/properties/";
const c = "https://atomicdata.dev/classes/";
const ns = "https://pondersource.com/ns/flashcards/";
const load = async (path) => JSON.parse(await readFile(new URL(import.meta.resolve("@solid-data-modules/flashcards/schemas/" + path)), "utf8"));

test("Atomic classes and properties have unique identities and resolved fields", async () => {
  const schema = await load("atomic.json");
  const byId = new Map(schema.map(resource => [resource["@id"], resource]));
  assert.equal(byId.size, schema.length);
  for (const name of ["Deck", "Card", "ReviewState", "Answer"]) {
    const resource = byId.get(ns + name);
    assert.deepEqual(resource[p + "isA"], [c + "Class"]);
    for (const id of [...resource[p + "requires"], ...resource[p + "recommends"]]) {
      assert.deepEqual(byId.get(id)[p + "isA"], [c + "Property"]);
    }
  }
  const mapping = await load("mapping.json");
  assert.equal(new Set(mapping.map(entry => entry.atomic)).size, mapping.length);
  for (const entry of mapping) {
    assert.equal(byId.get(entry.atomic)[p + "datatype"], "https://atomicdata.dev/datatypes/" + entry.datatype);
  }
  assert.equal(mapping.length, schema.filter(resource => resource[p + "isA"].includes(c + "Property")).length);
});
