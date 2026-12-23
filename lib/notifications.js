/** Decide which score transitions deserve a browser notification. First snapshot never notifies. */

export function planNotifications(previousGames, nextGames, settings) {
  if (!previousGames || !settings) return [];
  const startOn = !!settings.notifications?.gameStart;
  const finalOn = !!settings.notifications?.finalScore;
  if (!startOn && !finalOn) return [];
  const previous = new Map(previousGames.map((game) => [`${game.teamKey}:${game.id}`, game]));
  const planned = [];
  for (const game of nextGames || []) {
    const prior = previous.get(`${game.teamKey}:${game.id}`);
    if (!prior) continue;
    if (startOn && prior.status !== "live" && prior.status !== "final" && game.status === "live") {
      planned.push({ type: "start", id: `start:${game.teamKey}:${game.id}`, game });
    }
    if (finalOn && prior.status !== "final" && game.status === "final" && ["live", "upcoming", "postponed"].includes(prior.status)) {
      planned.push({ type: "final", id: `final:${game.teamKey}:${game.id}`, game });
    }
  }
  return planned;
}

export function notificationCopy(item) {
  const game = item.game;
  const us = game.teamShortName || game.teamAbbreviation || "Your team";
  const opponent = game.opponent?.shortName || game.opponent?.abbreviation || "opponent";
  const at = game.homeAway === "away" ? "at" : "vs";
  if (item.type === "start") {
    return {
      title: `${us} is live`,
      message: [ `${us} ${at} ${opponent}`, game.competition ].filter(Boolean).join(" · "),
    };
  }
  const score = `${game.score?.us ?? ""}–${game.score?.them ?? ""}`;
  const mark = game.winner === "us" ? "W" : game.winner === "them" ? "L" : game.winner === "tie" ? "T" : "";
  return {
    title: `Final${mark ? ` · ${mark}` : ""}: ${us} ${score} ${game.opponent?.abbreviation || ""}`.replace(/\s+/g, " ").trim(),
    message: [game.statusLabel || "Final", game.competition].filter(Boolean).join(" · "),
  };
}
