import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing'
import { TodoistArgumentError } from '../types/errors'

/** The longest order key the Todoist API accepts in a write. */
const MAX_ORDER_KEY_LENGTH = 100

function assertNeighborsInOrder(before: string | null, after: string | null): void {
    // `fractional-indexing` throws an unclear error for equal neighbors, and for
    // reversed ones returns a key that sorts after `after`.
    if (before !== null && after !== null && before >= after) {
        throw new TodoistArgumentError(
            `Cannot generate an order key between "${before}" and "${after}": before must sort strictly before after.`,
        )
    }
}

function assertWholeCount(count: number): void {
    // `fractional-indexing` returns the wrong number of keys for such a count at the end of a
    // list, and overflows the stack between two keys.
    if (!Number.isInteger(count) || count < 0) {
        throw new TodoistArgumentError(
            `Cannot generate ${count} order keys: count must be a whole number, 0 or more.`,
        )
    }
}

function assertAcceptedLength(key: string): void {
    if (key.length > MAX_ORDER_KEY_LENGTH) {
        throw new TodoistArgumentError(
            `The new order key is ${key.length} characters long, and the Todoist API accepts at most ${MAX_ORDER_KEY_LENGTH}. Give the whole list new keys instead.`,
        )
    }
}

/**
 * Generates an order key that sorts between two neighboring keys.
 *
 * Keys sort by plain string comparison (see {@link compareOrderKeys}). A malformed neighbor key,
 * such as one with a character outside `0-9`, `A-Z` and `a-z`, can give a key outside the gap
 * or another error.
 *
 * @example
 * ```typescript
 * generateOrderKeyBetween('a1', 'a2') // 'a1V'
 * generateOrderKeyBetween(lastSection.orderKey ?? null, null) // a key after the last section
 * ```
 *
 * @param before - The key of the item before the new position, or `null` for the start of the list.
 * @param after - The key of the item after the new position, or `null` for the end of the list.
 * @returns A key that sorts after `before` and before `after`.
 * @throws {TodoistArgumentError} When `before` does not sort strictly before `after`, or when the
 * new key is longer than the 100 characters the Todoist API accepts.
 */
export function generateOrderKeyBetween(before: string | null, after: string | null): string {
    assertNeighborsInOrder(before, after)
    const key = generateKeyBetween(before, after)
    assertAcceptedLength(key)
    return key
}

/**
 * Generates `count` order keys, in increasing order, that share the gap between two
 * neighboring keys. Use it to add several items at once, or to give a whole list new keys.
 *
 * @example
 * ```typescript
 * generateOrderKeysBetween(null, null, 3) // ['a0', 'a1', 'a2']
 * generateOrderKeysBetween('a1', 'a2', 3) // ['a1G', 'a1V', 'a1l']
 * ```
 *
 * @param before - The key of the item before the new positions, or `null` for the start of the list.
 * @param after - The key of the item after the new positions, or `null` for the end of the list.
 * @param count - How many keys to generate: a whole number, 0 or more.
 * @returns `count` increasing keys, all after `before` and before `after`.
 * @throws {TodoistArgumentError} When `before` does not sort strictly before `after`, when `count`
 * is not a whole number of 0 or more, or when a new key is longer than the 100 characters the
 * Todoist API accepts.
 */
export function generateOrderKeysBetween(
    before: string | null,
    after: string | null,
    count: number,
): string[] {
    assertNeighborsInOrder(before, after)
    assertWholeCount(count)
    const keys = generateNKeysBetween(before, after, count)
    keys.forEach(assertAcceptedLength)
    return keys
}

/**
 * Compares two order keys for `Array.prototype.sort`. Keys compare by UTF-16 code unit,
 * which is how the Todoist API orders them: `'Zz'` sorts before `'a0'`, where a
 * locale-aware comparison would put it after. A missing key sorts last.
 *
 * Two items can share a key. Break the tie by `id` so the order is stable.
 *
 * @example
 * ```typescript
 * sections.sort((a, b) => compareOrderKeys(a.orderKey, b.orderKey) || (a.id < b.id ? -1 : 1))
 * ```
 *
 * @returns A negative number when `a` sorts first, a positive number when `b` sorts first,
 * and `0` when the keys are equal or both missing.
 */
export function compareOrderKeys(
    a: string | null | undefined,
    b: string | null | undefined,
): number {
    const aMissing = a === null || a === undefined
    const bMissing = b === null || b === undefined
    if (aMissing || bMissing) return Number(aMissing) - Number(bMissing)
    if (a === b) return 0
    return a < b ? -1 : 1
}
