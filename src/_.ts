export type JsonPrimitive = string | number | boolean | null;
export interface JsonObject extends Readonly<Record<string, JsonValue>> {}
export interface JsonArray extends ReadonlyArray<JsonValue> {}
export type JsonValue = JsonPrimitive | JsonArray | JsonObject;

export function tryNumber(input?: JsonValue): number | undefined {
	return 'number' === typeof input ? input : undefined;
}

export function tryString(input?: JsonValue): string | undefined {
	return 'string' === typeof input ? input : undefined;
}

export function tryBoolean(input?: JsonValue): boolean | undefined {
	return 'boolean' === typeof input ? input : undefined;
}

export function tryObject(input?: JsonValue): JsonObject | undefined {
	return 'object' === typeof input && null !== input && !Array.isArray(input) ? (input as JsonObject) : undefined;
}

export function tryArray(input?: JsonValue): JsonArray | undefined {
	return Array.isArray(input) ? (input as JsonArray) : undefined;
}

export function isDefined<T>(input?: T): input is T {
	return undefined !== input;
}
