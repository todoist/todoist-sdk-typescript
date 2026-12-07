import {
    createApiClient,
    serializeQuery,
    type ApiRequestError,
    type Fetch,
    type FetchResponse,
} from '@todoist/sdk-core'
import { TodoistRequestError } from '../types/errors'
import type { CustomFetch, CustomHeaders, HttpMethod, HttpResponse } from '../types/http'
import { isHttpError } from '../types/http'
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
    /**
     * The JSON body, or for a `GET` the query parameters, with its keys
     * converted to snake_case. An array in a query string goes as JSON.
     */
    payload?: Record<string, unknown>
    requestId?: string
    customHeaders?: CustomHeaders
    customFetch?: CustomFetch
    /** Top-level response fields whose map keys are identifiers, left out of camel-casing. */
    opaqueKeyMaps?: ReadonlySet<string>
}

/** The Todoist API reads an array in a query string as JSON (`ids=["a","b"]`). */
export function paramsSerializer(params: Record<string, unknown>): string {
    return serializeQuery(params, { arrayFormat: 'json' })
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
              new TodoistRequestError(error.message, {
                  ...(isHttpError(error)
                      ? { httpStatusCode: error.status, responseData: error.data }
                      : {}),
                  cause: error,
              })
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
 * parameters, a 30 second timeout per attempt and sdk-core's retries. Resolves
 * with the body in camelCase.
 *
 * Every failure rejects with a {@link TodoistRequestError}: an error status with
 * its status, body (as the API sent it) and headers, and a request that got no
 * response with sdk-core's `NetworkError` as its `cause`.
 */
export async function request<T>(args: RequestArgs): Promise<HttpResponse<T>> {
    const {
        httpMethod,
        baseUri,
        relativePath,
        apiToken,
        payload,
        requestId,
        customHeaders,
        customFetch,
        opaqueKeyMaps,
    } = args

    // Capture original stack for better error reporting
    const originalStack = new Error()

    // The last response, for its status text, which sdk-core doesn't pass on.
    let lastResponse: FetchResponse | undefined
    const send = resolveFetch(customFetch)
    async function fetchNotingResponse(...fetchArgs: Parameters<Fetch>): Promise<FetchResponse> {
        lastResponse = await send(...fetchArgs)
        return lastResponse
    }

    const client = createApiClient({
        baseUrl: baseUri,
        token: apiToken || undefined,
        fetch: fetchNotingResponse,
        timeout: REQUEST_TIMEOUT_MS,
        keyCase: 'snake_case',
        verbatimKeys: VERBATIM_FIELDS,
        arrayFormat: 'json',
        headers: customHeaders,
        requestIds: REQUEST_ID_POLICY,
        createError: toTodoistError,
    })

    try {
        const response = await client.requestWithResponse<T>({
            method: httpMethod,
            path: relativePath,
            query: httpMethod === 'GET' ? payload : undefined,
            // The Todoist API takes a body on some DELETE endpoints too.
            body: httpMethod === 'GET' ? undefined : payload,
            requestId: requestId || undefined,
            opaqueKeyMaps,
        })
        return {
            data: response.data,
            status: response.status,
            statusText: lastResponse?.statusText ?? '',
            headers: headersToRecord(response.headers),
        }
    } catch (error: unknown) {
        throw toTodoistRequestError(error, originalStack)
    }
}
