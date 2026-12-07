import { API_VERSION } from '../consts/endpoints'
import type { Label } from '../types/labels/types'
import { validateLabel, validateLabelArray } from '../utils/validators'

/**
 * What one entry point's `TodoistApi` calls: the REST API version, and the validators for
 * the label shape that version returns. The default entry point and
 * `@todoist/sdk/experimental` run the same class with different profiles.
 */
export type ApiProfile = {
    apiVersion: string
    validateLabel: (input: unknown) => Label
    validateLabelArray: (input: unknown) => Label[]
}

export const DEFAULT_API_PROFILE: ApiProfile = {
    apiVersion: API_VERSION,
    validateLabel,
    validateLabelArray,
}

/** The `TodoistApi` options key that carries a profile. Not part of the public options type. */
export const API_PROFILE = Symbol('apiProfile')
