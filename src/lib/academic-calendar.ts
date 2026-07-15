type AcademicPreparationRange = {
  endsOn: string;
  startsOn: string;
  term1EndsOn: string;
  term1StartsOn: string;
  term2EndsOn: string;
  term2StartsOn: string;
};

export function isDateRangeWithin(
  parentStartsOn: string,
  parentEndsOn: string,
  startsOn: string,
  endsOn: string,
) {
  return parentStartsOn <= startsOn && startsOn <= endsOn && endsOn <= parentEndsOn;
}

export function isAcademicPreparationRangeValid(range: AcademicPreparationRange) {
  return (
    isDateRangeWithin(range.startsOn, range.endsOn, range.term1StartsOn, range.term1EndsOn) &&
    isDateRangeWithin(range.startsOn, range.endsOn, range.term2StartsOn, range.term2EndsOn) &&
    range.term1EndsOn < range.term2StartsOn
  );
}
