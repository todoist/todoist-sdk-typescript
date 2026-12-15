import { z } from 'zod'
import type { ApiProfile } from '../clients/api-profile'
import type {
    FilterAddArgs as DefaultFilterAddArgs,
    FilterUpdateArgs as DefaultFilterUpdateArgs,
    FolderAddArgs as DefaultFolderAddArgs,
    LabelAddArgs as DefaultLabelAddArgs,
    LabelUpdateArgs as DefaultLabelUpdateArgs,
    SyncCommandsMap as DefaultSyncCommandsMap,
    WorkspaceFilterAddArgs as DefaultWorkspaceFilterAddArgs,
    WorkspaceFilterUpdateArgs as DefaultWorkspaceFilterUpdateArgs,
} from '../types/sync/commands'
import type { SyncRequest } from '../types/sync/request'
import { FilterSchema as DefaultFilterSchema } from '../types/sync/resources/filters'
import { SyncLabelSchema as DefaultSyncLabelSchema } from '../types/sync/resources/labels'
import { WorkspaceFilterSchema as DefaultWorkspaceFilterSchema } from '../types/sync/resources/workspace-filters'
import { SyncResponseSchema as DefaultSyncResponseSchema } from '../types/sync/response'
import { createCommand as defaultCreateCommand } from '../utils/sync-helpers'
import { createValidator } from '../utils/validators'
import { FolderSchema } from './folders'
import { LabelSchema } from './labels'

/** A label returned by the Sync API: ordered by `orderKey`, like {@link LabelSchema}. */
export const SyncLabelSchema = DefaultSyncLabelSchema.omit({ order: true }).extend({
    orderKey: LabelSchema.shape.orderKey,
})
/** Represents a label returned by the Sync API. */
export type SyncLabel = z.infer<typeof SyncLabelSchema>

/** A personal filter, ordered by `orderKey`, with no `itemOrder`. */
export const FilterSchema = DefaultFilterSchema.omit({ itemOrder: true }).extend({
    orderKey: z.string().nullable(),
})
/** Represents a personal filter. Filters sort by `orderKey`, a `null` key last. */
export type Filter = z.infer<typeof FilterSchema>

/** A workspace filter, ordered by `orderKey`, with no `itemOrder`. */
export const WorkspaceFilterSchema = DefaultWorkspaceFilterSchema.omit({ itemOrder: true }).extend({
    orderKey: FilterSchema.shape.orderKey,
})
/** Represents a workspace filter. Filters sort by `orderKey`, a `null` key last. */
export type WorkspaceFilter = z.infer<typeof WorkspaceFilterSchema>

export const SyncResponseSchema = DefaultSyncResponseSchema.extend({
    labels: z.array(SyncLabelSchema).optional(),
    folders: z.array(FolderSchema).optional(),
    filters: z.array(FilterSchema).optional(),
    workspaceFilters: z.array(WorkspaceFilterSchema).optional(),
})
export type SyncResponse = z.infer<typeof SyncResponseSchema>

/** Arguments for the `label_add` command. `orderKey` sets its position. */
export type LabelAddArgs = Omit<DefaultLabelAddArgs, 'itemOrder'> & { orderKey?: string }

/** Arguments for the `label_update` command. `orderKey` moves it. */
export type LabelUpdateArgs = Omit<DefaultLabelUpdateArgs, 'itemOrder'> & { orderKey?: string }

/** Arguments for the `folder_add` command. `defaultOrderKey` sets its position. */
export type FolderAddArgs = Omit<DefaultFolderAddArgs, 'childOrder' | 'defaultOrder'>

/** Arguments for the `filter_add` command. `orderKey` sets its position. */
export type FilterAddArgs = Omit<DefaultFilterAddArgs, 'itemOrder'> & { orderKey?: string }

/** Arguments for the `filter_update` command. `orderKey` moves it. */
export type FilterUpdateArgs = Omit<DefaultFilterUpdateArgs, 'itemOrder'> & { orderKey?: string }

/** Arguments for the `workspace_filter_add` command. `orderKey` sets its position. */
export type WorkspaceFilterAddArgs = Omit<DefaultWorkspaceFilterAddArgs, 'itemOrder'> & {
    orderKey?: string
}

/** Arguments for the `workspace_filter_update` command. `orderKey` moves it. */
export type WorkspaceFilterUpdateArgs = Omit<DefaultWorkspaceFilterUpdateArgs, 'itemOrder'> & {
    orderKey?: string
}

/**
 * Maps each Sync API command type string to its corresponding argument type.
 * API v1.11 has no `label_update_orders`, `filter_update_orders`, `workspace_filter_update_orders`
 * or `workspace_set_default_project_ordering`: set `orderKey` via `label_update`, `filter_update`
 * and `workspace_filter_update`, and `defaultOrderKey` via `folder_update` and `project_update`.
 */
export type SyncCommandsMap = Omit<
    DefaultSyncCommandsMap,
    | 'filter_add'
    | 'filter_update'
    | 'filter_update_orders'
    | 'folder_add'
    | 'label_add'
    | 'label_update'
    | 'label_update_orders'
    | 'workspace_filter_add'
    | 'workspace_filter_update'
    | 'workspace_filter_update_orders'
    | 'workspace_set_default_project_ordering'
> & {
    filter_add: FilterAddArgs
    filter_update: FilterUpdateArgs
    folder_add: FolderAddArgs
    label_add: LabelAddArgs
    label_update: LabelUpdateArgs
    workspace_filter_add: WorkspaceFilterAddArgs
    workspace_filter_update: WorkspaceFilterUpdateArgs
}

/**
 * All known Sync API command type strings.
 */
export type SyncCommandType = keyof SyncCommandsMap

/**
 * A strongly-typed Sync API command. For unknown command types, `args` falls back to
 * `Record<string, unknown>`.
 */
export type SyncCommand<Type extends SyncCommandType | string = string> = {
    type: Type
    uuid: string
    args: Type extends SyncCommandType ? SyncCommandsMap[Type] : Record<string, unknown>
    tempId?: string
}

/**
 * Creates a strongly-typed Sync API command with an auto-generated UUID.
 * Use this one, not the `createCommand` from `@todoist/sdk`: `sync()` accepts any command,
 * so only this one checks the label, folder and filter commands that API v1.11 takes.
 *
 * @param type - The command type (e.g. `'item_add'`, `'label_update'`).
 * @param args - The command arguments, constrained by the command type.
 * @param tempId - Optional temporary ID for referencing the created resource in subsequent commands.
 * @returns A fully formed `SyncCommand` ready to include in a sync request.
 */
export const createCommand = defaultCreateCommand as unknown as <T extends SyncCommandType>(
    type: T,
    args: SyncCommandsMap[T],
    tempId?: string,
) => SyncCommand<T>

/** The Sync part of the experimental API profile. The method of `SyncMethods` returns this shape. */
export const syncProfile: Pick<ApiProfile, 'syncResponse'> = {
    syncResponse: createValidator(SyncResponseSchema) as unknown as ApiProfile['syncResponse'],
}

/** The `TodoistApi` Sync method, with the key-ordered label, folder and filter shapes. */
export type SyncMethods = {
    /**
     * Executes a raw Sync API request.
     *
     * This method provides direct access to the Sync API, allowing you to send
     * strongly-typed commands and request specific resource types.
     *
     * @param syncRequest - The sync request payload containing commands and/or resource types.
     * @param requestId - Optional custom identifier for the request.
     * @returns A promise that resolves to the sync response.
     * @throws TodoistSyncError if any command failed. The Sync API applies commands
     * independently, so the error's `syncStatus` (keyed by command `uuid`) and
     * `tempIdMapping` (keyed by command `tempId`) report the commands that were
     * applied regardless.
     *
     * @example
     * ```typescript
     * import { createCommand } from '@todoist/sdk/experimental'
     *
     * const response = await api.sync({
     *     commands: [createCommand('label_add', { name: 'Errands', orderKey: 'a1V' })],
     *     resourceTypes: ['labels'],
     *     syncToken: '*',
     * })
     * ```
     */
    sync(syncRequest: SyncRequest, requestId?: string): Promise<SyncResponse>
}
