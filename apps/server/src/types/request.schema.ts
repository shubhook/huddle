import { z } from "zod";
import { clientMessageId, MAX_MESSAGE_LENGTH, messageContent } from "@huddle/protocol";

export { clientMessageId, MAX_MESSAGE_LENGTH, messageContent };

/** How long a new workspace lives before the sweep ends it. */
export const WORKSPACE_LIFETIMES = {
    "1h": 60 * 60 * 1000,
    "24h": 24 * 60 * 60 * 1000,
    "7d": 7 * 24 * 60 * 60 * 1000,
    never: null,
} as const;

export type WorkspaceLifetime = keyof typeof WORKSPACE_LIFETIMES;

export const new_workspace_schema = z.object({
    name: z
        .string()
        .trim()
        .min(1, "name is required")
        .max(80, "name must be at most 80 characters")
        .refine((value) => !/\p{Cc}/u.test(value), "name cannot contain control characters"),
    // Defaults to never so clients written before expiry existed keep their old behaviour.
    expiresIn: z.enum(["1h", "24h", "7d", "never"]).default("never"),
});

/** The expiry time for a lifetime picked now, or null for never. */
export function expiryFor(lifetime: WorkspaceLifetime, now = Date.now()): Date | null {
    const ms = WORKSPACE_LIFETIMES[lifetime];
    return ms === null ? null : new Date(now + ms);
}

export const new_channel_schema = z.object({
    name: z
        .string()
        .trim()
        .min(1, "name is required")
        .max(80, "name must be at most 80 characters")
        // Control characters can forge extra lines in logs and break layouts.
        .refine((value) => !/\p{Cc}/u.test(value), "name cannot contain control characters")
});

export const message_schema = z.object({
    content: messageContent,
    clientMessageId: clientMessageId.optional()
});

export const mark_read_schema = z.object({
    messageId: z.string().min(1).max(64)
});

export const direct_message_schema = z.object({
    content: messageContent,
    workspaceId: z.string().min(1, "workspace id is required")
});
