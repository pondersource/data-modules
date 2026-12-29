import type { ShapeType } from "@ldo/ldo";
import { chatMessageSchema } from "./chat-message.schema";
import { chatMessageContext } from "./chat-message.context";
import type { ChatMessage } from "./chat-message.typings";

/**
 * =============================================================================
 * LDO ShapeTypes chat-message
 * =============================================================================
 */

/**
 * ChatMessage ShapeType
 */
export const ChatMessageShapeType: ShapeType<ChatMessage> = {
  schema: chatMessageSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/chat-message.shex#ChatMessage",
  context: chatMessageContext,
};
