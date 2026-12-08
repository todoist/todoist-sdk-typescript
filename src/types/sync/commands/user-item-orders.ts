export type UserItemOrderUpdateArgs = {
    itemId: string
    /** The user's own order of tasks within a day, the only scope the API accepts. */
    scope: 'day'
    /** `null` clears the task's place in this ordering. */
    orderKey: string | null
}
