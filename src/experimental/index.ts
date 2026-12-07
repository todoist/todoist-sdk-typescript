/**
 * `@todoist/sdk/experimental`: the SDK on the newest API version that orders by key
 * (API v1.8), where labels have `orderKey` and no integer `order`. Its types can change in
 * any minor release. See the "Experimental entry point" guide.
 */
import { API_PROFILE, type ApiProfile } from '../clients/api-profile'
import { TodoistApi as DefaultTodoistApi, type TodoistApiOptions } from '../todoist-api'
import type { GetLabelsArgs, SearchLabelsArgs } from '../types/labels/requests'
import { createValidator } from '../utils/validators'
import {
    LabelSchema,
    type AddLabelArgs,
    type GetLabelsResponse,
    type Label,
    type UpdateLabelArgs,
} from './labels'

export * from '../index'
export { LabelSchema }
export type { AddLabelArgs, GetLabelsResponse, Label, UpdateLabelArgs }

const labelValidators = createValidator(LabelSchema)
const EXPERIMENTAL_API_PROFILE: ApiProfile = {
    apiVersion: 'v1.8',
    // The label methods of the TodoistApi type below return this shape.
    validateLabel: labelValidators.validate as unknown as ApiProfile['validateLabel'],
    validateLabelArray:
        labelValidators.validateArray as unknown as ApiProfile['validateLabelArray'],
}

type KeyOrderedLabelMethods = 'getLabel' | 'getLabels' | 'searchLabels' | 'addLabel' | 'updateLabel'

/**
 * The Todoist API client on API v1.8. It has every method of the default `TodoistApi`;
 * the label methods read and write `orderKey` instead of `order`.
 */
export type TodoistApi = Omit<DefaultTodoistApi, KeyOrderedLabelMethods> & {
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

export const TodoistApi = ExperimentalTodoistApi as unknown as new (
    authToken: string,
    options?: TodoistApiOptions,
) => TodoistApi
