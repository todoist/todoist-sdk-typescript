---
sidebar_label: Ordering
sidebar_position: 3
---

# Ordering

Todoist keeps projects, sections, tasks, labels, filters and folders in an order that the user sets. This page explains how that order works, and how to read and change it with the SDK.

Todoist can store the order in two ways:

- **Integer order fields**, such as `childOrder`, `sectionOrder` and `itemOrder`. Each item has a whole number, and the list sorts by it. They still work in API v1.
- **Order keys**: short strings such as `a0`, `a1` and `a1V`, in an `orderKey` field. The list sorts by comparing the keys of its items. Order keys replace the integer fields.

## How Order Keys Work

Order keys use a technique called **fractional indexing**. Think of positions as numbers on a line. Between 1 and 2 there is always room for another number, such as 1.5, and between 1 and 1.5 there is room for 1.25. So you can place an item between any two others without changing the numbers of the items around it.

Order keys apply the same idea to strings. Between `a0` and `a1` there is `a0V`, and between `a0` and `a0V` there is `a0G`:

```text
a0 ──────────────────────────────────────────── a1
│                        a0V                     │
│            a0G                                 │
│      a08                                       │
```

Each new key takes the middle of the gap. A key grows by a character only when the gap runs out: inserting again and again just after `a0` gives `a0V`, `a0G`, `a08`, `a04`, `a02`, `a01`, then `a00V`.

### Why Strings, Not Decimal Numbers

A floating-point number has a fixed number of digits, so a gap can only be halved so many times. Insert just after the same item again and again, and after 52 inserts there is no number left between the two neighbors: the new position rounds to one of them.

A string has no fixed length. When a gap gets small, the new key gets one character longer. The API accepts keys of up to 100 characters, which allows hundreds of inserts into the same gap, and a list that reaches the limit can [get new keys](#give-a-whole-list-new-keys).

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
- **Put items without a key last.** `orderKey` can be missing, for example on a deleted item.
- **Projects in a workspace sort by `defaultOrderKey`**, not `orderKey`. Compare it the same way.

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

To write a key, send a Sync command. In this SDK, `project_add`, `project_update`, `section_add` and `section_update` take `orderKey`. `project_update` also takes `defaultOrderKey`, for projects in a workspace, and `folder_add` and `folder_update` take `defaultOrderKey`:

```typescript
import { createCommand } from '@todoist/sdk'

await api.sync({
    commands: [createCommand('section_update', { id: section.id, orderKey: newKey })],
})
```

`sync` throws a `TodoistSyncError` when a command fails, for example when a key is longer than 100 characters.

A task's place in the user's day has its own command, described in [Day Order](#day-order).

## Day Order

A day order key is a task's place in the user's own order of tasks within a day. It works differently from the keys above:

- **It belongs to one user.** A task's order in a shared project is the same for everyone on the project. A day order key is visible only to the user who set it.
- **It is not a field on the task.** Each key is a row in the `user_item_orders` Sync resource, with the task's `itemId`, a `scope` of `day` and the `orderKey`. The row holds no date. A task that never had a day order key has no row.
- **All of the user's rows share one set of keys.** Rows of tasks on other days, and of completed and deleted tasks, stay in the resource, and the server checks a new key against all of them. On a collision it stores a different key after the existing one (see [Edge Cases](#edge-cases)), which can put the task after the next task in the day. Read the rows again after a write and check the order.

To only show a day in the user's order, you don't need the keys. Each task has a `dayOrder`, its place in this order as a whole number, or `-1` if it has none. Pass the day's tasks to `sortTasks`:

```typescript
import { sortTasks } from '@todoist/sdk'

const sorted = sortTasks(tasks, { defaultOrder: 'DAY_ORDER_FIRST' })
```

To move a task, you need the keys. Read the rows with `sync` and compare the keys of the tasks:

```typescript
import { compareOrderKeys } from '@todoist/sdk'

const { userItemOrders = [] } = await api.sync({
    resourceTypes: ['user_item_orders'],
    syncToken: '*',
})
const dayOrderKeys = new Map(
    userItemOrders.filter((row) => row.scope === 'day').map((row) => [row.itemId, row.orderKey]),
)

// `tasks` is the list of tasks of one day
tasks.sort(
    (a, b) =>
        compareOrderKeys(dayOrderKeys.get(a.id), dayOrderKeys.get(b.id)) || (a.id < b.id ? -1 : 1),
)
```

To place a task in the day, pass the day order keys to `keyForMove` from [Move an Item to a Position](#move-an-item-to-a-position), and send the new key with `user_item_order_update`. Unlike the other keys, many tasks have no day order key: a new task has none. Before you move a task in a day where some tasks have no key, [give the day its first keys](#give-a-day-its-first-keys).

```typescript
import { createCommand } from '@todoist/sdk'

// Move `task` to the start of the day
const dayList = tasks.map((dayTask) => ({
    id: dayTask.id,
    orderKey: dayOrderKeys.get(dayTask.id),
}))
const newKey = keyForMove(dayList, task.id, 0)
await api.sync({
    commands: [
        createCommand('user_item_order_update', {
            itemId: task.id,
            scope: 'day',
            orderKey: newKey,
        }),
    ],
})
```

An `orderKey` of `null` clears the task's day order key. A full sync leaves out cleared rows. An incremental sync, which passes the `syncToken` of an earlier sync, returns them with `isDeleted: true` and `orderKey: null`: delete their entries from the map.

The integer `day_orders` resource and the `item_update_day_orders` command still work in API v1, but the API reference marks `day_orders` as deprecated in favor of `user_item_orders`.

### Give a Day Its First Keys

Give the keys in the order the user sees the tasks now, not sorted by day order key: the sort above puts the tasks without a key last, and the user may see them elsewhere. Every task of the day gets a new key, including those that had one. Take the keys from before the smallest key among all of the user's rows, so that no new key equals the key of another row. Send at most 100 commands per request.

```typescript
import { compareOrderKeys, createCommand, generateOrderKeysBetween } from '@todoist/sdk'

// `userItemOrders` is every row, from the full sync above.
// `shownTasks` is the list of tasks of one day, in the order the user sees them.
const smallestKey = userItemOrders.map((row) => row.orderKey).sort(compareOrderKeys)[0] ?? null
const keys = generateOrderKeysBetween(null, smallestKey, shownTasks.length)
const commands = shownTasks.map((shownTask, index) =>
    createCommand('user_item_order_update', {
        itemId: shownTask.id,
        scope: 'day',
        orderKey: keys[index],
    }),
)
for (let start = 0; start < commands.length; start += 100) {
    await api.sync({ commands: commands.slice(start, start + 100) })
}
```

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

### Give a Whole List New Keys

Use this when keys have grown too long, or when two neighbors share a key. It takes keys from before the current first key, so no new key can collide with a key the list still holds while the commands run. It writes one command per item, so keep it for repairs. A Sync request takes at most 100 commands, so send them in batches.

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
- **Malformed keys.** Keys follow the structure in [What a Key Looks Like](#what-a-key-looks-like). Only send keys made by the helpers. A malformed neighbor key can make the helpers return a key outside the gap.

## Moving From the Integer Order Fields

Every item already has an order key, and the keys give the same order as the integer fields. There is no data to move: only your code changes. For projects, sections and folders, whose keys this SDK reads and writes:

1. **Sort by key.** Sort the list with `compareOrderKeys`, as in [How a List Sorts](#how-a-list-sorts), instead of by `childOrder` or `sectionOrder`.
2. **Write keys.** When the user moves an item, send its new key with a Sync command, as in [Move an Item to a Position](#move-an-item-to-a-position), instead of new integer values for the item and its siblings.

The integer fields still work in API v1. Code that orders tasks or labels keeps using them until this SDK supports their keys.
