import { updateBookmark } from "./updateBookmark";
import { graph, lit, st, sym } from "rdflib";
import { bookm, dct, xsd } from "../namespaces";

describe(updateBookmark.name, () => {
  it("inserts the new title to the document", () => {
    const store = graph();
    const result = updateBookmark(
      store,
      sym("https://pod.example/bookmark#it"),
      "new title",
    );
    expect(result.insertions).toContainEqual(
      st(
        sym("https://pod.example/bookmark#it"),
        dct("title"),
        lit("new title"),
        sym("https://pod.example/bookmark"),
      ),
    );
  });

  it("inserts the new url to the document", () => {
    const store = graph();
    const result = updateBookmark(
      store,
      sym("https://pod.example/bookmark#it"),
      undefined,
      "https://new.url.test",
    );
    expect(result.insertions).toContainEqual(
      st(
        sym("https://pod.example/bookmark#it"),
        bookm("recalls"),
        sym("https://new.url.test"),
        sym("https://pod.example/bookmark"),
      ),
    );
  });

  it("deletes the old title from the document", () => {
    const store = graph();
    store.add(
      sym("https://pod.example/bookmark#it"),
      bookm("recalls"),
      sym("https://old.url.test"),
      sym("https://pod.example/bookmark"),
    );
    const result = updateBookmark(
      store,
      sym("https://pod.example/bookmark#it"),
      "new title",
    );
    expect(result.deletions).toContainEqual(
      st(
        sym("https://pod.example/bookmark#it"),
        bookm("recalls"),
        sym("https://old.url.test"),
        sym("https://pod.example/bookmark"),
      ),
    );
  });

  it("deletes the old url from the document", () => {
    const store = graph();
    store.add(
      sym("https://pod.example/bookmark#it"),
      dct("title"),
      lit("old title"),
      sym("https://pod.example/bookmark"),
    );
    const result = updateBookmark(
      store,
      sym("https://pod.example/bookmark#it"),
      "new title",
    );
    expect(result.deletions).toContainEqual(
      st(
        sym("https://pod.example/bookmark#it"),
        dct("title"),
        lit("old title"),
        sym("https://pod.example/bookmark"),
      ),
    );
  });

  describe("tags", () => {
    const bookmark = sym("https://pod.example/bookmark#it");
    const tag = (value: ReturnType<typeof sym> | ReturnType<typeof lit>) =>
      st(bookmark, bookm("hasTopic"), value, bookmark.doc());
    const changes = (newTags?: string[]) => {
      const store = graph();
      store.addAll([
        tag(lit("news")),
        tag(lit("lezen", "nl")),
        tag(sym("https://example.org/reading")),
      ]);
      const result = updateBookmark(store, bookmark, "title", "x:y", newTags);
      const only = (statements: typeof result.insertions) =>
        statements.filter((it) => it.predicate.equals(bookm("hasTopic")));
      return [only(result.insertions), only(result.deletions)];
    };

    it("keeps the tags when no new ones are given", () => {
      expect(changes()).toEqual([[], []]);
    });

    it("changes only the tags that differ", () => {
      expect(
        changes(["lezen", "https://example.org/reading", "project:x"]),
      ).toEqual([[tag(lit("project:x"))], [tag(lit("news"))]]);
    });

    it("removes all tags with an empty list", () => {
      const [insertions, deletions] = changes([]);
      expect(insertions).toEqual([]);
      expect(deletions).toHaveLength(3);
    });
  });

  it("adds a modification date", () => {
    const now = new Date("2024-01-02T03:04:05.123Z");
    jest.useFakeTimers().setSystemTime(now);
    const store = graph();
    const result = updateBookmark(
      store,
      sym("https://pod.example/bookmark#it"),
    );
    expect(result.insertions).toContainEqual(
      st(
        sym("https://pod.example/bookmark#it"),
        dct("modified"),
        lit("2024-01-02T03:04:05.123Z", undefined, xsd("dateTime")),
        sym("https://pod.example/bookmark"),
      ),
    );
  });
});
