import { z } from 'zod'

/** Orderings a task can be placed in with `user_item_order_update`. */
export const USER_ITEM_ORDER_SCOPES = ['day'] as const
/** An ordering a task can be placed in. `day` is the user's order in Today and Upcoming. */
export type UserItemOrderScope = (typeof USER_ITEM_ORDER_SCOPES)[number]

/**
 * A task's place in one of the user's own orderings. Rows sort by comparing `orderKey`
 * as plain strings within a scope.
 */
export const UserItemOrderSchema = z.looseObject({
    itemId: z.string(),
    /** Kept as sent, so a scope the API adds later doesn't fail the sync. */
    scope: z.string(),
    /** Always `0` for `day`. */
    scopeId: z.number().int(),
    /** `null` when the row is cleared. */
    orderKey: z.string().nullable(),
    isDeleted: z.boolean(),
})

export type UserItemOrder = z.infer<typeof UserItemOrderSchema>
