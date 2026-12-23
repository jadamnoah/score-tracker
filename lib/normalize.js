/** Pure ESPN event → game normalization. No network and no Chrome APIs. */

const STATUS_RANK = { canceled: 0, postponed: 1, upcoming: 2, final: 3, live: 4 };

export function mapStatus(type = {}) {
  const name = String(type.name || "");
  const state = String(type.state || "");
  if (/POSTPON/i.test(name)) return "postponed";
  if (/CANCEL|ABANDON/i.test(name)) return "canceled";
  if (state === "in" || name === "STATUS_HALFTIME" || name === "STATUS_END_PERIOD") return "live";
  if (/DELAY|RAIN/i.test(name)) return state === "pre" ? "upcoming" : "live";
  if (state === "post" || type.completed) return "final";
  return "upcoming";
}

function looksLikeSchedule(text) {
  if (!text) return true;
  return /(\d{1,2}\/\d{1,2})|(\bAM\b|\bPM\b)|(\bE[DS]T\b|\bC[DS]T\b|\bP[DS]T\b|\bGMT\b)|Scheduled|^\s*TBD\s*$/i.test(text);
}

export function statusLabelFor(status, type = {}, rawStatus = {}) {
  const short = type.shortDetail || "";
  const detail = type.detail || "";
  if (status === "postponed") return "Postponed";
  if (status === "canceled") return "Canceled";
  if (status === "upcoming") {
    if (/delay|rain/i.test(type.name || "") || /delay|rain/i.test(short)) return "Delayed";
    return "";
  }
  const generic = /^(in progress|live)$/i;
  if (status === "live") {
    if (short && !looksLikeSchedule(short) && !generic.test(short)) return short;
    if (detail && !looksLikeSchedule(detail) && !generic.test(detail)) return detail;
    if (rawStatus.displayClock && rawStatus.displayClock !== "0:00") return rawStatus.displayClock;
    return "Live";
  }
  if (short && !looksLikeSchedule(short)) return short;
  if (detail && !looksLikeSchedule(detail)) return detail;
  return "Final";
}

export function scoreText(score) {
  if (score == null || score === "") return null;
  if (typeof score === "number") return String(score);
  if (typeof score === "string") return score;
  if (score.displayValue != null && score.displayValue !== "") return String(score.displayValue);
  if (score.value != null && score.value !== "") return String(score.value);
  return null;
}

function logoOf(team, { dark = false } = {}) {
  if (!team) return "";
  const logos = Array.isArray(team.logos) ? team.logos : [];
  if (dark) {
    const darkLogo = logos.find((logo) => {
      const rel = logo.rel || [];
      return rel.includes("dark") && (rel.includes("default") || rel.includes("full"));
    });
    if (darkLogo?.href) return darkLogo.href;
  }
  const preferred = logos.find((logo) => {
    const rel = logo.rel || [];
    return rel.includes("default") && !rel.includes("dark");
  });
  if (preferred?.href) return preferred.href;
  if (typeof team.logo === "string") return team.logo;
  return logos.find((logo) => logo.href)?.href || "";
}

function rankOf(competitor) {
  const raw = competitor?.curatedRank?.current ?? competitor?.curatedRank;
  const rank = Number(raw);
  if (!Number.isInteger(rank) || rank < 1 || rank > 25) return null;
  return rank;
}

export function broadcastLabel(competition) {
  const list = competition?.broadcasts || [];
  const picked = [];
  const push = (name, national) => {
    if (!name || picked.some((item) => item.name === name)) return;
    picked.push({ name, national: !!national });
  };
  for (const item of list) {
    const name = item?.media?.shortName || item?.shortName || (Array.isArray(item?.names) ? item.names[0] : "");
    if (!name) continue;
    if (item.region && item.region !== "us") continue;
    push(name, item.market?.type === "National");
  }
  if (!picked.length) {
    for (const item of list) {
      const name = item?.media?.shortName || item?.shortName || (Array.isArray(item?.names) ? item.names[0] : "");
      push(name, item?.market?.type === "National");
    }
  }
  picked.sort((a, b) => Number(b.national) - Number(a.national));
  return picked.slice(0, 2).map((item) => item.name).join(" · ");
}

function gameLink(event, competition) {
  const links = [...(event?.links || []), ...(competition?.links || [])];
  const match = links.find((link) => {
    const rel = link?.rel || [];
    return rel.includes("summary") && rel.includes("desktop") && String(link.href || "").startsWith("http");
  });
  return match?.href || "";
}

function decideWinner(us, them, usScore, themScore, status) {
  if (us?.winner === true) return "us";
  if (them?.winner === true) return "them";
  if (status !== "final") return null;
  const left = Number(usScore);
  const right = Number(themScore);
  if (Number.isFinite(left) && Number.isFinite(right)) {
    if (left > right) return "us";
    if (right > left) return "them";
    return "tie";
  }
  if (us?.winner === false && them?.winner === false) return "tie";
  return null;
}

export function eventState(event) {
  return event?.competitions?.[0]?.status?.type?.state || event?.status?.type?.state || "";
}

export function normalizeEvent(event, ctx) {
  if (!event?.id) return null;
  const competition = event.competitions?.[0] || {};
  const competitors = competition.competitors || [];
  const us = competitors.find((competitor) => String(competitor.team?.id) === String(ctx.teamEspnId));
  if (!us) return null;
  const them = competitors.find((competitor) => competitor !== us);
  const type = competition.status?.type || event.status?.type || {};
  const status = mapStatus(type);
  const usScore = scoreText(us.score);
  const themScore = scoreText(them?.score);
  const seasonType = event.seasonType;
  const preseason = !!ctx.preseason
    || seasonType === 1
    || seasonType?.type === 1
    || /preseason|spring/i.test(seasonType?.name || "");
  const homeAway = competition.neutralSite ? "neutral" : (us.homeAway || "home");
  return {
    id: String(event.id),
    teamKey: ctx.teamKey,
    teamAbbreviation: ctx.teamAbbreviation || "",
    teamShortName: ctx.teamShortName || ctx.teamAbbreviation || "",
    status,
    statusLabel: statusLabelFor(status, type, competition.status || {}),
    startTime: event.date || competition.date || null,
    timeValid: event.timeValid !== false && competition.timeValid !== false,
    competition: ctx.competition || "",
    broadcast: broadcastLabel(competition),
    homeAway,
    venue: competition.venue?.fullName || "",
    link: gameLink(event, competition),
    preseason,
    countInRecord: !!ctx.countInRecord,
    fromHistory: !!ctx.fromHistory,
    sport: ctx.sport || "",
    league: ctx.leagueSlug || ctx.league || "",
    usRank: rankOf(us),
    period: competition.status?.period ?? null,
    clock: competition.status?.displayClock || "",
    opponent: {
      id: them?.team?.id ? String(them.team.id) : "",
      name: them?.team?.displayName || them?.team?.shortDisplayName || "Opponent",
      shortName: them?.team?.shortDisplayName || them?.team?.displayName || "Opponent",
      abbreviation: them?.team?.abbreviation || "",
      logo: logoOf(them?.team),
      rank: rankOf(them),
    },
    score: { us: usScore, them: themScore },
    winner: decideWinner(us, them, usScore, themScore, status),
  };
}

function richness(game) {
  let score = 0;
  if (game.broadcast) score += 2;
  if (game.link) score += 1;
  if (game.score?.us != null) score += 2;
  if (game.venue) score += 1;
  if (game.statusLabel) score += 1;
  return score;
}

export function mergePair(a, b) {
  let primary = a;
  let secondary = b;
  const rankA = STATUS_RANK[a.status] ?? 0;
  const rankB = STATUS_RANK[b.status] ?? 0;
  if (rankB > rankA || (rankB === rankA && richness(b) > richness(a))) {
    primary = b;
    secondary = a;
  }
  return {
    ...secondary,
    ...primary,
    broadcast: primary.broadcast || secondary.broadcast || "",
    link: primary.link || secondary.link || "",
    venue: primary.venue || secondary.venue || "",
    statusLabel: primary.statusLabel || secondary.statusLabel || "",
    competition: [primary, secondary].some((game) => game.preseason)
      ? ([primary, secondary].find((game) => game.preseason && game.competition && game.competition !== "MLB")?.competition
        || primary.competition
        || secondary.competition
        || "")
      : (primary.competition || secondary.competition || ""),
    preseason: !!(primary.preseason || secondary.preseason),
    countInRecord: !!(primary.countInRecord || secondary.countInRecord),
    fromHistory: !!(primary.fromHistory || secondary.fromHistory),
    timeValid: primary.timeValid !== false && secondary.timeValid !== false,
    score: {
      us: primary.score?.us ?? secondary.score?.us ?? null,
      them: primary.score?.them ?? secondary.score?.them ?? null,
    },
    opponent: {
      ...(secondary.opponent || {}),
      ...(primary.opponent || {}),
      logo: primary.opponent?.logo || secondary.opponent?.logo || "",
    },
  };
}

export function mergeGames(games) {
  const map = new Map();
  for (const game of games) {
    if (!game?.id) continue;
    const previous = map.get(game.id);
    map.set(game.id, previous ? mergePair(previous, game) : game);
  }
  return [...map.values()];
}

export function byStart(a, b) {
  const left = a?.startTime ? Date.parse(a.startTime) : 0;
  const right = b?.startTime ? Date.parse(b.startTime) : 0;
  return left - right;
}

export function computeRecord(games) {
  let wins = 0;
  let losses = 0;
  let ties = 0;
  const seen = new Set();
  for (const game of games) {
    if (!game || game.status !== "final" || !game.countInRecord || seen.has(game.id)) continue;
    seen.add(game.id);
    if (game.winner === "us") wins += 1;
    else if (game.winner === "them") losses += 1;
    else if (game.winner === "tie") ties += 1;
  }
  if (!wins && !losses && !ties) return "";
  return ties ? `${wins}-${losses}-${ties}` : `${wins}-${losses}`;
}

function kickoffMs(game) {
  const time = game?.startTime ? Date.parse(game.startTime) : NaN;
  return Number.isFinite(time) ? time : null;
}

/** Upcoming or postponed games that have not already slipped well into the past. */
export function upcomingGames(games, now = new Date()) {
  const cutoff = now.getTime() - 6 * 60 * 60 * 1000;
  return (games || [])
    .filter((game) => {
      if (game.status !== "upcoming" && game.status !== "postponed") return false;
      const time = kickoffMs(game);
      return time == null || time >= cutoff;
    })
    .sort(byStart);
}

export function teamPhase(games, { apiOffseason = false, now = new Date() } = {}) {
  const moment = now instanceof Date ? now : new Date(now);
  if ((games || []).some((game) => game.status === "live")) return "live";
  const next = upcomingGames(games, moment)[0];
  if (!next?.startTime) return "offseason";
  const days = (Date.parse(next.startTime) - moment.getTime()) / 86400000;
  if (!Number.isFinite(days)) return apiOffseason ? "offseason" : "inseason";
  if (days > 30) return "offseason";
  if (apiOffseason && next.preseason) return "offseason";
  if (apiOffseason && days > 14) return "offseason";
  return "inseason";
}

export function trimGames(games, phase, now = new Date()) {
  const moment = now instanceof Date ? now : new Date(now);
  const live = games.filter((game) => game.status === "live").sort(byStart);
  const upcoming = upcomingGames(games, moment);
  const finals = games.filter((game) => game.status === "final" || game.status === "canceled").sort(byStart);
  const upcomingLimit = phase === "offseason" ? 1 : 8;
  const kept = new Map();
  for (const game of [...live, ...upcoming.slice(0, upcomingLimit), ...finals.slice(-6)]) {
    kept.set(game.id, game);
  }
  return [...kept.values()].sort(byStart);
}

export function assembleTeam(config, input = {}) {
  const now = input.now instanceof Date ? input.now : new Date(input.now || Date.now());
  const collected = [];
  const historyFinals = [];
  for (const batch of input.batches || []) {
    if (Array.isArray(batch.games)) {
      collected.push(...batch.games);
      continue;
    }
    for (const event of batch.events || []) {
      const game = normalizeEvent(event, {
        teamEspnId: config.espnId,
        teamKey: config.key,
        teamAbbreviation: config.abbreviation,
        teamShortName: config.shortName,
        competition: batch.competition,
        countInRecord: !!batch.countInRecord,
        preseason: !!batch.preseason,
        fromHistory: !!batch.fromHistory,
        sport: config.sport,
        leagueSlug: batch.leagueSlug || config.league,
      });
      if (!game) continue;
      collected.push(game);
      if (batch.fromHistory && (game.status === "final" || game.status === "canceled")) {
        historyFinals.push(game);
      }
    }
  }
  const merged = mergeGames(collected);
  const phase = teamPhase(merged, { apiOffseason: !!input.apiOffseason, now });
  const record = input.record || computeRecord(merged);
  let recordNote = "";
  if (!input.recordFromApi && record) {
    recordNote = input.recordNote || (input.historySeason ? String(input.historySeason) : "");
  }
  const producedHistory = historyFinals.sort(byStart).slice(-6).map((game) => ({ ...game, countInRecord: false, fromHistory: false }));
  return {
    key: config.key,
    name: config.name,
    shortName: config.shortName,
    chip: config.chip,
    sportLabel: config.sportLabel,
    abbreviation: config.abbreviation || "",
    espnId: String(config.espnId),
    sport: config.sport,
    league: config.league,
    logo: input.logo || config.logo || "",
    logoDark: input.logoDark || config.logoDark || "",
    color: input.color || config.color || "",
    alternateColor: input.alternateColor || config.alternateColor || "",
    record: record || "",
    recordNote: record ? recordNote : "",
    standing: input.standing || "",
    phase,
    apiOffseason: !!input.apiOffseason,
    games: trimGames(merged, phase, now),
    historyGames: producedHistory.length ? producedHistory : (input.keepHistoryGames || []),
    historyAt: input.historyAt || null,
    error: null,
  };
}

export function applyLiveGames(teams, incoming, now = new Date()) {
  const byTeam = new Map();
  for (const game of incoming || []) {
    if (!byTeam.has(game.teamKey)) byTeam.set(game.teamKey, []);
    byTeam.get(game.teamKey).push(game);
  }
  const moment = now instanceof Date ? now : new Date(now);
  return (teams || []).map((team) => {
    const extra = byTeam.get(team.key);
    if (!extra?.length) return team;
    const merged = mergeGames([...(team.games || []), ...extra]);
    const phase = teamPhase(merged, { apiOffseason: team.apiOffseason, now: moment });
    return { ...team, phase, games: trimGames(merged, phase, moment), error: null };
  });
}
