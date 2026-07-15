import { normalizeDateInput } from "./school-time.ts";

type EntryValue = FormDataEntryValue | null | undefined;

type IntegerOptions = {
  max?: number;
  min?: number;
};

type DecimalOptions = IntegerOptions & {
  maxDecimals?: number;
};

function invalid(field: string): never {
  throw new Error(`INVALID_${field}`);
}

function entryText(value: EntryValue, field: string) {
  if (value === null || value === undefined) return "";
  if (typeof value !== "string") invalid(field);
  return value.trim();
}

function normalizedDigits(value: string) {
  const thaiDigits = "๐๑๒๓๔๕๖๗๘๙";
  return value.replace(/[๐-๙]/g, (digit) => String(thaiDigits.indexOf(digit)));
}

export function optionalText(value: EntryValue, field: string, maxLength: number) {
  const result = entryText(value, field);
  if (!result) return null;
  if (!Number.isSafeInteger(maxLength) || maxLength < 1 || result.length > maxLength) invalid(field);
  return result;
}

export function requiredText(value: EntryValue, field: string, maxLength: number) {
  const result = optionalText(value, field, maxLength);
  if (!result) invalid(field);
  return result;
}

export function optionalInteger(value: EntryValue, field: string, options: IntegerOptions = {}) {
  const result = entryText(value, field);
  if (!result) return null;
  if (!/^-?\d+$/.test(result)) invalid(field);

  const number = Number(result);
  const min = options.min ?? Number.MIN_SAFE_INTEGER;
  const max = options.max ?? Number.MAX_SAFE_INTEGER;
  if (!Number.isSafeInteger(number) || number < min || number > max) invalid(field);
  return number;
}

export function requiredPositiveInteger(value: EntryValue, field: string, max = Number.MAX_SAFE_INTEGER) {
  const number = optionalInteger(value, field, { min: 1, max });
  if (number === null) invalid(field);
  return number;
}

export function optionalPositiveInteger(value: EntryValue, field: string, max = Number.MAX_SAFE_INTEGER) {
  return optionalInteger(value, field, { min: 1, max });
}

export function optionalDecimal(value: EntryValue, field: string, options: DecimalOptions = {}) {
  const raw = normalizedDigits(entryText(value, field));
  const result = /^-?\d+,\d+$/.test(raw) ? raw.replace(",", ".") : raw;
  if (!result) return null;
  if (!/^-?(?:\d+|\d*\.\d+)$/.test(result)) invalid(field);

  const fractionLength = result.split(".")[1]?.length ?? 0;
  const number = Number(result);
  const min = options.min ?? Number.MIN_SAFE_INTEGER;
  const max = options.max ?? Number.MAX_SAFE_INTEGER;
  const maxDecimals = options.maxDecimals ?? Number.MAX_SAFE_INTEGER;
  if (!Number.isFinite(number) || number < min || number > max || fractionLength > maxDecimals) invalid(field);
  return number;
}

export function optionalDate(value: EntryValue, field: string) {
  const result = entryText(value, field);
  if (!result) return null;
  const normalized = normalizeDateInput(result);
  if (!normalized) invalid(field);
  return normalized;
}

export function optionalCitizenId(value: EntryValue, field: string) {
  const result = normalizedDigits(entryText(value, field)).replace(/[ -]/g, "");
  if (!result) return null;
  if (!/^\d{13}$/.test(result)) invalid(field);
  return result;
}

export function optionalEmail(value: EntryValue, field: string) {
  const result = entryText(value, field).toLowerCase();
  if (!result) return null;
  if (result.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) invalid(field);
  return result;
}

export function optionalPhone(value: EntryValue, field: string) {
  const result = normalizedDigits(entryText(value, field));
  if (!result) return null;
  const digitCount = result.replace(/\D/g, "").length;
  if (result.length > 20 || digitCount < 6 || !/^\+?[0-9().\s-]+$/.test(result)) invalid(field);
  return result;
}

export function optionalThaiZipcode(value: EntryValue, field: string) {
  const result = normalizedDigits(entryText(value, field)).replace(/\s/g, "");
  if (!result) return null;
  if (!/^\d{5}$/.test(result)) invalid(field);
  return result;
}
