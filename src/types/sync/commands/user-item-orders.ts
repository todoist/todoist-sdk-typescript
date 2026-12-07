import type { UserItemOrderScope } from '../resources/user-item-orders'

export type UserItemOrderUpdateArgs = {
    itemId: string
    scope: UserItemOrderScope
    /** `null` clears the task's place in this ordering. */
    orderKey: string | null
}
