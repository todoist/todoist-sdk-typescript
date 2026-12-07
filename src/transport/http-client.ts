import {
    createApiClient,
    type ApiRequestError,
    type MultipartBody,
    type QueryParams,
} from '@todoist/sdk-core'
import { TodoistRequestError } from '../types/errors'
import type {
    CustomFetch,
    CustomHeaders,
    FileResponse,
    HttpMethod,
    HttpResponse,
} from '../types/http'
import { VERBATIM_FIELDS } from '../utils/case-conversion'
import { headersToRecord } from '../utils/headers'
import { resolveFetch } from './default-fetch'

/**
 * A generated `X-Request-Id` goes with every `POST` except to the REST API,
 * whose CORS rules don't allow the header on any version (`/api/v1/`,
 * `/api/v1.6/`).
 */
const REQUEST_ID_POLICY = { methods: ['POST'], skip: [/\/api\/v1(\.\d+)?\//] } as const

const REQUEST_TIMEOUT_MS = 30_000

type RequestArgs = {
    httpMethod: HttpMethod
    baseUri: string
    relativePath: string
    apiToken?: string
    requestId?: string
    customHeaders?: CustomHeaders
    customFetch?: CustomFetch
    /** Top-level response fields whose map keys are identifiers, left out of camel-casing. */
    opaqueKeyMaps?: ReadonlySet<string>
} & (
    | {
          /**
           * The JSON body, or for a `GET` the query parameters, with its keys
           * converted to snake_case. An array in a query string goes as JSON.
           */
          payload?: Record<string, unknown>
          body?: never
      }
    | {
          payload?: never
          /** A `multipart/form-data` body, sent as it is. */
          body: MultipartBody
      }
)

type ClientArgs = {
    baseUrl: string
    /** Sent as a bearer token to `baseUrl`'s origin. None is sent when it is missing. */
    apiToken?: string
    customHeaders?: CustomHeaders
    customFetch?: CustomFetch
    /** Milliseconds each attempt may take; 0 for none. */
    timeout: number
}

/**
 * sdk-core's API client set up for the Todoist API: snake_case bodies and query
 * parameters (arrays as JSON) and camelCase responses, the request id policy,
 * the caller's headers and fetch, and errors as {@link TodoistRequestError}s.
 */
function createClient({ baseUrl, apiToken, customHeaders, customFetch, timeout }: ClientArgs) {
    return createApiClient({
        baseUrl,
        token: apiToken || undefined,
        fetch: resolveFetch(customFetch),
        timeout,
        keyCase: 'snake_case',
        verbatimKeys: VERBATIM_FIELDS,
        // The Todoist API reads an array in a query string as JSON (`ids=["a","b"]`).
        arrayFormat: 'json',
        headers: customHeaders,
        requestIds: REQUEST_ID_POLICY,
        createError: toTodoistError,
    })
}

/**
 * Runs `send`, rejecting with what {@link toTodoistRequestError} makes of any
 * failure, reported against the stack of the SDK call that sent the request.
 */
async function withTodoistErrors<T>(send: () => Promise<T>): Promise<T> {
    const originalStack = new Error()
    try {
        return await send()
    } catch (error: unknown) {
        throw toTodoistRequestError(error, originalStack)
    }
}

/** sdk-core's error for a request, as the {@link TodoistRequestError} callers get. */
export function toTodoistError(error: ApiRequestError): TodoistRequestError {
    return new TodoistRequestError(error.message, {
        httpStatusCode: error.httpStatusCode,
        responseData: error.responseData,
        headers: error.headers,
        cause: error,
    })
}

/**
 * Normalises anything thrown while making an API request into the error a
 * caller should see: a `TodoistRequestError` (carrying the HTTP status and
 * response body when there is one) reported against `originalStack`, or a
 * generic `Error` when the thrown value isn't an `Error` at all.
 */
export function toTodoistRequestError(error: unknown, originalStack?: Error): Error {
    if (!(error instanceof Error)) {
        return new Error('An unknown error occurred during the request')
    }

    const requestError =
        error instanceof TodoistRequestError
            ? error
            : // The failure as `cause`, so that `isNetworkError` still recognises
              // an sdk-core `NetworkError` through this error.
              new TodoistRequestError(error.message, { cause: error })
    requestError.stack = originalStack ? originalStack.stack : error.stack
    return requestError
}

export function isSuccess(response: HttpResponse): boolean {
    return response.status >= 200 && response.status < 300
}

/**
 * Sends a request through sdk-core's API client: the bearer token, an
 * `X-Request-Id` generated for a `POST` outside `/api/v1/` unless the caller
 * gave one, the payload in snake_case as a JSON body or, for a `GET`, as query
 * parameters, a multipart `body` as it is, a 30 second timeout per attempt and
 * sdk-core's retries. Resolves with the body in camelCase.
 *
 * Every failure rejects with a {@link TodoistRequestError}: an error status with
 * its status, body (as the API sent it) and headers, and a request that got no
 * response with sdk-core's `NetworkError` as its `cause`.
 */
export async function request<T>(args: RequestArgs): Promise<HttpResponse<T>> {
    const { httpMethod, relativePath, payload, body, requestId, opaqueKeyMaps } = args
    const client = createClient({
        baseUrl: args.baseUri,
        apiToken: args.apiToken,
        customHeaders: args.customHeaders,
        customFetch: args.customFetch,
        timeout: REQUEST_TIMEOUT_MS,
    })

    return withTodoistErrors(async () => {
        const response = await client.requestWithResponse<T>({
            method: httpMethod,
            path: relativePath,
            query: httpMethod === 'GET' ? payload : undefined,
            // The Todoist API takes a body on some DELETE endpoints too.
            body: httpMethod === 'GET' ? undefined : (body ?? payload),
            requestId: requestId || undefined,
            opaqueKeyMaps,
        })
        return {
            data: response.data,
            status: response.status,
            // sdk-core doesn't pass the status text on, and nothing reads it.
            statusText: '',
            headers: headersToRecord(response.headers),
        }
    })
}

type DownloadArgs = {
    /** The file's URL. */
    url: string
    /** Query parameters added to the URL. */
    query?: QueryParams
    /**
     * Sent as a bearer token with the first request when given. It never
     * follows a redirect to another origin.
     */
    apiToken?: string
    customHeaders?: CustomHeaders
    customFetch?: CustomFetch
}

/**
 * Downloads a file through sdk-core's API client and returns the response
 * unread, for the caller to read as text, JSON or bytes.
 *
 * Redirects are followed by sdk-core, which drops the token and any
 * `Authorization` header at the first change of origin, so a file server that
 * redirects to a CDN never passes the token on, even through a `customFetch`
 * that would forward it. Network failures are retried. There is no timeout:
 * the caller reads the body at its own pace, and a file can be large.
 *
 * An error status rejects with a {@link TodoistRequestError} carrying the
 * status and body, as for any other request.
 */
export async function download(args: DownloadArgs): Promise<FileResponse> {
    const { url, query } = args
    const client = createClient({
        baseUrl: url,
        apiToken: args.apiToken,
        customHeaders: args.customHeaders,
        customFetch: args.customFetch,
        timeout: 0,
    })

    return withTodoistErrors(async () => {
        const response = await client.download({ url, query })
        return {
            ok: response.ok,
            status: response.status,
            statusText: response.statusText,
            headers: headersToRecord(response.headers),
            text: () => response.text(),
            json: () => response.json(),
            arrayBuffer: () => response.arrayBuffer(),
        }
    })
}
