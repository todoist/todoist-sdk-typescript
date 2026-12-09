import { z } from 'zod'
import type { ApiProfile } from '../clients/api-profile'
import type {
    AddLabelArgs as DefaultAddLabelArgs,
    GetLabelsArgs,
    GetLabelsResponse as DefaultGetLabelsResponse,
    SearchLabelsArgs,
    UpdateLabelArgs as DefaultUpdateLabelArgs,
} from '../types/labels/requests'
import { LabelSchema as DefaultLabelSchema } from '../types/labels/types'
import { createValidator } from '../utils/validators'

/** A label from API v1.8: ordered by `orderKey`, with no integer `order`. */
export const LabelSchema = DefaultLabelSchema.omit({ order: true }).extend({
    orderKey: z.string().nullable(),
})
/**
 * Represents a label in Todoist. Labels sort by comparing `orderKey` as plain strings; a label
 * with a `null` key sorts last.
 */
export type Label = z.infer<typeof LabelSchema>

/** Response from retrieving labels. */
export type GetLabelsResponse = Omit<DefaultGetLabelsResponse, 'results'> & { results: Label[] }

/** Arguments for creating a new label. `orderKey` sets its position. */
export type AddLabelArgs = Omit<DefaultAddLabelArgs, 'order'> & { orderKey?: string }

/** Arguments for updating a label. `orderKey` moves it. */
export type UpdateLabelArgs = Omit<DefaultUpdateLabelArgs, 'order'> & { orderKey?: string }

/** The label part of the experimental API profile. The methods of `LabelMethods` return this shape. */
export const labelProfile: Pick<ApiProfile, 'label'> = {
    label: createValidator(LabelSchema) as unknown as ApiProfile['label'],
}

/** The `TodoistApi` label methods, with the key-ordered label shapes. */
export type LabelMethods = {
    /**
     * Retrieves a label by its ID.
     *
     * @param id - The unique identifier of the label.
     * @returns A promise that resolves to the requested label.
     */
    getLabel(id: string): Promise<Label>
    /**
     * Retrieves all labels. A cursor from the default entry point is rejected.
     *
     * @param args - Optional filter parameters.
     * @returns A promise that resolves to an array of labels.
     */
    getLabels(args?: GetLabelsArgs): Promise<GetLabelsResponse>
    /**
     * Searches labels by name.
     *
     * @param args - Search parameters including the query string.
     * @returns A promise that resolves to a paginated response of labels.
     */
    searchLabels(args: SearchLabelsArgs): Promise<GetLabelsResponse>
    /**
     * Adds a new label.
     *
     * @param args - Label creation parameters such as name, and `orderKey` for its position.
     * @param requestId - Optional custom identifier for the request.
     * @returns A promise that resolves to the created label.
     */
    addLabel(args: AddLabelArgs, requestId?: string): Promise<Label>
    /**
     * Updates an existing label by its ID.
     *
     * @param id - The unique identifier of the label to update.
     * @param args - Update parameters such as name, color, or `orderKey` to move it.
     * @param requestId - Optional custom identifier for the request.
     * @returns A promise that resolves to the updated label.
     */
    updateLabel(id: string, args: UpdateLabelArgs, requestId?: string): Promise<Label>
}
