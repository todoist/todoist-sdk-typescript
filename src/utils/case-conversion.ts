import {
    camelCaseKeys as camelCaseCoreKeys,
    type FieldNames,
    snakeCaseKeys as snakeCaseCoreKeys,
} from '@todoist/sdk-core'

/**
 * Fields, by their API name, whose value crosses case conversion untouched in both
 * directions; only the field name itself is converted. View options' `property_settings`
 * is keyed by opaque property IDs (`field:6Jf8VQXx`) and keeps attributes the SDK doesn't
 * know, which can hold IDs of their own, so no key inside it is safe to rename.
 * The reorder commands' `id_order_mapping` and `ids_to_orders` are keyed by object IDs,
 * which mix upper and lower case (`6Jf8VQXx` would be sent as `6_jf8_v_q_xx`).
 */
export const VERBATIM_FIELDS: ReadonlySet<string> = new Set([
    'property_settings',
    'id_order_mapping',
    'ids_to_orders',
])

/**
 * Converts object keys from snake_case to camelCase recursively, with sdk-core's
 * conversion. A key with a non-ASCII character, such as an emoji in a reactions
 * map, is kept as it is.
 *
 * @param obj - The value to convert.
 * @param options.opaqueKeyMaps - Top-level fields whose value is a map keyed by
 * identifiers rather than field names, such as the Sync API's `sync_status`
 * (keyed by command UUID). Those identifiers are kept exactly as received, since
 * camel-casing would rewrite them; the map's values are still converted.
 */
export function camelCaseKeys<T>(
    obj: T,
    { opaqueKeyMaps }: { opaqueKeyMaps?: FieldNames } = {},
): T {
    return camelCaseCoreKeys(obj, { verbatimKeys: VERBATIM_FIELDS, opaqueKeyMaps }) as T
}

/**
 * Converts object keys from camelCase to snake_case recursively, with sdk-core's
 * conversion.
 */
export function snakeCaseKeys<T>(obj: T): T {
    return snakeCaseCoreKeys(obj, { verbatimKeys: VERBATIM_FIELDS }) as T
}
