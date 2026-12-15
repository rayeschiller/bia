import { addDays, toLocalDate } from "./progress/dates";

export type Schedule = { time: string; timeZone: string };
export const validTime = (time: unknown): time is string =>
  typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

/** Floating iCalendar time keeps the same wall-clock hour through daylight saving. */
export function practiceCalendar(time: string, origin: string, now = new Date()) {
  if (!validTime(time)) throw new Error("Invalid time");
  const site = new URL(origin);
  const today = toLocalDate(now);
  const [hour, minute] = time.split(":").map(Number);
  const date = hour * 60 + minute > now.getHours() * 60 + now.getMinutes() ? today : addDays(today, 1);
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Bia//Farsi practice//EN",
    "BEGIN:VEVENT", `UID:daily-practice@${site.hostname}`,
    `DTSTAMP:${now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z")}`,
    `DTSTART:${date.replaceAll("-", "")}T${time.replace(":", "")}00`,
    "DURATION:PT5M", "RRULE:FREQ=DAILY", "TRANSP:TRANSPARENT",
    "SUMMARY:Practice Farsi with Bia", `URL:${site.origin}/`,
    `DESCRIPTION:Pick up your next lesson at ${site.origin}/`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:PT0S",
    "DESCRIPTION:Time for five minutes of Farsi", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].map((line) => line.replace(/(.{74})(?=.)/g, "$1\r\n ")).join("\r\n");
}
