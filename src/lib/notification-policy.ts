export const NOTIFICATION_SLOTS = {
  "check-in": "08:00",
  homeroom: "08:30",
  "morning-summary": "09:00",
  "check-out": "18:00",
} as const;

export type NotificationSlot = keyof typeof NOTIFICATION_SLOTS;

export function notificationSlotIsDue(slot: NotificationSlot, time: string) {
  const [hour, minute] = NOTIFICATION_SLOTS[slot].split(":").map(Number);
  const [currentHour, currentMinute] = time.split(":").map(Number);
  const elapsed = currentHour * 60 + currentMinute - hour * 60 - minute;
  return elapsed >= 0 && elapsed < 15;
}

export function notificationSchoolDay(dayType: string | null, weekend: boolean) {
  return dayType === "school_day" || (dayType !== "holiday" && !weekend);
}

export function shouldRemindCheckIn(timeIn: string | null, status: string | null) {
  return !timeIn && !status;
}

export function shouldRemindCheckOut(timeIn: string | null, timeOut: string | null) {
  return Boolean(timeIn) && !timeOut;
}
