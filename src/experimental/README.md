# Experimental entry point

`@todoist/sdk/experimental` is the SDK on the newest Todoist API version that orders by key. Todoist is moving from integer order fields to order keys: strings that sort items when compared as plain strings (fractional indexing). Each API version moves one more resource to keys and removes its integer order.

> **Warning:** the experimental entry point can change its types in any minor release of the SDK, each time it moves to a newer API version. Pin an exact SDK version when you use it. It ends at the next major release, which makes the default entry point use keys.

## Usage

It exports everything that `@todoist/sdk` exports. Only the `TodoistApi` client and the label types differ.

```typescript
import { TodoistApi } from '@todoist/sdk/experimental'

const api = new TodoistApi('YOURTOKEN')

const { results } = await api.getLabels()
// Each label has an `orderKey` and no `order`.

await api.addLabel({ name: 'Errands', orderKey: 'a1V' })
```

## What differs from `@todoist/sdk`

| What                                                                  | `@todoist/sdk`                       | `@todoist/sdk/experimental`                             |
| --------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------- |
| API version for REST methods                                          | `/api/v1/` (templates: `/api/v1.6/`) | `/api/v1.8/`                                            |
| API version for `sync()`                                              | `/api/v1/`                           | `/api/v1/`: labels from `sync()` keep the default shape |
| `Label`                                                               | `order` (integer)                    | `orderKey` (string or `null`), no `order`               |
| `addLabel`, `updateLabel`                                             | take `order`                         | take `orderKey`                                         |
| `LabelSchema`, `AddLabelArgs`, `UpdateLabelArgs`, `GetLabelsResponse` | integer shapes                       | key shapes                                              |

Every other method and type is the same: the other resources return the same fields on both API versions.

## Things to know

The doc comment on the exported `TodoistApi` in `index.ts` repeats the version warning, the cursor and `sync()` rules, the key comparison and the `null` key, because only that comment ships with the package. Update both when one changes.

- A pagination cursor from one entry point is rejected by the other with HTTP 400. Start a new list instead.
- API v1.8 ignores an integer `order` sent to it, and API v1 ignores `orderKey`.
- Without `orderKey`, `addLabel` puts the new label after the others.
- A label's `orderKey` can be `null`; such a label sorts last.
- To place a label between two others, give it a key that sorts between their keys as plain strings, for example `'a1' < 'a1V' < 'a2'`. Keys may only use `0-9`, `A-Z` and `a-z`. Compare keys with `<` and `>`, never with `localeCompare`, which orders upper and lower case differently.
