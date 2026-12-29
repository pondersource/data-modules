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
  shape: "https://pondersource.com/ns/shapes/shex/issue.shex#Issue",
  context: issueContext,
};
