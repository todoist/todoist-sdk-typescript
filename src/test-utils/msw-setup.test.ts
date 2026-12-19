import { getSyncBaseUri } from '../consts/endpoints'
import { TodoistApi } from '../todoist-api'
import { getLastRequest, mockApiResponse } from './msw-setup'
import { DEFAULT_AUTH_TOKEN, DEFAULT_TASK } from './test-defaults'

describe('msw setup', () => {
    test('fails a request that no handler matches instead of sending it to the real API', async () => {
        const error = await fetch(`${getSyncBaseUri()}projects`).catch((e: unknown) => e)

        expect(error).toBeInstanceOf(TypeError)
        expect(error).toMatchObject({
            cause: {
                message: expect.stringContaining(
                    '[MSW] Cannot bypass a request when using the "error" strategy',
                ),
            },
        })
    })

    test('answers a client request at an endpoint joined to the REST base URL, and records it', async () => {
        mockApiResponse({ method: 'POST', endpoint: 'tasks/123', data: DEFAULT_TASK })

        await new TodoistApi(DEFAULT_AUTH_TOKEN).updateTask('123', { content: 'Updated' })

        expect(getLastRequest()).toMatchObject({
            method: 'POST',
            url: `${getSyncBaseUri()}tasks/123`,
            headers: { authorization: `Bearer ${DEFAULT_AUTH_TOKEN}` },
            body: { content: 'Updated' },
        })
    })
})
