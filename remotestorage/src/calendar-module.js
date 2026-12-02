// SPDX-License-Identifier: MIT
import {nativeSolidView} from './native-solid.js';
import {calendarModule,calendarRDF} from './calendar.js';
/** Canonical JSON events plus lossless explicit RDF, Atomic and iCalendar codecs. */
export const Calendar = {name:'calendar',builder(client){
  const api=calendarModule(client);
  api.nativeSolid=context=>nativeSolidView(context,api,calendarRDF,mode=>client.storage?.access?client.storage.access.checkPermission('calendar',mode):true);
  return {exports:api};
}};
