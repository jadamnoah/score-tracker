import { formatWhen, ymd } from "./time.js";
import { buildBoard, flattenGames } from "./view.js";

function countToday(teams, now, timeZone) {
  const today = ymd(now, timeZone);
  const seen = new Set();
  let count = 0;
  for (const game of flattenGames(teams)) {
    if (!game.startTime || !["live", "upcoming", "final"].includes(game.status)) continue;
    const key = `${game.teamKey}:${game.id}`;
    if (seen.has(key)) continue;
    if (ymd(new Date(game.startTime), timeZone) !== today) continue;
    seen.add(key);
    count += 1;
  }
  return count;
}

function place(game) {
  if (game.homeAway === "away") return "@";
  if (game.homeAway === "neutral") return "vs";
  return "vs";
}

export function badgeTitle(teams, now, timeZone) {
  const board = buildBoard(teams, now);
  const lines = [];
  for (const game of board.live.slice(0, 3)) {
    const us = game.score?.us ?? "–";
    const them = game.score?.them ?? "–";
    lines.push(`LIVE: ${game.teamAbbreviation} ${us}–${them} ${game.opponent?.abbreviation || ""} (${game.statusLabel || "Live"})`.replace(/\s+/g, " ").trim());
  }
  if (board.nextUp) {
    const when = formatWhen(board.nextUp.startTime, now, timeZone, board.nextUp.timeValid !== false);
    lines.push(`Next: ${board.nextUp.teamAbbreviation} ${place(board.nextUp)} ${board.nextUp.opponent?.abbreviation || board.nextUp.opponent?.shortName} · ${when.text}`);
  }
  return lines.length ? lines.join("\n") : "Score Tracker";
}

export function computeBadge(teams, settings, now = new Date(), timeZone = "UTC") {
  const moment = now instanceof Date ? now : new Date(now);
  const mode = settings?.badgeMode || "auto";
  const board = buildBoard(teams, moment);
  const liveCount = board.live.length;
  const todayGames = countToday(teams, moment, timeZone);
  let text = "";
  let color = "#8C6A1F";
  let textColor = "#1A1408";

  if (mode !== "off" && liveCount > 0 && mode !== "today") {
    text = liveCount === 1 ? "LIVE" : String(Math.min(liveCount, 9));
    color = "#C8102E";
    textColor = "#FFFFFF";
  } else if (mode === "today" || mode === "auto") {
    if (todayGames > 0) {
      text = String(Math.min(todayGames, 99));
      if (liveCount > 0) {
        color = "#C8102E";
        textColor = "#FFFFFF";
      }
    }
  }

  return {
    text,
    color,
    textColor,
    title: badgeTitle(teams, moment, timeZone),
    liveCount,
    todayGames,
  };
}
