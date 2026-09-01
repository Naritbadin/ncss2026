export const STAFF_SELF_CHECKOUT_START_TIME = "16:00";
export const STAFF_SELF_CHECKOUT_START_MINUTES = 16 * 60;

export function staffCheckoutAvailableAt(date: string) {
  return `${date}T${STAFF_SELF_CHECKOUT_START_TIME}:00+07:00`;
}

type StaffCheckoutState = {
  isHoliday: boolean;
  minutes: number;
  timeIn: string | null;
  timeOut: string | null;
};

type StaffAdminEarlyCheckoutState = Omit<StaffCheckoutState, "isHoliday">;

export function staffAdminEarlyCheckoutDecision(state: StaffAdminEarlyCheckoutState) {
  if (state.timeIn && !state.timeOut && state.minutes < STAFF_SELF_CHECKOUT_START_MINUTES) {
    return { allowed: true as const };
  }
  return { allowed: false as const, reason: "NOT_ELIGIBLE" as const };
}

export function staffSelfCheckoutDecision(state: StaffCheckoutState) {
  if (state.isHoliday) {
    return { allowed: false as const, reason: "SCHOOL_HOLIDAY" as const };
  }
  if (!state.timeIn) {
    return { allowed: false as const, reason: "CHECK_IN_REQUIRED" as const };
  }
  if (state.timeOut) {
    return { allowed: false as const, reason: "ALREADY_CHECKED_OUT" as const };
  }
  if (state.minutes < STAFF_SELF_CHECKOUT_START_MINUTES) {
    return { allowed: false as const, reason: "TOO_EARLY" as const };
  }
  return { allowed: true as const };
}
