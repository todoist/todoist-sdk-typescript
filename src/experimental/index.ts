/**
 * `@todoist/sdk/experimental`: the SDK on the newest API version that orders by key
 * (API v1.11, for REST and Sync), where labels, folders and filters have order keys and no integer
 * order.
 * Its types can change in any minor release, so pin an exact SDK version. See `README.md`
 * in this folder.
 */
import { API_PROFILE, type ApiProfile } from '../clients/api-profile'
import { TodoistApi as DefaultTodoistApi, type TodoistApiOptions } from '../todoist-api'
import {
    FolderSchema,
    folderProfile,
    type AddFolderArgs,
    type Folder,
    type FolderMethods,
    type GetFoldersResponse,
    type JoinProjectResponse,
    type UpdateFolderArgs,
} from './folders'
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
    FilterSchema,
    SyncLabelSchema,
    SyncResponseSchema,
    WorkspaceFilterSchema,
    createCommand,
    syncProfile,
    type Filter,
    type FilterAddArgs,
    type FilterUpdateArgs,
    type FolderAddArgs,
    type LabelAddArgs,
    type LabelUpdateArgs,
    type SyncCommand,
    type SyncCommandType,
    type SyncCommandsMap,
    type SyncLabel,
    type SyncMethods,
    type SyncResponse,
    type WorkspaceFilter,
    type WorkspaceFilterAddArgs,
    type WorkspaceFilterUpdateArgs,
} from './sync'

export * from '../index'
export {
    FilterSchema,
    FolderSchema,
    LabelSchema,
    SyncLabelSchema,
    SyncResponseSchema,
    WorkspaceFilterSchema,
    createCommand,
}
export type {
    AddFolderArgs,
    AddLabelArgs,
    Filter,
    FilterAddArgs,
    FilterUpdateArgs,
    Folder,
    FolderAddArgs,
    GetFoldersResponse,
    GetLabelsResponse,
    JoinProjectResponse,
    Label,
    LabelAddArgs,
    LabelUpdateArgs,
    SyncCommand,
    SyncCommandType,
    SyncCommandsMap,
    SyncLabel,
    SyncResponse,
    UpdateFolderArgs,
    UpdateLabelArgs,
    WorkspaceFilter,
    WorkspaceFilterAddArgs,
    WorkspaceFilterUpdateArgs,
}

const EXPERIMENTAL_API_PROFILE: ApiProfile = {
    apiVersion: 'v1.11',
    ...folderProfile,
    ...labelProfile,
    ...syncProfile,
}

/**
 * The Todoist API client on API v1.11. It has every method of the default `TodoistApi`;
 * the label and folder methods and `sync` read and write order keys instead of the integer order.
 */
export type TodoistApi = Omit<
    DefaultTodoistApi,
    keyof (FolderMethods & LabelMethods & SyncMethods)
> &
    FolderMethods &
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
 * The Todoist API client on API v1.11, where labels have `orderKey` and no `order`, folders
 * have `defaultOrderKey` and no `defaultOrder` or `childOrder`, and personal and workspace filters
 * have `orderKey` and no `itemOrder`.
 *
 * - Pin an exact SDK version: these types can change in any minor release.
 * - A pagination cursor from `@todoist/sdk` is rejected here with HTTP 400, and the other way round.
 * - `sync()` also calls API v1.11: its labels and filters have `orderKey` and its folders
 *   `defaultOrderKey`, and only `createCommand` from this entry point checks the label, folder
 *   and filter commands.
 * - Compare order keys with `<` and `>`, never `localeCompare`, which orders case differently.
 * - A label's or filter's `orderKey` and a folder's `defaultOrderKey` can be `null`; such an item
 *   sorts last.
 * - A filter sent with a key that another filter already has is stored with a different key,
 *   after that one: read the key back from `sync()`.
 */
export const TodoistApi = ExperimentalTodoistApi as unknown as new (
    authToken: string,
    options?: TodoistApiOptions,
) => TodoistApi
