export type CalendarWorkItemSource = {
  details: string | null;
  endDate: string | null;
  endTime: string | null;
  groupName: string;
  id: number;
  isHidden: boolean;
  showOnCalendar: boolean;
  startDate: string | null;
  startTime: string | null;
  title: string;
};

export function toCalendarWorkItemEvent(item: CalendarWorkItemSource) {
  if (item.isHidden || !item.showOnCalendar || !item.startDate) return null;
  return {
    canEdit: false,
    creatorName: `งาน · ${item.groupName}`,
    description: item.details,
    endDate: item.endDate,
    endTime: item.endTime,
    eventDate: item.startDate,
    eventType: "work",
    id: -item.id,
    location: null,
    startTime: item.startTime,
    title: item.title,
  };
}
