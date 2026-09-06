export const incomingDocumentUrgencies = { normal: "ปกติ", urgent: "ด่วน", very_urgent: "ด่วนมาก", most_urgent: "ด่วนที่สุด" } as const;
export type IncomingDocumentUrgency = keyof typeof incomingDocumentUrgencies;
export function parseDocumentUrgency(value: unknown): IncomingDocumentUrgency {
  const key = value == null || value === "" ? "normal" : String(value);
  if (!Object.hasOwn(incomingDocumentUrgencies, key)) throw new Error("INVALID_DOCUMENT_URGENCY");
  return key as IncomingDocumentUrgency;
}
