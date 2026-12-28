# Movies

[`vanilla`](./vanilla) reads the movies of Media Kraken from a Solid Pod.

## Movies in the backend's own format

[`native.js`](./native.js) creates, changes and deletes movies on Solid, LWS and
NextGraph, as schema.org data in the shape that Media Kraken uses. In the
remoteStorage.js module it is `rs.movies.native(connection)`. See
[`native/README.md`](../native/README.md) for `connection`.

```js
const movies = rs.movies.native(connection);
const id = await movies.create({name: 'Ran', published: '1985-06-01'});
const {watched} = await movies.get(id);
await movies.update(id, {watched: [...watched, {startTime: now, endTime: now}]});
```

A movie has `name`, `description`, `published` (a day), `image`, `sameAs` (pages
about the movie), `watched`, `createdAt` and `updatedAt`.

- `watched` has one item for each time: `{id, startTime, endTime, createdAt}`.
  Add an item without an `id`, change one, or leave one out to remove it. An item
  without a time also means that the movie was watched.
- Each item is a `schema:WatchAction` in the document of the movie, which is where
  Media Kraken looks for it. One in another document is not read.
- A movie for which another app keeps an edit history is read, not changed.
- Series, seasons and episodes are not covered.
- Atomic has no published type for movies yet, so `native` refuses there.
- Existing data is not moved or copied.
