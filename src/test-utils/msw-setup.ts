import { setupApiMock } from '@todoist/sdk-core/testing'
import { http, HttpResponse } from 'msw'
import { getSyncBaseUri } from '../consts/endpoints'

/**
 * sdk-core's mock of the Todoist API, for the test file that imports this
 * module. It routes sdk-core's default fetch to the global `fetch`, which msw
 * intercepts, starts an msw server that fails any request no handler matches,
 * and removes each test's handlers and captured requests after it.
 *
 * Answer a request with `mockApiResponse`, giving the endpoint relative to the
 * REST base URL (`tasks/123`) or as a full URL, and read it back with
 * `getLastRequest`, or `getAllRequests` for every request in the test. A
 * handler of your own (`server.use(...)`) records its request with
 * `await captureRequest(request)` before reading the body itself.
 */
export const {
    server,
    mockApiResponse,
    mockApiError,
    captureRequest,
    getLastRequest,
    getAllRequests,
} = setupApiMock({ baseUrl: getSyncBaseUri() })

export { http, HttpResponse }
