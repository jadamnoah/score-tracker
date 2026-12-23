import { espnScoreboardDate } from "./time.js";

/** Poll faster while a game is live or about to start. Chrome alarms resolve in whole minutes. */

export function shouldPollFast(teams, now = new Date()) {
  const moment = now instanceof Date ? now : new Date(now);
  const games = (teams || []).flatMap((team) => team.games || []);
  if (games.some((game) => game.status === "live")) return true;
  return games.some((game) => {
    if ((game.status !== "upcoming" && game.status !== "postponed") || !game.startTime || game.timeValid === false) {
      return false;
    }
    const delta = Date.parse(game.startTime) - moment.getTime();
    return delta <= 20 * 60 * 1000 && delta >= -4 * 60 * 60 * 1000;
  });
}

export function alarmPeriodMinutes(teams, settings, now = new Date()) {
  const liveEvery = Number(settings?.liveIntervalMinutes) || 1;
  const idleEvery = Number(settings?.idleIntervalMinutes) || 15;
  return shouldPollFast(teams, now) ? liveEvery : idleEvery;
}

export function liveScoreboardTargets(teams, now = new Date()) {
  const moment = now instanceof Date ? now : new Date(now);
  const targets = new Map();
  for (const team of teams || []) {
    for (const game of team.games || []) {
      if (!game.startTime || !game.sport || !game.league) continue;
      const delta = Date.parse(game.startTime) - moment.getTime();
      const relevant = game.status === "live" || (delta <= 20 * 60 * 1000 && delta >= -5 * 3600 * 1000);
      if (!relevant) continue;
      const date = espnScoreboardDate(game.startTime);
      if (!date) continue;
      const key = `${game.sport}/${game.league}/${date}`;
      if (!targets.has(key)) {
        targets.set(key, {
          sport: game.sport,
          league: game.league,
          date,
          competition: game.competition || "",
        });
      }
    }
  }
  return [...targets.values()];
}
