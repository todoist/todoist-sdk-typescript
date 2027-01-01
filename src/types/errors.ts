import { ApiRequestError, ArgumentError } from '@todoist/sdk-core'
import type { SyncError, SyncResponse } from './sync/response'

/** What a {@link TodoistRequestError} carries besides its message. */
export type TodoistRequestErrorInit = {
    /** The response's HTTP status. Absent when no response arrived. */
    httpStatusCode?: number
    /** The response body: parsed JSON, the raw text, or `undefined` when it was empty. */
    responseData?: unknown
    /**
     * The response's headers, when the API answered: the error reads its
     * `requestId` and `retryAfterMs` from them.
     */
    headers?: Headers
    /** The failure this error reports, such as the connection error it wraps. */
    cause?: unknown
}

/**
 * Every failure a Todoist request reports: a non-2xx status, or a request that
 * got no response. An `ApiRequestError` from `@todoist/sdk-core`, which also
 * gives it `headers`, `requestId` (from the response's `X-Request-Id`),
 * `retryAfterMs` (from a `Retry-After` header), `isRateLimitError()` and `cause`.
 */
export class TodoistRequestError extends ApiRequestError {
    // Writable, as they were before this class extended `ApiRequestError`,
    // whose own are `readonly`.
    declare public httpStatusCode?: number
    declare public responseData?: unknown

    public constructor(message: string, init?: TodoistRequestErrorInit)
    /** @deprecated Pass the status and body in a {@link TodoistRequestErrorInit}. */
    public constructor(message: string, httpStatusCode?: number, responseData?: unknown)
    public constructor(
        message: string,
        initOrStatus?: TodoistRequestErrorInit | number,
        responseData?: unknown,
    ) {
        // `null` is an object too, and a JavaScript caller of the positional
        // form may pass it for a missing status.
        const init =
            typeof initOrStatus === 'object' && initOrStatus !== null
                ? initOrStatus
                : { httpStatusCode: initOrStatus ?? undefined, responseData }
        super(message, init)
        this.name = 'TodoistRequestError'
    }
}

/**
 * Thrown when the Sync API accepts a request but one or more of its commands fail.
 *
 * Sync commands are applied independently, so the commands that succeeded have
 * already taken effect. `message`, `httpStatusCode` and `responseData` describe the
 * first failed command, as on a plain {@link TodoistRequestError}, while
 * `syncStatus` and `tempIdMapping` cover every command in the request, so callers
 * can tell which ones were applied.
 */
export class TodoistSyncError extends TodoistRequestError {
    /** Each command's outcome, keyed by the command's `uuid`: `'ok'` or the error it failed with. */
    public syncStatus: NonNullable<SyncResponse['syncStatus']>
    /** Server IDs assigned to the resources the request created, keyed by the command's `tempId`. */
    public tempIdMapping: NonNullable<SyncResponse['tempIdMapping']>

    public constructor(
        firstFailure: SyncError,
        { syncStatus, tempIdMapping }: Pick<TodoistSyncError, 'syncStatus' | 'tempIdMapping'>,
    ) {
        super(firstFailure.error, {
            httpStatusCode: firstFailure.httpCode,
            responseData: firstFailure.errorExtra,
        })
        this.name = 'TodoistSyncError'
        this.syncStatus = syncStatus
        this.tempIdMapping = tempIdMapping
    }
}

/**
 * Input the SDK rejected before sending a request. An `ArgumentError` from
 * `@todoist/sdk-core`.
 */
export class TodoistArgumentError extends ArgumentError {
    public constructor(message: string) {
        super(message)
        this.name = 'TodoistArgumentError'
    }
}
