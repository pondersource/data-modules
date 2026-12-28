// SPDX-License-Identifier: MIT
// The storage format, the `text` type and the list methods come from
// remotestorage-module-documents 0.2.1 by Jorin Vogel (MIT).

const TITLE = /[^\s].{0,40}/;

/** The title that Litewrite shows: the start of the first line with text. */
export function titleOf(content) {
  return content.match(TITLE)?.[0] ?? '';
}

function isNote(value) {
  return typeof value === 'object' && value !== null && typeof value.content === 'string';
}

/** The storage key names the note. Some apps leave `id` out of the document. */
function read(key, value) {
  return isNote(value) ? {...value, id: key} : undefined;
}

// crypto.randomUUID only exists on secure origins.
function uuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = bytes[6] & 0x0f | 0x40;
  bytes[8] = bytes[8] & 0x3f | 0x80;
  const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

function noteList(client) {
  let queue = Promise.resolve();
  function inOrder(operation) {
    const result = queue.then(operation);
    queue = result.catch(() => {});
    return result;
  }

  async function store(id, note) {
    const key = String(id);
    const stored = {...note, id: key};
    await client.storeObject('text', key, stored);
    return stored;
  }

  const list = {
    /**
     * All notes, by id. `maxAge` is the one of rs.js: `false` reads only what
     * is stored on this device.
     */
    async getAll(maxAge) {
      const items = await client.getAll('', maxAge) ?? {};
      return Object.fromEntries(Object.entries(items)
        .map(([key, value]) => [key, read(key, value)])
        .filter(([, note]) => note));
    },

    async get(id, maxAge) {
      return read(id, await client.getObject(String(id), maxAge));
    },

    /** Replace the whole document. Fields that are not in `note` are lost. */
    set(id, note) {
      return inOrder(() => store(id, note));
    },

    /** Store a new note. It needs `content`; the other fields are filled in. */
    async create(fields) {
      const {id = uuid(), ...rest} = fields;
      const now = new Date();
      return list.set(id, {
        title: titleOf(rest.content),
        lastEdited: now.getTime(),
        created: now.toISOString(),
        ...rest
      });
    },

    /**
     * Change some fields and keep all others, including the ones that only
     * another app knows about.
     */
    update(id, changes) {
      return inOrder(async () => {
        const current = await list.get(id, false);
        if (!current) throw new Error('This note no longer exists.');
        const edited = 'content' in changes && changes.content !== current.content;
        return store(id, {
          ...current,
          ...(edited && {title: titleOf(changes.content), lastEdited: Date.now()}),
          ...changes
        });
      });
    },

    remove(id) {
      return inOrder(() => client.remove(String(id)));
    },

    /**
     * Report changes to notes. Other documents under the same folder, such as
     * the saved searches of Notes Together, are left out.
     */
    on(type, callback) {
      if (type !== 'change') throw new Error('Unknown event: ' + type);
      client.on('change', event => {
        const id = event.relativePath;
        if (id.includes('/')) return;
        const oldValue = read(id, event.oldValue);
        const newValue = read(id, event.newValue);
        if (!oldValue && !newValue) return;
        callback({
          id,
          origin: event.origin,
          oldValue,
          newValue,
          lastCommonValue: read(id, event.lastCommonValue)
        });
      });
    }
  };
  return list;
}

/** Web pages of shared notes, at the paths Litewrite has always used. */
function publicPages(client) {
  return {
    async addRaw(contentType, data) {
      const path = 'shared/' + uuid();
      await client.storeFile(contentType, path, data);
      return client.getItemURL(path);
    },
    setRaw(id, contentType, data) {
      return client.storeFile(contentType, 'shared/' + id, data);
    },
    remove(path) {
      return client.remove(path);
    }
  };
}

export const Notes = {
  name: 'documents',
  builder(privateClient, publicClient) {
    privateClient.declareType('text', {
      type: 'object',
      properties: {
        id: {type: 'string'},
        title: {type: 'string'},
        content: {type: 'string'},
        lastEdited: {type: 'integer'},
        created: {type: 'string', format: 'date-time'},
        mimeType: {type: 'string'}
      },
      required: ['title', 'content', 'lastEdited']
    });
    return {
      exports: {
        notes: noteList(privateClient.scope('notes/')),
        publicPages: publicPages(publicClient.scope('notes/'))
      }
    };
  }
};
