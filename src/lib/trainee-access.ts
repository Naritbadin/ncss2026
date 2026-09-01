export type TraineePlacementState =
  | "active"
  | "dates-required"
  | "invalid-range"
  | "not-started"
  | "ended";

type TraineePlacementInput = {
  startsOn: string | null;
  endsOn: string | null;
  today: string;
};

export function traineePlacementState({
  startsOn,
  endsOn,
  today,
}: TraineePlacementInput): TraineePlacementState {
  if (!startsOn || !endsOn) return "dates-required";
  if (startsOn > endsOn) return "invalid-range";
  if (today < startsOn) return "not-started";
  if (today > endsOn) return "ended";
  return "active";
}
