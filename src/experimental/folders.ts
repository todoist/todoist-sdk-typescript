import { z } from 'zod'
import type { ApiProfile } from '../clients/api-profile'
import type {
    AddFolderArgs as DefaultAddFolderArgs,
    GetFoldersArgs,
    GetFoldersResponse as DefaultGetFoldersResponse,
    UpdateFolderArgs as DefaultUpdateFolderArgs,
} from '../types/folders/requests'
import type { JoinProjectResponse as DefaultJoinProjectResponse } from '../types/projects/requests'
import { FolderSchema as DefaultFolderSchema } from '../types/sync/resources/folders'
import { createValidator } from '../utils/validators'

/** A folder, ordered by `defaultOrderKey`, with no `defaultOrder` or `childOrder`. */
export const FolderSchema = DefaultFolderSchema.omit({
    defaultOrder: true,
    childOrder: true,
}).extend({ defaultOrderKey: z.string().nullable() })
/** Represents a folder in a workspace. Folders sort by `defaultOrderKey`, a `null` key last. */
export type Folder = z.infer<typeof FolderSchema>

/** Response from retrieving folders. */
export type GetFoldersResponse = Omit<DefaultGetFoldersResponse, 'results'> & { results: Folder[] }

/** Arguments for creating a new folder. `defaultOrderKey` sets its position. */
export type AddFolderArgs = Omit<DefaultAddFolderArgs, 'defaultOrder' | 'childOrder'> & {
    defaultOrderKey?: string
}

/** Arguments for updating a folder. `defaultOrderKey` moves it. */
export type UpdateFolderArgs = Omit<DefaultUpdateFolderArgs, 'defaultOrder'> & {
    defaultOrderKey?: string
}

/** Response from joining a workspace project, with the key-ordered folder that holds it. */
export type JoinProjectResponse = Omit<DefaultJoinProjectResponse, 'folder'> & {
    folder: Folder | null
}

/** The folder part of the experimental API profile. The methods of `FolderMethods` return this shape. */
export const folderProfile: Pick<ApiProfile, 'folder'> = {
    folder: createValidator(FolderSchema) as unknown as ApiProfile['folder'],
}

/** The `TodoistApi` methods that return folders, with the key-ordered folder shapes. */
export type FolderMethods = {
    /**
     * Retrieves a paginated list of folders. The list is ordered by ID, so sort it by
     * `defaultOrderKey`.
     *
     * @param args - Filter parameters such as workspace ID.
     * @returns A promise that resolves to a paginated response of folders.
     */
    getFolders(args: GetFoldersArgs): Promise<GetFoldersResponse>
    /**
     * Retrieves a single folder by its ID.
     *
     * @param id - The unique identifier of the folder.
     * @returns A promise that resolves to the requested folder.
     */
    getFolder(id: string): Promise<Folder>
    /**
     * Creates a new folder.
     *
     * @param args - Folder creation parameters including name and workspace ID, and
     * `defaultOrderKey` for its position.
     * @param requestId - Optional custom identifier for the request.
     * @returns A promise that resolves to the created folder.
     */
    addFolder(args: AddFolderArgs, requestId?: string): Promise<Folder>
    /**
     * Updates an existing folder by its ID.
     *
     * @param id - The unique identifier of the folder to update.
     * @param args - Update parameters such as name, or `defaultOrderKey` to move it.
     * @param requestId - Optional custom identifier for the request.
     * @returns A promise that resolves to the updated folder.
     */
    updateFolder(id: string, args: UpdateFolderArgs, requestId?: string): Promise<Folder>
    /**
     * Joins a workspace project.
     *
     * Only used for workspaces: this endpoint is used to join a workspace project
     * by a workspace user.
     *
     * @param id - The unique identifier of the workspace project to join.
     * @param requestId - Optional custom identifier for the request.
     * @returns A promise that resolves to the full project data after joining.
     */
    joinProject(id: string, requestId?: string): Promise<JoinProjectResponse>
}
