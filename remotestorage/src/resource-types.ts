// SPDX-License-Identifier: MIT
export type StoredResource =
  | { kind: 'container'; etag: string; triples?: string[] }
  | { kind: 'rdf'; etag: string; triples: string[] }
  | { kind: 'file'; etag: string; contentType: string; bytes: Uint8Array };
export interface ResourceStore {
  get(url: string): Promise<StoredResource | undefined>;
  /** False when the resource is no longer the `seen` version (null: absent); it is then kept. */
  set(url: string, resource: StoredResource, seen?: string | null): Promise<boolean | void>;
  delete(url: string, seen?: string | null): Promise<boolean | void>;
  urls(): Promise<string[]>;
  clear(): Promise<void>;
  exclusive<T>(work: () => Promise<T>): Promise<T>;
}
