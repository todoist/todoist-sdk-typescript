import { ENDPOINT_REST_BACKUPS, ENDPOINT_REST_BACKUPS_DOWNLOAD } from '../consts/endpoints'
import { download, request } from '../transport/http-client'
import type { Backup, DownloadBackupArgs, GetBackupsArgs } from '../types/backups'
import type { FileResponse } from '../types/http'
import { validateBackupArray } from '../utils/validators'
import { BaseClient } from './base-client'

/**
 * Internal sub-client handling backup-domain endpoints.
 *
 * Instantiated by `TodoistApi`; every public backup method on
 * `TodoistApi` delegates here. See `todoist-api.ts` for user-facing
 * JSDoc.
 */
export class BackupClient extends BaseClient {
    async getBackups(args: GetBackupsArgs = {}): Promise<Backup[]> {
        const response = await request<unknown[]>({
            httpMethod: 'GET',
            baseUri: this.syncApiBase,
            relativePath: ENDPOINT_REST_BACKUPS,
            apiToken: this.authToken,
            customFetch: this.customFetch,
            customHeaders: this.customHeaders,
            payload: args,
        })
        return validateBackupArray(response.data)
    }

    async downloadBackup(args: DownloadBackupArgs): Promise<FileResponse> {
        return download({
            url: `${this.syncApiBase}${ENDPOINT_REST_BACKUPS_DOWNLOAD}`,
            query: { file: args.file },
            apiToken: this.authToken,
            sendToken: true,
            customHeaders: this.customHeaders,
            customFetch: this.customFetch,
        })
    }
}
