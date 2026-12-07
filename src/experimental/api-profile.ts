import { API_VERSION } from '../consts/endpoints'
import { LabelSchema } from '../types/labels/types'

/**
 * What one entry point's `TodoistApi` calls: the REST API version and the label shape that
 * version returns. The default entry point and `@todoist/sdk/experimental` run the same
 * class with different profiles.
 */
export type ApiProfile = {
    apiVersion: string
    labelSchema: typeof LabelSchema
}

export const DEFAULT_API_PROFILE: ApiProfile = { apiVersion: API_VERSION, labelSchema: LabelSchema }

/** The `TodoistApi` options key that carries a profile. Not part of the public options type. */
export const API_PROFILE = Symbol('apiProfile')
