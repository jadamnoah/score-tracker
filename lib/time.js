/**
 * Game times are formatted in an explicit IANA timezone (the browser zone at runtime).
 * Strings match the scoreboard voice: "Today 7:00 PM", "Tomorrow 3:00 PM",
 * "Sun, Dec 27 · 1:00 PM".
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function localTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export function zonedParts(date, timeZone) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h12",
  });
  const map = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  const dayPeriod = String(map.dayPeriod || "")
    .replace(/\./g, "")
    .toUpperCase();
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    weekday: String(map.weekday || "").replace(/\./g, ""),
    hour: String(map.hour || "").replace(/\D/g, "") || "12",
    minute: String(map.minute || "00").replace(/\D/g, "").padStart(2, "0"),
    dayPeriod: dayPeriod.startsWith("A") ? "AM" : "PM",
  };
}

export function ymd(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** The next civil date in `timeZone`, as YYYY-MM-DD. Walks forward so DST shifts stay correct. */
export function nextCalendarDayKey(date, timeZone) {
  const start = ymd(date, timeZone);
  for (let hour = 1; hour <= 36; hour += 1) {
    const key = ymd(new Date(date.getTime() + hour * 3600000), timeZone);
    if (key !== start) return key;
  }
  return start;
}

export function espnScoreboardDate(iso, timeZone = "America/New_York") {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = zonedParts(date, timeZone);
  return `${parts.year}${parts.month}${parts.day}`;
}

function monthShort(month) {
  return MONTHS[Number(month) - 1] || month;
}

function clockOf(parts) {
  return `${parts.hour}:${parts.minute} ${parts.dayPeriod}`;
}

function dateKicker(parts) {
  return `${parts.weekday}, ${monthShort(parts.month)} ${Number(parts.day)}`;
}

/**
 * @returns {{text: string, kicker: string, time: string, dayKey: string}}
 */
export function formatWhen(iso, now, timeZone, timeValid = true) {
  const zone = timeZone || "UTC";
  const empty = { text: "TBD", kicker: "TBD", time: "", dayKey: "" };
  if (!iso) return empty;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return empty;
  const moment = now instanceof Date ? now : new Date(now);
  const parts = zonedParts(date, zone);
  const dayKey = `${parts.year}-${parts.month}-${parts.day}`;
  const kickerDate = dateKicker(parts);
  if (!timeValid) {
    return { text: `${kickerDate} · TBD`, kicker: kickerDate, time: "TBD", dayKey };
  }
  const clock = clockOf(parts);
  const todayKey = ymd(moment, zone);
  const tomorrowKey = nextCalendarDayKey(moment, zone);
  if (dayKey === todayKey) {
    return { text: `Today ${clock}`, kicker: "Today", time: clock, dayKey };
  }
  if (dayKey === tomorrowKey) {
    return { text: `Tomorrow ${clock}`, kicker: "Tomorrow", time: clock, dayKey };
  }
  return { text: `${kickerDate} · ${clock}`, kicker: kickerDate, time: clock, dayKey };
}

export function formatUpdated(iso, now, timeZone) {
  if (!iso) return "Not updated yet";
  const when = formatWhen(iso, now, timeZone, true);
  if (when.kicker === "Today") return `Updated ${when.time}`;
  return `Updated ${when.text}`;
}
