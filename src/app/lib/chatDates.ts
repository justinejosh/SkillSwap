const timeZone = "Asia/Manila";
const calendar = new Intl.DateTimeFormat("en-PH", {
  timeZone, year: "numeric", month: "long", day: "numeric",
});

export const chatTime = new Intl.DateTimeFormat(undefined, {
  timeZone, hour: "2-digit", minute: "2-digit",
});

export function chatDay(timestamp: Date | string) {
  return calendar.format(new Date(timestamp));
}

export function chatDayLabel(day: string, now = new Date()) {
  if (day === chatDay(now)) return "Today";
  // Manila is UTC+08:00 year-round, so this crosses exactly one calendar date.
  if (day === chatDay(new Date(+now - 86_400_000))) return "Yesterday";
  return day;
}
