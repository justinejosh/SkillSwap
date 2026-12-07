const timeZone = "Asia/Manila";
const dayMs = 24 * 60 * 60 * 1000;
const manilaOffsetMs = 8 * 60 * 60 * 1000;
const calendar = new Intl.DateTimeFormat("en-US", {
  timeZone, year: "numeric", month: "long", day: "numeric",
});
const monthAndDay = new Intl.DateTimeFormat("en-US", { timeZone, month: "long", day: "numeric" });
const fullDay = new Intl.DateTimeFormat("en-US", {
  timeZone, weekday: "long", year: "numeric", month: "long", day: "numeric",
});

export const chatTime = new Intl.DateTimeFormat("en-US", {
  timeZone, hour: "numeric", minute: "2-digit", hour12: true,
});

export function chatDay(timestamp: Date | string) {
  return calendar.format(new Date(timestamp));
}

export function chatDayLabel(timestamp: string, now: Date) {
  const date = new Date(timestamp);
  const day = chatDay(date);
  if (day === chatDay(now)) return `Today, ${monthAndDay.format(date)}`;
  if (day === chatDay(new Date(+now - dayMs))) return `Yesterday, ${monthAndDay.format(date)}`;
  return fullDay.format(date);
}

export function chatTimestamp(date: Date) {
  return `${fullDay.format(date)}, ${chatTime.format(date)} (Philippine time)`;
}

// Manila is UTC+08:00 year-round.
export function timeUntilNextChatDay(now: Date) {
  return dayMs - ((+now + manilaOffsetMs) % dayMs);
}
