export function strictFormNumber(formData: FormData, name: string) {
  const value = formData.get(name);

  if (typeof value !== "string" || !value.trim()) {
    return Number.NaN;
  }

  return Number(value);
}
