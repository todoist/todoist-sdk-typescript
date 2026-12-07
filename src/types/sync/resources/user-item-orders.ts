import { z } from 'zod'

/**
 * A task's place in one of the user's own orderings. Within a scope, rows sort by
 * `orderKey` compared by code unit (`<`), not with `localeCompare`.
 */
export const UserItemOrderSchema = z.looseObject({
    itemId: z.string(),
    /**
     * Only `day` today: the user's order in Today and Upcoming. Kept as sent, so a scope
     * the API adds later doesn't fail the sync.
     */
    scope: z.string(),
    /** Always `0` for `day`. */
    scopeId: z.number().int(),
    /** `null` when the row is cleared. */
    orderKey: z.string().nullable(),
    isDeleted: z.boolean(),
})

export type UserItemOrder = z.infer<typeof UserItemOrderSchema>
