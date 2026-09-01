export function activeStaffOnDateSql(dateParameter = "date") {
  return `COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
    AND (u.role<>'trainee' OR (
      t.training_starts_on<=:${dateParameter}
      AND t.training_ends_on>=:${dateParameter}
    ))`;
}

export function activeStaffInRangeSql(startParameter = "monthStart", endParameter = "monthEnd") {
  return `COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
    AND (u.role<>'trainee' OR (
      t.training_starts_on<:${endParameter}
      AND t.training_ends_on>=:${startParameter}
    ))`;
}
