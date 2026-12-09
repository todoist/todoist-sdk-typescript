/**
 * `@todoist/sdk/experimental`: the SDK on the newest API version that orders by key
 * (API v1.8, for REST and Sync), where labels have `orderKey` and no integer order.
 * Its types can change in any minor release, so pin an exact SDK version. See `README.md`
 * in this folder.
 */
import { API_PROFILE, type ApiProfile } from '../clients/api-profile'
import { TodoistApi as DefaultTodoistApi, type TodoistApiOptions } from '../todoist-api'
import {
    LabelSchema,
    labelProfile,
    type AddLabelArgs,
    type GetLabelsResponse,
    type Label,
    type LabelMethods,
    type UpdateLabelArgs,
} from './labels'
import {
    SyncLabelSchema,
    SyncResponseSchema,
    createCommand,
    syncProfile,
    type LabelAddArgs,
    type LabelUpdateArgs,
    type SyncCommand,
    type SyncCommandType,
    type SyncCommandsMap,
    type SyncLabel,
    type SyncMethods,
    type SyncResponse,
} from './sync'

export * from '../index'
export { LabelSchema, SyncLabelSchema, SyncResponseSchema, createCommand }
export type {
    AddLabelArgs,
    GetLabelsResponse,
    Label,
    LabelAddArgs,
    LabelUpdateArgs,
    SyncCommand,
    SyncCommandType,
    SyncCommandsMap,
    SyncLabel,
    SyncResponse,
    UpdateLabelArgs,
}

const EXPERIMENTAL_API_PROFILE: ApiProfile = {
    apiVersion: 'v1.8',
    ...labelProfile,
    ...syncProfile,
}

/**
 * The Todoist API client on API v1.8. It has every method of the default `TodoistApi`;
 * the label methods and `sync` read and write `orderKey` instead of the integer order.
 */
export type TodoistApi = Omit<DefaultTodoistApi, keyof (LabelMethods & SyncMethods)> &
    LabelMethods &
    SyncMethods

class ExperimentalTodoistApi extends DefaultTodoistApi {
    constructor(authToken: string, options?: TodoistApiOptions) {
        const profiled: TodoistApiOptions & { [API_PROFILE]: ApiProfile } = {
            ...options,
            [API_PROFILE]: EXPERIMENTAL_API_PROFILE,
        }
        // A string is passed on unchanged, so the base constructor rejects it.
        super(authToken, typeof options === 'string' ? options : profiled)
    }
}

/**
 * The Todoist API client on API v1.8, where labels have `orderKey` and no `order`.
 *
 * - Pin an exact SDK version: these types can change in any minor release.
 * - A pagination cursor from `@todoist/sdk` is rejected here with HTTP 400, and the other way round.
 * - `sync()` also calls API v1.8: its labels have `orderKey`, and only `createCommand` from this
 *   entry point checks the label commands.
 * - Compare order keys with `<` and `>`, never `localeCompare`, which orders case differently.
 * - A label's `orderKey` can be `null`; such a label sorts last.
 */
export const TodoistApi = ExperimentalTodoistApi as unknown as new (
    authToken: string,
    options?: TodoistApiOptions,
) => TodoistApi
