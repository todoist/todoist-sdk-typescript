import {
    ArgumentError,
    buildPath,
    encodePathSegment as encodeCorePathSegment,
} from '@todoist/sdk-core'
import { TodoistArgumentError } from '../types/errors'

/** Runs `build`, reporting sdk-core's `ArgumentError` as the SDK's own. */
export function withTodoistArgumentError<T>(build: () => T): T {
    try {
        return build()
    } catch (error) {
        if (error instanceof ArgumentError && !(error instanceof TodoistArgumentError)) {
            throw new TodoistArgumentError(error.message)
        }
        throw error
    }
}

/**
 * Encodes a caller-supplied value (an ID, a name) for use as one URL path segment,
 * through sdk-core's `encodePathSegment`.
 *
 * Without this, a value such as `../projects/123` would be joined into the path
 * as-is and the URL would resolve to a different endpoint. `/`, `?`, `#` and `%`
 * are escaped, the dot segments `.` and `..` (and the empty segment) are rejected
 * outright, and `,` is kept literal, as it joins lists of IDs.
 *
 * @param segment The value to encode.
 * @returns The encoded segment.
 * @throws {TodoistArgumentError} When the value is empty, `.` or `..`.
 */
export function encodePathSegment(segment: string): string {
    return withTodoistArgumentError(() => encodeCorePathSegment(segment))
}

/**
 * Joins an endpoint with path segments using `/` separator.
 *
 * The endpoint is used as-is (it may contain `/`); every following segment is
 * encoded with {@link encodePathSegment}, so an ID can never address another
 * resource.
 *
 * @param endpoint The base endpoint, e.g. `tasks`.
 * @param segments Path segments to append, e.g. an ID and an action.
 * @returns A joined path.
 * @throws {TodoistArgumentError} When a segment is empty, `.` or `..`.
 */
export function generatePath(endpoint: string, ...segments: string[]): string {
    return withTodoistArgumentError(() => buildPath(endpoint, ...segments))
}

/**
 * Returns `fn(value)` spread into an object if `value` is defined, otherwise an empty object.
 *
 * Used to conditionally include a property on a payload object without
 * resorting to mutation or ternary-built object literals.
 */
export function spreadIfDefined<T, V extends Record<string, unknown>>(
    value: T | undefined,
    fn: (v: T) => V,
): V | Record<string, never> {
    return value !== undefined ? fn(value) : {}
}
