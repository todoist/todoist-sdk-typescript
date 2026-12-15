import { TodoistApi } from '.'
import {
    ENDPOINT_REST_FOLDERS,
    ENDPOINT_REST_PROJECTS,
    ENDPOINT_REST_PROJECT_JOIN,
} from '../consts/endpoints'
import { getLastRequest, mockApiResponse } from '../test-utils/msw-setup'
import {
    DEFAULT_AUTH_TOKEN,
    DEFAULT_FOLDER,
    DEFAULT_WORKSPACE_PROJECT,
} from '../test-utils/test-defaults'

const BASE_URL = 'https://custom.todoist.com'
const API_V1_11 = `${BASE_URL}/api/v1.11/`

const { defaultOrder: _defaultOrder, childOrder: _childOrder, ...FOLDER_FIELDS } = DEFAULT_FOLDER
const RAW_FOLDER = { ...FOLDER_FIELDS, default_order_key: 'a1V' }
const FOLDER = { ...FOLDER_FIELDS, defaultOrderKey: 'a1V' }

function getTarget() {
    return new TodoistApi(DEFAULT_AUTH_TOKEN, { baseUrl: BASE_URL })
}

describe('experimental TodoistApi folder endpoints', () => {
    describe('getFolder', () => {
        test('requests API v1.11 and returns the folder with its order key', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_REST_FOLDERS}/789`,
                data: RAW_FOLDER,
            })

            const folder = await getTarget().getFolder('789')

            expect(folder).toEqual(FOLDER)
        })

        test('rejects a folder without an order key', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_REST_FOLDERS}/789`,
                data: DEFAULT_FOLDER,
            })

            await expect(getTarget().getFolder('789')).rejects.toThrow('defaultOrderKey')
        })
    })

    describe('getFolders', () => {
        test('requests API v1.11 and returns folders with order keys or null', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_REST_FOLDERS}`,
                data: {
                    results: [RAW_FOLDER, { ...RAW_FOLDER, default_order_key: null }],
                    next_cursor: null,
                },
            })

            const { results } = await getTarget().getFolders({ workspaceId: '100' })

            expect(results).toEqual([FOLDER, { ...FOLDER, defaultOrderKey: null }])
        })
    })

    describe('addFolder', () => {
        test('sends the order key', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_REST_FOLDERS}`,
                data: RAW_FOLDER,
                options: { method: 'POST' },
            })

            const folder = await getTarget().addFolder({
                name: 'Design',
                workspaceId: '100',
                defaultOrderKey: 'a1V',
            })

            expect(getLastRequest()?.body).toEqual({
                name: 'Design',
                workspace_id: '100',
                default_order_key: 'a1V',
            })
            expect(folder).toEqual(FOLDER)
        })
    })

    describe('updateFolder', () => {
        test('sends the order key', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_REST_FOLDERS}/789`,
                data: RAW_FOLDER,
                options: { method: 'POST' },
            })

            await getTarget().updateFolder('789', { defaultOrderKey: 'a1V' })

            expect(getLastRequest()?.body).toEqual({ default_order_key: 'a1V' })
        })
    })

    describe('joinProject', () => {
        test('returns the folder with its order key', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_REST_PROJECTS}/123/${ENDPOINT_REST_PROJECT_JOIN}`,
                data: {
                    project: DEFAULT_WORKSPACE_PROJECT,
                    tasks: [],
                    sections: [],
                    comments: [],
                    collaborators: [],
                    collaborator_states: [],
                    folder: RAW_FOLDER,
                    subprojects: [],
                },
                options: { method: 'POST' },
            })

            const { folder } = await getTarget().joinProject('123')

            expect(folder).toEqual(FOLDER)
        })
    })
})
