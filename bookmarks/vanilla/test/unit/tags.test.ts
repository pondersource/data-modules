import { Bookmark } from "../../src/modules/Bookmark";

// n3 comes with solid-client, but without types.
const { Parser } = require("n3");

const document = "https://pod.example/bookmarks/index.ttl";
const url = `${document}#it`;
const link = "https://example.org/topics/reading";
const payload = { title: "Tagged", link: "https://example.org/" };
const stored = `
    @prefix bk: <http://www.w3.org/2002/01/bookmark#> .
    @prefix dct: <http://purl.org/dc/terms/> .
    <${url}> a bk:Bookmark ; dct:title "Tagged" ; bk:recalls <https://example.org/> ;
        bk:hasTopic "news", "lezen"@nl, <${link}> .`;

/** A Pod with one document, which records what is sent to it. */
function pod(turtle: string) {
    const sent: string[] = [];
    const fetch = jest.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method && init.method !== "GET") sent.push(String(init.body));
        const response = new Response(init?.method === "PATCH" ? null : turtle,
            { status: init?.method === "PATCH" ? 204 : 200, headers: { "Content-Type": "text/turtle" } });
        Object.defineProperty(response, "url", { value: document });
        return response;
    }) as unknown as typeof globalThis.fetch;
    /** The tags that a change adds and removes in the document. */
    const tags = (verb: "INSERT" | "DELETE") => {
        const block = sent.join().match(new RegExp(`${verb} DATA \\{([^}]*)\\}`))?.[1] ?? "";
        const statements: any[] = new Parser().parse(block);
        return statements.filter(({ predicate }) => predicate.value.endsWith("#hasTopic"))
            .map(({ object }) => object.termType === "Literal" ? object.id : `<${object.value}>`).sort();
    };
    return { fetch, sent, tags };
}

const create = (fetch: typeof globalThis.fetch, change: object) => {
    jest.spyOn(Bookmark, "getAllBookmarkDocUrls").mockResolvedValue([document]);
    return Bookmark.create({ ...payload, ...change }, fetch, "https://pod.example/profile/card#me");
};

afterEach(() => jest.restoreAllMocks());

describe("tags", () => {
    it("reads all tags, and always the same one as topic", async () => {
        const bookmark = await Bookmark.get(url, pod(stored).fetch);
        expect(bookmark).toMatchObject({ topic: link, tags: [link, "lezen", "news"] });
    });

    it("leaves both fields out when there are no tags", async () => {
        const bookmark = await Bookmark.get(url, pod(stored.replace(/;\s*bk:hasTopic[^;]*\.$/, ".")).fetch);
        expect(bookmark?.title).toBe("Tagged");
        expect(bookmark).not.toHaveProperty("tags");
        expect(bookmark).not.toHaveProperty("topic");
    });

    it("creates a bookmark with several tags, with only a web address as a link", async () => {
        const { fetch, tags } = pod("");
        await create(fetch, { tags: ["news", "project:x", link, "news"] });
        expect(tags("INSERT")).toEqual(['"news"', '"project:x"', `<${link}>`]);
    });

    it("creates a bookmark with one topic", async () => {
        const { fetch, tags } = pod("");
        await create(fetch, { topic: "news" });
        expect(tags("INSERT")).toEqual(['"news"']);
    });

    it("refuses an empty tag", async () => {
        const { fetch, sent } = pod(stored);
        await expect(create(fetch, { tags: ["news", " "] })).rejects.toThrow("tags must be a list of texts");
        await expect(Bookmark.update(url, { ...payload, tags: [""] }, fetch)).rejects.toThrow("tags must be a list of texts");
        expect(sent).toEqual([]);
    });

    it.each([
        ["keeps them when none are given", {}, [], []],
        ["keeps them when the shown topic comes back", { topic: link }, [], []],
        ["keeps them when topic is another existing tag", { topic: "news" }, [], []],
        ["keeps them when the same tags come back in another order", { tags: ["news", link, "lezen"] }, [], []],
        ["changes only the tags that differ", { tags: ["lezen", link, "new"] }, ['"new"'], ['"news"']],
        ["removes all with an empty list", { tags: [] }, [], ['"lezen"@nl', '"news"', `<${link}>`]],
        ["replaces only the shown tag when topic changes", { topic: "changed" }, ['"changed"'], [`<${link}>`]],
        ["does so too when the tags that were read come back", { topic: "changed", tags: [link, "lezen", "news"] }, ['"changed"'], [`<${link}>`]],
        ["lets new tags win over an old topic", { topic: link, tags: ["news"] }, [], ['"lezen"@nl', `<${link}>`]],
    ])("update %s", async (_name, change, inserted, deleted) => {
        const { fetch, tags } = pod(stored);
        await Bookmark.update(url, { ...payload, ...change }, fetch);
        expect(tags("INSERT")).toEqual(inserted);
        expect(tags("DELETE")).toEqual(deleted);
    });
});
