type DateRange = {
  endsOn: string;
  startsOn: string;
};

type AcademicRange = DateRange & {
  academicYearId: number;
};

export function doDateRangesOverlap(left: DateRange, right: DateRange) {
  return left.startsOn <= right.endsOn && left.endsOn >= right.startsOn;
}

export function isSdqRoundConfigurationValid(
  round: AcademicRange,
  academicYear: AcademicRange,
  term?: AcademicRange | null,
) {
  if (
    round.academicYearId !== academicYear.academicYearId
    || round.endsOn < round.startsOn
    || round.startsOn < academicYear.startsOn
    || round.endsOn > academicYear.endsOn
  ) {
    return false;
  }

  return !term || (
    term.academicYearId === academicYear.academicYearId
    && round.startsOn >= term.startsOn
    && round.endsOn <= term.endsOn
  );
}
