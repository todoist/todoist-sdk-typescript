const FIXED_OFFSET_TIME_ZONE = /^GMT ([+-])(\d{1,2}):(\d{2})$/

/**
 * Returns a time zone name that `Intl` accepts for a Todoist time zone, such as the
 * `tzInfo.timezone` of the user from `getUser`.
 *
 * Todoist names some time zones by a fixed offset from UTC, such as `GMT -6:00`. `Intl` rejects
 * that name, but accepts the same offset written as `-06:00`, so this rewrites it. Any other name,
 * such as `America/Chicago`, comes back as it is.
 *
 * @example
 * ```typescript
 * const { tzInfo } = await api.getUser()
 * const formatter = new Intl.DateTimeFormat('en-US', { timeZone: toIntlTimeZone(tzInfo.timezone) })
 * ```
 *
 * @param timeZone - A Todoist time zone name, such as `GMT -6:00` or `America/Chicago`
 * @returns The offset (`-06:00`) for a fixed-offset name, or the name unchanged
 */
export function toIntlTimeZone(timeZone: string): string {
    const match = FIXED_OFFSET_TIME_ZONE.exec(timeZone)
    if (!match) return timeZone
    const [, sign, hours, minutes] = match
    return `${sign}${hours.padStart(2, '0')}:${minutes}`
}
