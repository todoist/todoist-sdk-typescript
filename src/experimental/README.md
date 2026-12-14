# Experimental entry point

`@todoist/sdk/experimental` is the SDK on the newest Todoist API version that orders by key. Todoist is moving from integer order fields to order keys: strings that sort items when compared as plain strings (fractional indexing). Each API version moves one more resource to keys and removes its integer order.

> **Warning:** the experimental entry point can change its types in any minor release of the SDK, each time it moves to a newer API version. Pin an exact SDK version when you use it. It ends at the next major release, which makes the default entry point use keys.

## Usage

It exports everything that `@todoist/sdk` exports. Only the `TodoistApi` client and the label, folder, filter and Sync types differ.

```typescript
import { TodoistApi, createCommand } from '@todoist/sdk/experimental'

const api = new TodoistApi('YOURTOKEN')

const { results } = await api.getLabels()
// Each label has an `orderKey` and no `order`.

await api.addLabel({ name: 'Errands', orderKey: 'a1V' })
await api.addFolder({ name: 'Design', workspaceId: '12345', defaultOrderKey: 'a1V' })

// Sync takes and returns keys too. Import createCommand from the experimental entry point.
await api.sync({
    commands: [
        createCommand('label_update', { id: '12345', orderKey: 'a0' }),
        createCommand('filter_add', { name: 'Work', query: '#Work', orderKey: 'a1V' }),
    ],
})
```

## What differs from `@todoist/sdk`

| What                                 | `@todoist/sdk`                       | `@todoist/sdk/experimental`                                              |
| ------------------------------------ | ------------------------------------ | ------------------------------------------------------------------------ |
| API version, for REST and Sync       | `/api/v1/` (templates: `/api/v1.6/`) | `/api/v1.11/`                                                            |
| `Label`                              | `order` (integer)                    | `orderKey` (string or `null`), no `order`                                |
| `addLabel`, `updateLabel`            | take `order`                         | take `orderKey`                                                          |
| Labels from `sync()` (`SyncLabel`)   | `order` (optional integer)           | `orderKey` (string or `null`), no `order`                                |
| `label_add`, `label_update` commands | take `itemOrder`                     | take `orderKey`                                                          |
| `label_update_orders` command        | available                            | not available: the API rejects it, so use `label_update` with `orderKey` |
| `Folder` (REST, Sync, `joinProject`) | `defaultOrder`, `childOrder`         | `defaultOrderKey` (string or `null`), no `defaultOrder` or `childOrder`  |
| `addFolder`, `updateFolder`          | take `defaultOrder`                  | take `defaultOrderKey`                                                   |
| `folder_add` command                 | takes `defaultOrder`, `childOrder`   | takes `defaultOrderKey` only                                             |
| `Filter`, `WorkspaceFilter` (Sync)   | `itemOrder` (integer)                | `orderKey` (string or `null`), no `itemOrder`                            |
| `filter_add`, `filter_update`        | take `itemOrder`                     | take `orderKey`                                                          |
| `workspace_filter_add`               | takes `itemOrder`                    | takes `orderKey`                                                         |
| `workspace_filter_update`            | takes `itemOrder`                    | takes `orderKey`                                                         |
| `filter_update_orders`               | available                            | not available: the API rejects it, so use `filter_update`                |
| `workspace_filter_update_orders`     | available                            | not available: the API rejects it, so use `workspace_filter_update`      |

These exports have the label, folder and filter shapes above, so import them from `@todoist/sdk/experimental`: `Label`, `LabelSchema`, `AddLabelArgs`, `UpdateLabelArgs`, `GetLabelsResponse`, `Folder`, `FolderSchema`, `AddFolderArgs`, `UpdateFolderArgs`, `GetFoldersResponse`, `JoinProjectResponse`, `Filter`, `FilterSchema`, `WorkspaceFilter`, `WorkspaceFilterSchema`, `SyncLabel`, `SyncLabelSchema`, `SyncResponse`, `SyncResponseSchema`, `LabelAddArgs`, `LabelUpdateArgs`, `FolderAddArgs`, `FilterAddArgs`, `FilterUpdateArgs`, `WorkspaceFilterAddArgs`, `WorkspaceFilterUpdateArgs`, `SyncCommandsMap`, `SyncCommandType`, `SyncCommand` and `createCommand`. Every other method and type is the same: the other resources return the same fields on both API versions.

## Things to know

The doc comment on the exported `TodoistApi` in `index.ts` repeats the version warning, the cursor and `sync()` rules, the key comparison, the `null` key and the filter key read-back, because only that comment ships with the package. Update both when one changes.

- A pagination cursor from one entry point is rejected by the other with HTTP 400. Start a new list instead.
- API v1.11 ignores an integer `order` sent for a label, or `defaultOrder` or `childOrder` sent for a folder, and API v1 ignores `orderKey` on labels and folders.
- In an incremental sync, a deleted label, folder or filter has `isDeleted: true`. Remove deleted items before you sort by key.
- `sync()` accepts any command, so only `createCommand` from `@todoist/sdk/experimental` checks the label, folder and filter command types. A command built with the default types still reaches the API: `label_update_orders`, `filter_update_orders`, `workspace_filter_update_orders` and `workspace_set_default_project_ordering` fail with a `TodoistSyncError`, and API v1.11 ignores `itemOrder` on the label and filter commands and `defaultOrder` and `childOrder` on `folder_add`.
- Without `orderKey`, `addLabel` puts the new label after the others. Without `defaultOrderKey`, `addFolder` does the same.
- `getFolders` returns folders ordered by ID, not by key: sort them by `defaultOrderKey`.
- `workspace_set_default_project_ordering` is not available: the API rejects it, so move a folder with `folder_update` and a workspace project with `project_update`, each with `defaultOrderKey`.
- A label's or filter's `orderKey` and a folder's `defaultOrderKey` can be `null`; such an item sorts last.
- A filter sent with a key that another filter already has is stored with a different key, after that one. Read the key back from `sync()`.
- To place a label, folder or filter between two others, give it a key that sorts between their keys as plain strings, for example `'a1' < 'a1V' < 'a2'`. Keys may only use `0-9`, `A-Z` and `a-z`. Compare keys with `<` and `>`, never with `localeCompare`, which orders upper and lower case differently.
