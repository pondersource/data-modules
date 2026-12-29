import { BOOKMARK, DCTERMS, FOAF, RDFS } from "@inrupt/vocab-common-rdf";
import { TypeIndexHelper } from "@rezasoltani/solid-typeindex-support";
import { Attributes, EngineUpdates, FieldType, ModelKey } from "soukai";
import {
  SolidModel,
  defineSolidModelSchema
} from "soukai-solid";
import {
  GetInstanceArgs, ISoukaiDocumentBase,
  urlParentDirectory
} from "soukai-solid-utils";
import { __Bookmark, __DC_UPDATED, __crdt_createdAt, __crdt_updatedAt } from "../constants";
import { isValidUrl } from "../utils";


/**
 * Interface for the required fields to create a new Bookmark instance.
 */
export type ICreateBookmark = {
  title: string;
  /** One tag, for apps that support only one. See `tags`. */
  topic?: string;
  /** All tags, in no particular order. A web address is stored as a link. */
  tags?: string[];
  link: string;
  creator?: string;
};

/**
 * Interface for the shape of a bookmark object that can be updated.
 * Contains title, topic, tags, link, and creator fields.
 */
export type IUpdateBookmark = {
  title: string;
  /** One tag, for apps that support only one. See `tags`. */
  topic?: string;
  /** All tags, in no particular order. A web address is stored as a link. */
  tags?: string[];
  link: string;
  creator?: string;
};

/**
 * Interface for a Bookmark object that extends ISoukaiDocumentBase
 * and includes the required fields to create a new Bookmark instance
 * from ICreateBookmark.
 */
export type IBookmark = ISoukaiDocumentBase & ICreateBookmark & {
  created?: string;
  updated?: string;
};

/**
 * Defines the Solid Model schema for Bookmarks.
 * Includes fields for tags, label, link, createdAt, and updatedAt.
 * Sets the rdf contexts and rdfs classes.
 */

export const BookmarkSchema = defineSolidModelSchema({
  rdfContexts: {
    "bk": BOOKMARK.NAMESPACE,
    "rdfs": RDFS.NAMESPACE,
    "dcterms": DCTERMS.NAMESPACE,
    "foaf": FOAF.NAMESPACE,
  },

  rdfsClasses: [BOOKMARK.Bookmark],

  timestamps: false,

  fields: {
    title: {
      required: true,
      type: FieldType.String,
      rdfProperty: DCTERMS.title,
      rdfPropertyAliases: [RDFS.label],
    },
    link: {
      required: true,
      type: FieldType.Key,
      rdfProperty: BOOKMARK.recalls,
    },
    // Links are a ModelKey and texts are a string, so that both keep their kind.
    tags: {
      type: FieldType.Array,
      items: FieldType.Any,
      rdfProperty: BOOKMARK.hasTopic,
    },
    creator: {
      type: FieldType.Key,
      rdfProperty: DCTERMS.creator,
      rdfPropertyAliases: [FOAF.maker],
    },
    created: {
      type: FieldType.Date,
      rdfProperty: DCTERMS.created,
      rdfPropertyAliases: [__crdt_createdAt],
    },
    updated: {
      type: FieldType.Date,
      rdfProperty: __DC_UPDATED,
      rdfPropertyAliases: [__crdt_updatedAt],
    },
  },
});

/**
 * Exports the Bookmark class which extends the BookmarkSchema interface.
 * This allows creating Bookmark instances with the required fields defined in BookmarkSchema.
 */
export class Bookmark extends BookmarkSchema {
  /** The first of `tags`. Setting another one replaces only that tag. */
  declare topic?: string;
  declare tags: string[];

  protected initializeAttributes(attributes: Attributes, exists: boolean): void {
    const { topic, tags, ...rest } = attributes;
    const values = [tags ?? topic ?? []].flat();
    super.initializeAttributes({ ...rest, tags: exists ? values : toTagValues(values) }, exists);
  }

  /** Links first, then texts, each in alphabetical order, because RDF keeps no order. */
  getTagsAttribute(): string[] {
    const values = this.tagValues();
    const isLink = (value: unknown) => value instanceof ModelKey;
    return [...new Set([
      ...values.filter(isLink).map(String).sort(),
      ...values.filter(value => !isLink(value)).map(String).sort(),
    ])];
  }

  setTagsAttribute(tags?: unknown[]): void {
    this.setAttributeValue("tags", toTagValues(tags ?? [], this.tagValues()));
  }

  getTopicAttribute(): string | undefined {
    return this.getTagsAttribute()[0];
  }

  setTopicAttribute(topic?: string): void {
    const tags = this.getTagsAttribute();
    if (topic && !tags.includes(String(topic))) this.setTagsAttribute([topic, ...tags.slice(1)]);
  }

  /**
   * Soukai refuses to update a list that holds both links and texts. As separate
   * updates it accepts them: it then removes the old tags and writes all new ones.
   */
  protected getDirtyEngineDocumentUpdates(ignoreRelations?: boolean): EngineUpdates {
    const updates = super.getDirtyEngineDocumentUpdates(ignoreRelations) as any;
    const graph = updates["@graph"];
    const split = (graph.$apply ?? [graph]).flatMap((operation: any) => {
      const { $where, $update } = operation.$updateItems ?? {};
      const field = Object.keys($update ?? {}).find(name => Array.isArray($update[name]) &&
        new Set($update[name].map((value: unknown) => typeof value)).size > 1);
      if (!field) return [operation];
      const { [field]: values, ...rest } = $update;
      return [
        ...(Object.keys(rest).length ? [{ $updateItems: { $where, $update: rest } }] : []),
        ...values.map((value: unknown) => ({ $updateItems: { $where, $update: { [field]: value } } })),
      ];
    });
    return { "@graph": { $apply: split } } as EngineUpdates;
  }

  private tagValues(): unknown[] {
    return this.getAttributes().tags ?? [];
  }
}

/** Stored tags stay as they are. A new one that is a web address becomes a link. */
function toTagValues(tags: unknown[], stored: unknown[] = []): unknown[] {
  if (!Array.isArray(tags) || tags.some(tag => !(tag instanceof ModelKey) && (typeof tag !== "string" || !tag.trim())))
    throw new Error("tags must be a list of texts");

  return [...new Set(tags.map(String))].map(tag =>
    stored.find(value => String(value) === tag) ?? (isWebAddress(tag) ? new ModelKey(tag) : tag));
}

const isWebAddress = (tag: string) =>
  /^https?:\/\/[^\s<>"{}|\\^`]+$/i.test(tag) && isValidUrl(tag);

/**
 * BookmarkFactory class that provides factory methods for creating and managing Bookmark instances.
 */
export class BookmarkFactory {
  private static instance: BookmarkFactory;

  private constructor(
    private containerUrls: string[] = [],
    // private instancesUrls: string[] = []
  ) { }


  /**
   * Gets an instance of the BookmarkFactory class, which provides methods
   * for creating and managing Bookmark instances.
   *
   * Checks if an instance already exists and returns it. If not, it creates
   * a new instance by:
   *
   * @param webId - The webId of the user.
   * @param fetch - The fetch function to use for requests.
   * @param isPrivate - Whether the user's type index is private or public.
   * @param defaultContainerUrl - The default container url to use if none exist.
   * @returns a Promise resolving to the BookmarkFactory instance.
  */
  public static async getInstance(
    args?: GetInstanceArgs,
    defaultContainerUrl?: string
  ): Promise<BookmarkFactory> {
    if (!BookmarkFactory.instance) {

      const { instanceContainers, instances } = await TypeIndexHelper.getFromTypeIndex(args?.webId!, __Bookmark, fetch, true)

      if (!!instances.length || !!instanceContainers.length) {
        const instanceParents = instances.map(x => urlParentDirectory(x)) as string[]

        const _containers = [...new Set([...instanceContainers, ...instanceParents])]

        BookmarkFactory.instance = new BookmarkFactory(_containers/*, []*/);
      } else {
        const podToUse = args?.webId.split("profile")[0];

        const baseURL = podToUse ? podToUse : args?.webId?.split("/profile")[0]

        defaultContainerUrl = `${baseURL}${defaultContainerUrl ?? "bookmarks/"}`;

        await TypeIndexHelper.registerInTypeIndex(args?.webId!, "bookmarks_registry", Bookmark.rdfsClasses[0], fetch, defaultContainerUrl, true, true)

        BookmarkFactory.instance = new BookmarkFactory([defaultContainerUrl]/*, []*/);
      }
    }
    return BookmarkFactory.instance;
  }

  /**
   * Retrieves all Bookmark instances from the configured containerUrls and instancesUrls.
   *
   * Makes a request to each configured containerUrl and instancesUrl to get all Bookmark instances.
   * Combines and flattens the results into a single array.
   *
   * Returns the array of Bookmark instances.
   */
  async getAll() {
    const containerPromises = this.containerUrls.map((c) =>
      Bookmark.from(c).all()
    );

    const allPromise = Promise.all([
      ...containerPromises,
    ]);

    try {
      const values = (await allPromise).flat();
      return values;
    } catch (error) {
      console.log(error);
      return [] as (Bookmark & SolidModel)[];
    }
  }

  /**
   * Retrieves a Bookmark instance by its url.
   *
   * @param url - The url of the Bookmark to retrieve.
   * @returns The Bookmark instance if found, otherwise throws error.
   */
  async get(url: string) {
    try {
      return await Bookmark.findOrFail(url);
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Creates a new Bookmark instance with the given payload.
   * Generates a UUID for the id, sets the url to the first configured containerUrl + id,
   * and saves the new Bookmark instance.
   *
   * @param payload - The data for the new Bookmark.
   * @returns The saved Bookmark instance .
   */
  async create(payload: ICreateBookmark) {
    const { link, creator } = payload;
    if (!isValidUrl(link)) throw new Error("link is not a valid URL");
    if (creator && !isValidUrl(creator)) throw new Error("creator is not a valid URL");

    const bookmark = new Bookmark({
      ...payload,
      created: new Date(),
      updated: new Date(),
    });
    try {
      return await bookmark.save(this.containerUrls[0]);
    } catch (error) {
      console.log(error);
      return undefined;
    }
  }

  /**
   * Updates an existing Bookmark instance identified by its url.
   *
   * @param url - The url of the Bookmark to update.
   * @param payload - The data to update the Bookmark with.
   * @returns The updated Bookmark instance if successful, otherwise undefined.
   */
  async update(url: string, payload: IBookmark) {
    const { link, creator } = payload;
    if (!isValidUrl(link)) throw new Error("link is not a valid URL");
    if (creator && !isValidUrl(creator)) throw new Error("creator is not a valid URL");

    try {
      const res = await Bookmark.findOrFail(url);
      const { topic, tags, ...rest } = payload;
      // An app that knows only `topic` may pass back the `tags` that it read.
      const newTags = tags && new Set(tags.map(String));
      const hasNewTags = newTags && (newTags.size !== res.tags.length || res.tags.some(tag => !newTags.has(tag)));
      return await res.update({
        ...rest,
        ...(hasNewTags ? { tags } : topic ? { topic } : {}),
        updated: new Date(),
      });
    } catch (error) {
      console.log(error);
      return undefined;
    }
  }

  /**
   * Removes a Bookmark instance identified by its url.
   *
   * @param url - The url of the Bookmark to remove.
   * @returns A Promise resolving to the deleted Bookmark instance if successful, otherwise undefined.
   */
  async remove(url: string) {
    try {
      const res = await Bookmark.findOrFail(url);
      return await res.delete();
    } catch (error) {
      console.error(error);
      return undefined;
    }
  }
}