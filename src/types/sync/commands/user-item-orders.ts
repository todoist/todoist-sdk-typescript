export type UserItemOrderUpdateArgs = {
    itemId: string
    /** The user's order in Today and Upcoming, the only scope the API accepts. */
    scope: 'day'
    /** `null` clears the task's place in this ordering. */
    orderKey: string | null
}
