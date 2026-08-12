export type StaffRole = "admin" | "teacher" | "executive";

export type StaffHomePath = "/executive" | "/teacher";

export function staffHomePathForRole(role: StaffRole): StaffHomePath {
  return role === "executive" ? "/executive" : "/teacher";
}
