import { TodoistApi } from '.'
import {
    ENDPOINT_REST_PROJECTS,
    ENDPOINT_REST_TEMPLATES_PREVIEW,
    ENDPOINT_SYNC,
    getSyncBaseUri,
} from '../consts/endpoints'
import { mockApiResponse } from '../test-utils/msw-setup'
import { DEFAULT_AUTH_TOKEN, DEFAULT_PROJECT } from '../test-utils/test-defaults'

const BASE_URL = 'https://custom.todoist.com'
const API_V1_8 = `${BASE_URL}/api/v1.8/`

function getTarget() {
    return new TodoistApi(DEFAULT_AUTH_TOKEN, { baseUrl: BASE_URL })
}

describe('experimental TodoistApi', () => {
    describe('constructor', () => {
        test('rejects a base URL passed as a string', () => {
            // @ts-expect-error JavaScript callers can still pass the old string form.
            expect(() => new TodoistApi(DEFAULT_AUTH_TOKEN, 'https://api.todoist.com')).toThrow(
                TypeError,
            )
        })
    })

    describe('getProject', () => {
        test('requests API v1.8 and returns the default project shape', async () => {
            mockApiResponse({
                endpoint: `${API_V1_8}${ENDPOINT_REST_PROJECTS}/123`,
                data: DEFAULT_PROJECT,
            })

            const project = await getTarget().getProject('123')

            expect(project).toEqual(DEFAULT_PROJECT)
        })
    })

    describe('previewProjectAsTemplate', () => {
        test('requests API v1.8 instead of the v1.6 template routes', async () => {
            mockApiResponse({
                endpoint: `${API_V1_8}${ENDPOINT_REST_TEMPLATES_PREVIEW}`,
                data: {
                    template_type: 'project',
                    workspace_id: null,
                    projects: [],
                    sections: [],
                    items: [],
                    notes: [],
                    project_notes: [],
                },
            })

            const result = await getTarget().previewProjectAsTemplate('123')

            expect(result.templateType).toBe('project')
        })
    })

    describe('sync', () => {
        test('still requests API v1', async () => {
            mockApiResponse({
                endpoint: `${getSyncBaseUri(BASE_URL)}${ENDPOINT_SYNC}`,
                data: { sync_token: 'abc', full_sync: true },
                options: { method: 'POST' },
            })

            const response = await getTarget().sync({ resourceTypes: ['projects'], syncToken: '*' })

            expect(response.syncToken).toBe('abc')
        })
    })
})
