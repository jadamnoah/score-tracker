import { byStart, upcomingGames } from "./normalize.js";

export function nextGame(team, now = new Date()) {
  return upcomingGames(team?.games || [], now)[0] || null;
}

export function lastFinal(team) {
  const finals = (team?.games || []).filter((game) => game.status === "final").sort(byStart);
  return finals[finals.length - 1] || null;
}

function withinDays(game, now, days) {
  if (!game?.startTime) return false;
  const delta = (Date.parse(game.startTime) - now.getTime()) / 86400000;
  return delta <= days && delta >= -0.25;
}

export function flattenGames(teams) {
  const games = [];
  for (const team of teams || []) {
    for (const game of team.games || []) games.push(game);
  }
  return games;
}

/**
 * Overview order is live, then upcoming, then recent.
 * Teams in the offseason sit in their own section so an empty schedule is not an error.
 */
export function buildBoard(teams, now = new Date()) {
  const moment = now instanceof Date ? now : new Date(now);
  const live = [];
  const upcoming = [];
  const recent = [];
  const offseason = [];
  const allUpcoming = [];
  const allRecent = [];

  for (const team of teams || []) {
    const games = team.games || [];
    const ups = upcomingGames(games, moment);
    const fins = games.filter((game) => game.status === "final" || game.status === "canceled").sort(byStart);
    const lives = games.filter((game) => game.status === "live").sort(byStart);
    allUpcoming.push(...ups);
    allRecent.push(...fins.filter((game) => game.status === "final"));
    if (team.phase === "offseason") {
      offseason.push(team);
      continue;
    }
    live.push(...lives);
    if (!lives.length) {
      const soon = ups.filter((game) => withinDays(game, moment, 21)).slice(0, 2);
      if (soon.length) upcoming.push(...soon);
      else if (ups[0]) upcoming.push(ups[0]);
    }
    const last = [...fins].reverse().find((game) => game.status === "final");
    if (last) recent.push(last);
  }

  upcoming.sort(byStart);
  recent.sort((a, b) => byStart(b, a));
  allUpcoming.sort(byStart);
  allRecent.sort((a, b) => byStart(b, a));
  return {
    live,
    upcoming,
    recent,
    offseason,
    allUpcoming,
    allRecent,
    nextUp: allUpcoming[0] || null,
  };
}
