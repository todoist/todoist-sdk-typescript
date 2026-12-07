import { TodoistApi } from '.'
import {
    ENDPOINT_REST_LABELS,
    ENDPOINT_REST_LABELS_SEARCH,
    ENDPOINT_REST_PROJECTS,
    ENDPOINT_REST_TEMPLATES_PREVIEW,
    ENDPOINT_SYNC,
    getSyncBaseUri,
} from '../consts/endpoints'
import { getLastRequest, mockApiResponse } from '../test-utils/msw-setup'
import { DEFAULT_AUTH_TOKEN, DEFAULT_LABEL, DEFAULT_PROJECT } from '../test-utils/test-defaults'

const API_V1_8 = 'https://api.todoist.com/api/v1.8/'

const { order: _order, ...LABEL_FIELDS } = DEFAULT_LABEL
const RAW_LABEL = { ...LABEL_FIELDS, order_key: 'a1V' }
const LABEL = { ...LABEL_FIELDS, orderKey: 'a1V' }

function getTarget(baseUrl = 'https://api.todoist.com') {
    return new TodoistApi(DEFAULT_AUTH_TOKEN, { baseUrl })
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

    describe('getLabel', () => {
        test('requests API v1.8 and returns the label with its order key', async () => {
            mockApiResponse({ endpoint: `${API_V1_8}${ENDPOINT_REST_LABELS}/123`, data: RAW_LABEL })

            const label = await getTarget().getLabel('123')

            expect(label).toEqual(LABEL)
        })

        test('rejects a label without an order key', async () => {
            const { order_key: _orderKey, ...labelWithoutKey } = RAW_LABEL
            mockApiResponse({
                endpoint: `${API_V1_8}${ENDPOINT_REST_LABELS}/123`,
                data: { ...labelWithoutKey, order: 1 },
            })

            await expect(getTarget().getLabel('123')).rejects.toThrow('orderKey')
        })
    })

    describe('getLabels', () => {
        test('requests API v1.8 and returns labels with order keys', async () => {
            mockApiResponse({
                endpoint: `${API_V1_8}${ENDPOINT_REST_LABELS}`,
                data: { results: [RAW_LABEL], next_cursor: null },
            })

            const { results } = await getTarget().getLabels()

            expect(results).toEqual([LABEL])
        })
    })

    describe('searchLabels', () => {
        test('requests API v1.8 and returns labels with order keys', async () => {
            mockApiResponse({
                endpoint: `${API_V1_8}${ENDPOINT_REST_LABELS_SEARCH}`,
                data: { results: [RAW_LABEL], next_cursor: null },
            })

            const { results } = await getTarget().searchLabels({ query: 'Work' })

            expect(results).toEqual([LABEL])
        })
    })

    describe('addLabel', () => {
        test('sends the order key', async () => {
            mockApiResponse({
                endpoint: `${API_V1_8}${ENDPOINT_REST_LABELS}`,
                data: RAW_LABEL,
                options: { method: 'POST' },
            })

            const label = await getTarget().addLabel({ name: 'Work', orderKey: 'a1V' })

            expect(getLastRequest()?.body).toEqual({ name: 'Work', order_key: 'a1V' })
            expect(label).toEqual(LABEL)
        })
    })

    describe('updateLabel', () => {
        test('sends the order key', async () => {
            mockApiResponse({
                endpoint: `${API_V1_8}${ENDPOINT_REST_LABELS}/123`,
                data: RAW_LABEL,
                options: { method: 'POST' },
            })

            await getTarget().updateLabel('123', { orderKey: 'a1V' })

            expect(getLastRequest()?.body).toEqual({ order_key: 'a1V' })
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
                endpoint: `${getSyncBaseUri()}${ENDPOINT_SYNC}`,
                data: { sync_token: 'abc', full_sync: true },
                options: { method: 'POST' },
            })

            const response = await getTarget().sync({ resourceTypes: ['projects'], syncToken: '*' })

            expect(response.syncToken).toBe('abc')
        })
    })
})
