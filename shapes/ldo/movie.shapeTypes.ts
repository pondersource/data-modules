import type { ShapeType } from "@ldo/ldo";
import { movieSchema } from "./movie.schema";
import { movieContext } from "./movie.context";
import type { Movie, WatchAction } from "./movie.typings";

/**
 * =============================================================================
 * LDO ShapeTypes movie
 * =============================================================================
 */

/**
 * Movie ShapeType
 */
export const MovieShapeType: ShapeType<Movie> = {
  schema: movieSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/movie.shex#Movie",
  context: movieContext,
};

/**
 * WatchAction ShapeType
 */
export const WatchActionShapeType: ShapeType<WatchAction> = {
  schema: movieSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/movie.shex#WatchAction",
  context: movieContext,
};
