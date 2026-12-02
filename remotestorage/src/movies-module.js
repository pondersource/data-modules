// SPDX-License-Identifier: MIT
import {dataModule} from './data-module.js';
import {parseMovies} from './movies.ts';
export {parseMovies};
export const Movies = /* @__PURE__ */ dataModule('movies',['https://schema.org/Movie','https://schema.org/WatchAction'],{parseMovies});
