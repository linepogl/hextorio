import { describe, expect, it } from 'vitest';
import { tryArray, tryBoolean, tryNumber, tryObject, tryString } from './_';

describe('tryNumber', () => {
	it('returns the value when given a number', () => {
		expect(tryNumber(42)).toBe(42);
		expect(tryNumber(0)).toBe(0);
		expect(tryNumber(-7.5)).toBe(-7.5);
	});

	it('returns undefined for non-number values', () => {
		expect(tryNumber('42')).toBeUndefined();
		expect(tryNumber(true)).toBeUndefined();
		expect(tryNumber(null)).toBeUndefined();
		expect(tryNumber(undefined)).toBeUndefined();
		expect(tryNumber({ n: 1 })).toBeUndefined();
		expect(tryNumber([1, 2])).toBeUndefined();
	});
});

describe('tryString', () => {
	it('returns the value when given a string', () => {
		expect(tryString('hello')).toBe('hello');
		expect(tryString('')).toBe('');
	});

	it('returns undefined for non-string values', () => {
		expect(tryString(42)).toBeUndefined();
		expect(tryString(null)).toBeUndefined();
	});
});

describe('tryBoolean', () => {
	it('returns the value when given a boolean', () => {
		expect(tryBoolean(true)).toBe(true);
		expect(tryBoolean(false)).toBe(false);
	});

	it('returns undefined for non-boolean values', () => {
		expect(tryBoolean(1)).toBeUndefined();
		expect(tryBoolean('true')).toBeUndefined();
		expect(tryBoolean(null)).toBeUndefined();
	});
});

describe('tryObject', () => {
	it('returns the value when given a plain object', () => {
		const obj = { a: 1 };
		expect(tryObject(obj)).toBe(obj);
	});

	it('returns undefined for null, arrays, and primitives', () => {
		expect(tryObject(null)).toBeUndefined();
		expect(tryObject([1, 2])).toBeUndefined();
		expect(tryObject('str')).toBeUndefined();
		expect(tryObject(42)).toBeUndefined();
	});
});

describe('tryArray', () => {
	it('returns the value when given an array', () => {
		const arr = [1, 'two', null];
		expect(tryArray(arr)).toBe(arr);
	});

	it('returns undefined for non-array values', () => {
		expect(tryArray({ length: 0 })).toBeUndefined();
		expect(tryArray('abc')).toBeUndefined();
		expect(tryArray(null)).toBeUndefined();
	});
});
