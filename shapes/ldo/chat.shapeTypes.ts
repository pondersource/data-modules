import type { ShapeType } from "@ldo/ldo";
import { chatSchema } from "./chat.schema";
import { chatContext } from "./chat.context";
import type { Chat, ChatParticipation } from "./chat.typings";

/**
 * =============================================================================
 * LDO ShapeTypes chat
 * =============================================================================
 */

/**
 * Chat ShapeType
 */
export const ChatShapeType: ShapeType<Chat> = {
  schema: chatSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/chat.shex#Chat",
  context: chatContext,
};

/**
 * ChatParticipation ShapeType
 */
export const ChatParticipationShapeType: ShapeType<ChatParticipation> = {
  schema: chatSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/chat.shex#ChatParticipation",
  context: chatContext,
};
