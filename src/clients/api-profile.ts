import { API_VERSION } from '../consts/endpoints'
import type { Label } from '../types/labels/types'
import type { Folder } from '../types/sync/resources/folders'
import type { SyncResponse } from '../types/sync/response'
import {
    parseSyncResponse,
    validateFolder,
    validateFolderArray,
    validateLabel,
    validateLabelArray,
    type createValidator,
} from '../utils/validators'

/**
 * What one entry point's `TodoistApi` calls: the API version for REST and Sync, and the
 * validators for the shapes that version returns. The default entry point and
 * `@todoist/sdk/experimental` run the same class with different profiles.
 */
export type ApiProfile = {
    apiVersion: string
    folder: ReturnType<typeof createValidator<Folder>>
    label: ReturnType<typeof createValidator<Label>>
    syncResponse: { validate: (raw: Record<string, unknown>) => SyncResponse }
}

export const DEFAULT_API_PROFILE: ApiProfile = {
    apiVersion: API_VERSION,
    folder: { validate: validateFolder, validateArray: validateFolderArray },
    label: { validate: validateLabel, validateArray: validateLabelArray },
    syncResponse: { validate: parseSyncResponse },
}

/** The `TodoistApi` options key that carries a profile. Not part of the public options type. */
export const API_PROFILE = Symbol('apiProfile')
