import { getSyncBaseUri } from '../consts/endpoints'

describe('msw setup', () => {
    test('fails a request that no handler matches instead of sending it to the real API', async () => {
        const error = await fetch(`${getSyncBaseUri()}projects`).catch((e: unknown) => e)

        expect(error).toBeInstanceOf(TypeError)
        expect((error as { cause?: unknown }).cause).toMatchObject({
            message: expect.stringContaining(
                '[MSW] Cannot bypass a request when using the "error" strategy',
            ),
        })
    })
})
