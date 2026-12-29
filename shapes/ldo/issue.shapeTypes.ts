import type { ShapeType } from "@ldo/ldo";
import { issueSchema } from "./issue.schema";
import { issueContext } from "./issue.context";
import type { Issue } from "./issue.typings";

/**
 * =============================================================================
 * LDO ShapeTypes issue
 * =============================================================================
 */

/**
 * Issue ShapeType
 */
export const IssueShapeType: ShapeType<Issue> = {
  schema: issueSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/issue.shex#Issue",
  context: issueContext,
};
