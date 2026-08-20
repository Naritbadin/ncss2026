export type ClassroomOrderValue = {
  classLevel: string;
  name: string;
  room: number;
};

const classLevelOrder = [
  "อ.1",
  "อ.2",
  "อ.3",
  "ป.1",
  "ป.2",
  "ป.3",
  "ป.4",
  "ป.5",
  "ป.6",
  "ม.1",
  "ม.2",
  "ม.3",
  "ม.4",
  "ม.5",
  "ม.6",
] as const;

export function classLevelSortKey(level: string) {
  const index = classLevelOrder.indexOf(level as (typeof classLevelOrder)[number]);
  return index === -1 ? classLevelOrder.length : index;
}

export function compareClassroomOrder(left: ClassroomOrderValue, right: ClassroomOrderValue) {
  const levelDifference = classLevelSortKey(left.classLevel) - classLevelSortKey(right.classLevel);
  if (levelDifference) return levelDifference;

  const unknownLevelDifference = left.classLevel.localeCompare(right.classLevel, "th");
  if (unknownLevelDifference) return unknownLevelDifference;

  const roomDifference = Number(left.room) - Number(right.room);
  if (roomDifference) return roomDifference;

  return left.name.localeCompare(right.name, "th");
}

export function sortClassrooms<T extends ClassroomOrderValue>(classrooms: readonly T[]) {
  return [...classrooms].sort(compareClassroomOrder);
}

export function sortClassLevels<T extends { classLevel: string }>(items: readonly T[]) {
  return [...items].sort(
    (left, right) =>
      classLevelSortKey(left.classLevel) - classLevelSortKey(right.classLevel)
      || left.classLevel.localeCompare(right.classLevel, "th"),
  );
}
