// SPDX-License-Identifier: MIT
/**
 * Contacts as vCard data on Solid, LWS and NextGraph. In a Solid Pod they are in
 * the address books of SolidOS. The others have no address books, so there each
 * contact is a document of its own. Atomic has no published type for this yet.
 */
import {openNative} from '../../../native/src/index.js';
import {fieldsCodec} from '../../../native/src/fields.js';
import {addressBooks} from './address-books.js';

const VCARD = 'http://www.w3.org/2006/vcard/ns#';
const field = (name, options) => ({predicates: [VCARD + name], ...options});
const values = (name, scheme) => field(name, {items: {fields: {value: field('value', {scheme})}}});
/** SolidOS keeps a WebID among the web pages of a contact, as a text. Its own comments write the class as `WebId`. */
const webIds = field('url', {items: {type: [VCARD + 'WebID', VCARD + 'WebId'], fields: {value: field('value')}}});

function checkContact(contact) {
  if (typeof contact.name !== 'string' || !contact.name.trim()) throw Error('A contact needs a name');
  for (const name of ['emails', 'phoneNumbers', 'webIds']) {
    const list = contact[name] ?? [];
    if (!Array.isArray(list) || list.some(item => typeof item?.value !== 'string' || !item.value.trim())) {
      throw Error('The ' + name + ' must be a list of {value}');
    }
  }
  return contact;
}

export function contactRdfCodec(N3) {
  const codec = fieldsCodec({
    types: [VCARD + 'Individual'],
    fields: {
      name: field('fn'),
      emails: values('hasEmail', 'mailto:'),
      phoneNumbers: values('hasTelephone', 'tel:'),
      webIds,
      organization: field('organization-name'),
      role: field('role'),
      note: field('note')
    },
    check: checkContact
  }, N3);
  return {
    ...codec,
    fragment: '#this',
    describesDocument: true,
    read: (text, options) => codec.read(text, options).map(({id, record, error}) =>
      error ? {id, error} : {id, record: {...record, emails: record.emails || [], phoneNumbers: record.phoneNumbers || [], webIds: record.webIds || []}})
  };
}

/** See `native/README.md` for `connection`. */
export function createNativeContacts(N3) {
  const type = {rdf: contactRdfCodec(N3), folder: 'contacts/', solid: addressBooks};
  return (connection, {permission} = {}) => openNative(connection, type, {N3, permission});
}
