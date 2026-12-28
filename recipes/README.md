# Recipes

The recipes module reads records from Solid documents written by
[Umai](https://github.com/pondersource/umai). The fixture comes from the
[Umai browser tests](https://github.com/NoelDeMartin/umai/blob/c689e6255f1b7e653d18f95faf3c3ffc28a538aa/cypress/fixtures/recipes/ramen.ttl).

| Recipe record field | Solid RDF |
| --- | --- |
| title | schema:name |
| ingredients | schema:recipeIngredient literals |
| instructions | schema:recipeInstructions literals or linked steps with schema:text and schema:position |
| yield | schema:recipeYield |
| prepTime, cookTime, totalTime | Corresponding Schema.org properties |

`parseRecipes(turtle, documentUrl)` works offline. `readRecipes(documentUrl, session.fetch)`
loads a known Solid document. Both return entries with a backend-neutral
`recipe` and the Solid identifier separately. The order of RDF ingredient
literals is source order and may vary if a server reserializes the graph.
Instruction steps with explicit positions take precedence over unnumbered steps.

`parseRecipes` and `readRecipes` only read. Umai's edit path also maintains Soukai history
and linked resources. Direct RDF writes need to preserve that behavior.
Cookbook discovery is handled by the app. This package is private during
development.

[Recipe Boss](https://gitlab.com/bhdouglass/recipe-boss) is the remoteStorage
counterpart to validate against. Its `recipes` scope is known. A persisted
fixture is still needed before adding an adapter or claiming field parity.

## Recipes in the backend's own format

[`native.js`](./native.js) creates, changes and deletes recipes on Solid, LWS and
NextGraph, in the RDF above. In the remoteStorage.js module it is
`rs.recipes.native(connection)`. See [`native/README.md`](../native/README.md)
for `connection`. Records also have `description`, `image`, `createdAt` and
`updatedAt`.

- Each instruction is a `schema:HowToStep` with a position. A step whose text
  stays the same keeps what other apps wrote about it.
- RDF does not keep the order of ingredients.
- A recipe for which Umai keeps an edit history is read, not changed.
- Atomic has no published type for recipes yet, so `native` refuses there.
- Existing data is not moved or copied.
