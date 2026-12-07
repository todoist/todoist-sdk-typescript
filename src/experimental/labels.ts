import { z } from 'zod'
import type {
    AddLabelArgs as DefaultAddLabelArgs,
    UpdateLabelArgs as DefaultUpdateLabelArgs,
} from '../types/labels/requests'
import { LabelSchema as DefaultLabelSchema } from '../types/labels/types'

/** A label from API v1.8: ordered by `orderKey`, with no integer `order`. */
export const LabelSchema = DefaultLabelSchema.omit({ order: true }).extend({
    orderKey: z.string(),
})
/**
 * Represents a label in Todoist. Labels sort by comparing `orderKey` as plain strings.
 * @see https://developer.todoist.com/api/v1/#tag/Labels
 */
export type Label = z.infer<typeof LabelSchema>

/** Response from retrieving labels. */
export type GetLabelsResponse = {
    results: Label[]
    nextCursor: string | null
}

/** Arguments for creating a new label. `orderKey` sets its position. */
export type AddLabelArgs = Omit<DefaultAddLabelArgs, 'order'> & { orderKey?: string }

/** Arguments for updating a label. `orderKey` moves it. */
export type UpdateLabelArgs = Omit<DefaultUpdateLabelArgs, 'order'> & { orderKey?: string }
