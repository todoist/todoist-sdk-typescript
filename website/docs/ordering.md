---
sidebar_label: Ordering
sidebar_position: 3
---

# Ordering

Todoist keeps projects, sections, tasks, labels, filters, folders and the Today view in an order that the user sets. This page explains how that order works, and how to read and change it with the SDK.

Todoist can store the order in two ways:

- **Integer order fields**, such as `childOrder`, `sectionOrder` and `itemOrder`. Each item has a whole number, and the list sorts by it. They still work in API v1.
- **Order keys**: short strings such as `a0`, `a1` and `a1V`, in an `orderKey` field. The list sorts by comparing the keys of its items. Order keys replace the integer fields.

## How Order Keys Work

Order keys use a technique called **fractional indexing**. Think of positions as numbers on a line. Between 1 and 2 there is always room for another number, such as 1.5, and between 1 and 1.5 there is room for 1.25. So you can place an item between any two others without changing the numbers of the items around it.

Order keys apply the same idea to strings, because a string never runs out of precision the way a floating-point number does. Between `a0` and `a1` there is `a0V`, and between `a0` and `a0V` there is `a0G`:

```text
a0 ──────────────────────────────────────────── a1
│                        a0V                     │
│            a0G                                 │
│      a08                                       │
```

Each new key takes the middle of the gap. A key grows by a character only when the gap runs out: inserting again and again just after `a0` gives `a0V`, `a0G`, `a08`, `a04`, `a02`, `a01`, then `a00V`.

### Why Not Integers

With integers, moving an item often means renumbering its siblings. Here the user moves `D` from the end of the list to the second position:

| Item | Integer order | Order key |
| --- | --- | --- |
| A | `1` | `a0` |
| **D (moved)** | `4` → **`2`** | `a3` → **`a0V`** |
| B | `2` → **`3`** | `a1` |
| C | `3` → **`4`** | `a2` |

With integers, three items change and need a write. With order keys, only the moved item changes. When two clients reorder the same list at the same time, integers overwrite each other's numbers; keys change only the items that moved.

### What a Key Looks Like

A key has an integer part and a fractional part:

```text
a 1 V
│ │ └── fractional part: places the key between a1 and a2
└─┴──── integer part: the letter says how many digits follow (a: 1, b: 2, ...)
```

- The integer part counts up as keys go to the end of the list: `a0`, `a1`, ..., `a9`, `aA`, ..., `az`, then `b00`. Upper-case letters count down before `a0`, for keys at the start of the list: `Zz` sorts just before `a0`.
- The fractional part is optional and never ends in `0`. That is why the API rejects `a10`: its fractional part is `0`.
- Digits are `0-9`, `A-Z` and `a-z`, in that order, which is the order of their character codes.

## How a List Sorts

A key orders an item among its siblings, such as the sections of one project.

- **Compare keys as plain strings**, by character code. `Zz` sorts before `a0`, because upper-case letters come before lower-case ones. Never use `localeCompare` or `Intl.Collator`: they put `a0` before `Zz`.
- **Break ties by id**, so the order is stable. Two siblings rarely share a key, but it can happen, for example when other clients still reorder with the integer fields.
- **Put items without a key last.** The server gives a new item a key when the request sends none. Projects in a workspace always have `orderKey: null`: sort them by `defaultOrderKey`.

[`compareOrderKeys`](./api/functions/compareOrderKeys) compares two keys and puts a missing key last:

```typescript
import { TodoistApi, compareOrderKeys } from '@todoist/sdk'

const api = new TodoistApi('YOUR_API_TOKEN')

// One page of sections. For a long list, pass `nextCursor` back as `cursor` to read every page.
const { results: sections } = await api.getSections({ projectId: 'PROJECT_ID' })
sections.sort((a, b) => compareOrderKeys(a.orderKey, b.orderKey) || (a.id < b.id ? -1 : 1))
```

The examples below reuse this `api` client and this sorted `sections` list.

## Making a Key

[`generateOrderKeyBetween(before, after)`](./api/functions/generateOrderKeyBetween) returns a key that sorts after `before` and before `after`. Pass the keys of the two items around the new position. `null` stands for the start or the end of the list.

```typescript
import { generateOrderKeyBetween, generateOrderKeysBetween } from '@todoist/sdk'

// At the end of the list
generateOrderKeyBetween(sections.at(-1)?.orderKey ?? null, null)

// At the start of the list
generateOrderKeyBetween(null, sections[0]?.orderKey ?? null)

// Between two items
generateOrderKeyBetween('a1', 'a2') // 'a1V'

// The first item of an empty list
generateOrderKeyBetween(null, null) // 'a0'
```

To place several items at once, [`generateOrderKeysBetween(before, after, count)`](./api/functions/generateOrderKeysBetween) returns `count` keys in increasing order, spread across the gap:

```typescript
generateOrderKeysBetween('a1', 'a2', 3) // ['a1G', 'a1V', 'a1l']
generateOrderKeysBetween(null, null, 3) // ['a0', 'a1', 'a2']
```

Both throw a `TodoistArgumentError` when the neighbors are equal or in the wrong order, and when the new key would be longer than 100 characters. `generateOrderKeysBetween` also throws one when `count` is not a whole number of 0 or more. [Edge Cases](#edge-cases) says what to do in each case.

## Writing a Key

Send the key with a Sync command. In this SDK, `project_add`, `project_update`, `section_add` and `section_update` take `orderKey`, and `folder_add` and `folder_update` take `defaultOrderKey`:

```typescript
import { createCommand } from '@todoist/sdk'

await api.sync({
    commands: [createCommand('section_update', { id: section.id, orderKey: newKey })],
})
```

`sync` throws a `TodoistSyncError` when a command fails, for example when a key is longer than 100 characters. The REST methods, such as `addSection` and `updateSection`, have no order key argument. [What Works Today](#what-works-today) lists each resource.

## Recipes

The helpers work on keys only. These recipes go from a position in a list to a key.

### Move an Item to a Position

Take the list in its current order, remove the item you move, and make a key between the items around the target position. Only the moved item gets a new key.

```typescript
import { createCommand, generateOrderKeyBetween } from '@todoist/sdk'

type Ordered = { id: string; orderKey?: string | null }

// `sorted` is the whole list in its current order. `targetIndex` counts
// positions in the list without the moved item: 0 is the start.
function keyForMove(sorted: Ordered[], movedId: string, targetIndex: number): string {
    const others = sorted.filter((item) => item.id !== movedId)
    const before = others[targetIndex - 1]?.orderKey ?? null
    const after = others[targetIndex]?.orderKey ?? null
    return generateOrderKeyBetween(before, after)
}

// Move the last section to the second position
const moved = sections.at(-1)
if (moved) {
    const orderKey = keyForMove(sections, moved.id, 1)
    await api.sync({ commands: [createCommand('section_update', { id: moved.id, orderKey })] })
}
```

This works when every item in the list has a key. If one has none, give the whole list new keys first.

### Give a Whole List New Keys

Use this when keys have grown too long, when two neighbors share a key, or when some items have no key. It takes keys from before the current first key, so no new key can collide with a key the list still holds while the commands run. It writes one command per item, so keep it for repairs. A Sync request takes at most 100 commands, so send them in batches.

```typescript
import { createCommand, generateOrderKeysBetween } from '@todoist/sdk'

// `sections` is the whole list, sorted as above.
const keys = generateOrderKeysBetween(null, sections[0]?.orderKey ?? null, sections.length)
const commands = sections.map((section, index) =>
    createCommand('section_update', { id: section.id, orderKey: keys[index] }),
)
for (let start = 0; start < commands.length; start += 100) {
    await api.sync({ commands: commands.slice(start, start + 100) })
}
```

Read the list again afterwards and check the order: the server also checks new keys against items the list does not show, such as archived sections, and moves a key that collides with one of them.

## Edge Cases

- **Neighbors in the wrong order.** The generate functions throw when `before` sorts after `after`. Check that the list was sorted with `compareOrderKeys`, not `localeCompare`, and that the arguments are in order.
- **Two neighbors with the same key.** There is no key between two equal keys, so the generate functions throw. Give the second of the two, in sorted order, a key between the shared key and the next key in the list, or give the whole list new keys.
- **Two clients that write into the same gap.** Both can make the same key, because the helpers always return the same key for the same neighbors. When a write uses a key that a sibling already has, the API keeps both items and stores the new one with another key right after the existing one. Read the list again after a write if you need the exact keys.
- **The key length limit.** The API accepts keys of up to 100 characters and rejects longer ones, and the generate functions throw rather than return a longer key. Keys grow when you insert many times into the same gap: 200 inserts in a row just before the same item give a key of about 40 characters. When that limit is reached, give the list new keys.
- **Malformed keys.** Keys follow the structure in [What a Key Looks Like](#what-a-key-looks-like). Only send keys made by the helpers. API v1 rejects some malformed keys, such as `a10`, but stores others, such as keys with `-` or `.`. A neighbor key like that can make the helpers return a key outside the gap.

## What Works Today

On API v1, Sync reads and writes keys for every resource below. REST reads them for most resources. REST create requests ignore them, and REST update requests ignore them or reject a request that sends only the key.

| Resource | Integer field | Key field | REST read | REST write | Sync read and write | In this SDK |
| --- | --- | --- | --- | --- | --- | --- |
| Projects | `child_order` | `order_key` | Yes | No | Yes | Reads `orderKey`; Sync commands take it |
| Projects in a workspace | `default_order` | `default_order_key` | Yes | No | Yes | Reads `defaultOrderKey`; `project_update` takes it |
| Sections | `section_order` | `order_key` | Yes | No | Yes | Reads `orderKey`; Sync commands take it |
| Folders | `default_order`, `child_order` | `default_order_key` | Yes | No | Yes | Reads `defaultOrderKey`; Sync commands take it |
| Tasks | `child_order` | `order_key` | Yes | No | Yes | No |
| Today order of tasks | `day_order` | `order_key` in `user_item_orders` | No | No | Yes: the `user_item_orders` resource and the `user_item_order_update` command | No |
| Labels | `order` (REST), `item_order` (Sync) | `order_key` | Yes | No | Yes | No |
| Filters | `item_order` | `order_key` | No endpoint | No endpoint | Yes | No |
| Workspace filters | `item_order` | `order_key` | No endpoint | No endpoint | Yes | No |

The SDK fields are the camelCase forms of the API fields: `order_key` is `orderKey`.
