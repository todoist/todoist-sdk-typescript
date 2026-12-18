import { z } from 'zod'

export const AttributionCardSchema = z.object({
    /** `user`, `agent` or `integration`. Ignore types you don't know. */
    type: z.string(),
    /** A user ID for a user or an agent, an app ID for an integration. Unique only within its type. */
    id: z.string(),
    /** `null` when the name can't be shown. */
    name: z.string().nullable(),
    /** `null` for an app without an icon, and whenever the name is `null`. */
    avatarUrl: z.string().nullable(),
})
/**
 * A person, an agent or an app named in an {@link AttributionEntry}.
 */
export type AttributionCard = z.infer<typeof AttributionCardSchema>

export const AttributionEntrySchema = z.object({
    /** Who performed the action. */
    actor: AttributionCardSchema,
    /** Whose access the action was performed with, and who it was performed for. */
    principal: AttributionCardSchema,
})
/**
 * Who performed an action and for whom, when an app or an agent acted for a person.
 */
export type AttributionEntry = z.infer<typeof AttributionEntrySchema>

export const TaskAttributionSchema = z.object({
    created: AttributionEntrySchema.optional(),
    assigned: AttributionEntrySchema.optional(),
    completed: AttributionEntrySchema.optional(),
})
/**
 * Which app or agent added, assigned or completed a task, and for whom. An action the
 * person performed themselves has no entry, so it is empty for most tasks.
 */
export type TaskAttribution = z.infer<typeof TaskAttributionSchema>

export const CommentAttributionSchema = z.object({
    created: AttributionEntrySchema.optional(),
})
/**
 * Which app or agent posted a comment, and for whom. Empty when its author posted it themselves.
 */
export type CommentAttribution = z.infer<typeof CommentAttributionSchema>
