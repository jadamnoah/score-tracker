import { alarmPeriodMinutes, liveScoreboardTargets } from "./alarm.js";
import {
  CUP_NAMES,
  DOMESTIC_CUPS,
  EUROPEAN_CHAIN,
  EUROPEAN_DOMESTIC,
  competitionNameFor,
} from "./leagues.js";
import {
  applyLiveGames,
  assembleTeam,
  eventState,
  normalizeEvent,
} from "./normalize.js";

const BASE = "https://site.api.espn.com/apis/site/v2/sports";
const HISTORY_TTL_MS = 12 * 60 * 60 * 1000;

export function teamUrl(sport, league, id) {
  return `${BASE}/${sport}/${league}/teams/${id}`;
}

export function scheduleUrl(sport, league, id, params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value != null && value !== "") query.set(key, String(value));
  }
  const text = query.toString();
  return `${BASE}/${sport}/${league}/teams/${id}/schedule${text ? `?${text}` : ""}`;
}

export function scoreboardUrl(sport, league, dates) {
  return `${BASE}/${sport}/${league}/scoreboard?dates=${dates}`;
}

export async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export async function mapPool(items, limit, fn) {
  const results = new Array(items.length);
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await fn(items[current], current);
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export function readIdentity(body) {
  const team = body?.team || body || {};
  const items = team.record?.items || [];
  const total = items.find((item) => item.type === "total") || items[0];
  return {
    record: total?.summary || "",
    standing: team.standingSummary || "",
    logo: pickLogo(team, false),
    logoDark: pickLogo(team, true),
    color: team.color || "",
    alternateColor: team.alternateColor || "",
    abbreviation: team.abbreviation || "",
    displayName: team.displayName || "",
    nextEvents: team.nextEvent || [],
  };
}

function pickLogo(team, dark) {
  const logos = team?.logos || [];
  if (dark) {
    const match = logos.find((logo) => (logo.rel || []).includes("dark") && (logo.rel || []).includes("default"));
    if (match?.href) return match.href;
  }
  const match = logos.find((logo) => (logo.rel || []).includes("default") && !(logo.rel || []).includes("dark"));
  return match?.href || logos[0]?.href || "";
}

export function readSeason(scheduleBody) {
  const season = scheduleBody?.season || {};
  const requested = scheduleBody?.requestedSeason || {};
  return {
    name: season.name || "",
    year: season.year || requested.year || null,
    type: season.type ?? null,
    displayName: season.displayName || requested.displayName || "",
  };
}

export function isApiOffseason(season) {
  return /off[\s-]*season/i.test(season?.name || "") || season?.type === 4;
}

export function shouldFetchHistory(season, counts) {
  const name = season?.name || "";
  const off = /off[\s-]*season/i.test(name) || season?.type === 4;
  const post = /postseason/i.test(name) || season?.type === 3;
  const finals = counts?.finalCount || 0;
  const upcoming = counts?.upcomingCount || 0;
  if (off) return true;
  if (post && finals < 3) return true;
  if (finals === 0 && upcoming === 0) return true;
  return false;
}

function countStates(events) {
  let finalCount = 0;
  let upcomingCount = 0;
  for (const event of events || []) {
    const state = eventState(event);
    if (state === "post") finalCount += 1;
    else if (state === "pre") upcomingCount += 1;
  }
  return { finalCount, upcomingCount };
}

async function fetchEvents(sport, league, id, fetchImpl, { fixture = false, season, seasontype } = {}) {
  const params = {};
  if (fixture) params.fixture = "true";
  if (season) params.season = season;
  if (seasontype) params.seasontype = seasontype;
  const body = await fetchImpl(scheduleUrl(sport, league, id, params));
  return body?.events || [];
}

async function safeEvents(sport, league, id, fetchImpl, options) {
  try {
    return await fetchEvents(sport, league, id, fetchImpl, options);
  } catch {
    return [];
  }
}

export function placeholderTeam(config, message) {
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
    logo: config.logo || "",
    logoDark: config.logoDark || "",
    color: config.color || "",
    alternateColor: config.alternateColor || "",
    record: "",
    recordNote: "",
    standing: "",
    phase: "offseason",
    apiOffseason: false,
    games: [],
    historyGames: [],
    historyAt: null,
    error: message || "Couldn't load this team",
  };
}

export async function loadTeam(config, options = {}) {
  const fetchImpl = options.fetchJson || fetchJson;
  const now = options.now instanceof Date ? options.now : new Date(options.now || Date.now());
  const previous = options.previous || null;
  const sport = config.sport;
  const league = config.league;
  const id = config.espnId;
  const competition = competitionNameFor(sport, league);

  const identityBody = await fetchImpl(teamUrl(sport, league, id));
  let scheduleBody = { events: [], season: {} };
  try {
    scheduleBody = await fetchImpl(scheduleUrl(sport, league, id));
  } catch {
    scheduleBody = { events: [], season: {} };
  }
  const identity = readIdentity(identityBody);
  const season = readSeason(scheduleBody);
  const primaryEvents = scheduleBody?.events || [];
  const counts = countStates(primaryEvents);
  const apiOffseason = isApiOffseason(season);
  const batches = [
    { competition, leagueSlug: league, events: primaryEvents },
    { competition, leagueSlug: league, events: identity.nextEvents || [] },
  ];

  if (sport === "soccer") {
    const fixtures = await safeEvents(sport, league, id, fetchImpl, { fixture: true });
    batches.push({ competition, leagueSlug: league, events: fixtures });
  }

  let record = identity.record || "";
  let recordNote = "";
  let historyAt = null;
  let keepHistoryGames = [];
  let historySeason = "";
  const needHistory = shouldFetchHistory(season, counts);

  if (needHistory) {
    const age = previous?.historyAt ? now.getTime() - Date.parse(previous.historyAt) : Infinity;
    const fresh = age < HISTORY_TTL_MS && (previous?.historyGames?.length || previous?.record);
    if (fresh) {
      historyAt = previous.historyAt;
      keepHistoryGames = previous.historyGames || [];
      if (keepHistoryGames.length) batches.push({ games: keepHistoryGames });
      if (!record && previous.record) {
        record = previous.record;
        recordNote = previous.recordNote || "";
      }
    } else if (season.year) {
      const events = await safeEvents(sport, league, id, fetchImpl, { season: season.year, seasontype: 2 });
      if (events.length) {
        batches.push({
          competition,
          leagueSlug: league,
          events,
          countInRecord: !identity.record,
          fromHistory: true,
        });
        historyAt = now.toISOString();
        if (!identity.record) historySeason = season.year;
      }
    }
  }

  if (apiOffseason && sport === "baseball" && season.year) {
    const spring = await safeEvents(sport, league, id, fetchImpl, { season: Number(season.year) + 1, seasontype: 1 });
    if (spring.length) {
      batches.push({
        competition: "Spring Training",
        leagueSlug: league,
        events: spring,
        preseason: true,
      });
    }
  }

  if (config.followCups && config.sport === "soccer") {
    const cups = DOMESTIC_CUPS[league] || [];
    for (const slug of cups) {
      const events = [
        ...(await safeEvents("soccer", slug, id, fetchImpl)),
        ...(await safeEvents("soccer", slug, id, fetchImpl, { fixture: true })),
      ];
      if (!events.length) continue;
      batches.push({
        competition: CUP_NAMES[slug] || slug,
        leagueSlug: slug,
        events,
      });
    }
    if (EUROPEAN_DOMESTIC.has(league)) {
      for (const slug of EUROPEAN_CHAIN) {
        const events = [
          ...(await safeEvents("soccer", slug, id, fetchImpl)),
          ...(await safeEvents("soccer", slug, id, fetchImpl, { fixture: true })),
        ];
        if (!events.length) continue;
        batches.push({
          competition: CUP_NAMES[slug] || slug,
          leagueSlug: slug,
          events,
        });
        break;
      }
    }
  }

  const team = assembleTeam(config, {
    now,
    record,
    recordFromApi: !!identity.record,
    recordNote,
    standing: identity.standing,
    apiOffseason,
    batches,
    logo: identity.logo || config.logo,
    logoDark: identity.logoDark || config.logoDark,
    color: identity.color || config.color,
    alternateColor: identity.alternateColor || config.alternateColor,
    historySeason,
    historyAt,
    keepHistoryGames,
  });
  if (identity.abbreviation && !team.abbreviation) team.abbreviation = identity.abbreviation;
  return team;
}

export async function loadAll(configs, options = {}) {
  const enabled = (configs || []).filter((team) => team.enabled !== false);
  const previousByKey = new Map((options.previous || []).map((team) => [team.key, team]));
  const now = options.now instanceof Date ? options.now : new Date(options.now || Date.now());
  const teams = await mapPool(enabled, 3, async (config) => {
    try {
      return await loadTeam(config, {
        fetchJson: options.fetchJson,
        now,
        previous: previousByKey.get(config.key) || null,
      });
    } catch (error) {
      const previous = previousByKey.get(config.key);
      const message = error?.message || "Couldn't reach ESPN";
      if (previous) return { ...previous, error: message };
      return placeholderTeam(config, message);
    }
  });
  return {
    updatedAt: now.toISOString(),
    fullRefreshAt: now.toISOString(),
    teams,
    errors: teams.filter((team) => team.error).map((team) => ({ key: team.key, message: team.error })),
  };
}

export async function refreshLive(model, options = {}) {
  const fetchImpl = options.fetchJson || fetchJson;
  const now = options.now instanceof Date ? options.now : new Date(options.now || Date.now());
  const targets = liveScoreboardTargets(model?.teams || [], now);
  const incoming = [];
  await mapPool(targets, 4, async (target) => {
    let body;
    try {
      body = await fetchImpl(scoreboardUrl(target.sport, target.league, target.date));
    } catch {
      return;
    }
    for (const event of body?.events || []) {
      for (const team of model.teams || []) {
        const game = normalizeEvent(event, {
          teamEspnId: team.espnId,
          teamKey: team.key,
          teamAbbreviation: team.abbreviation,
          teamShortName: team.shortName,
          competition: target.competition,
          sport: target.sport,
          leagueSlug: target.league,
        });
        if (game) incoming.push(game);
      }
    }
  });
  return {
    ...model,
    updatedAt: now.toISOString(),
    teams: applyLiveGames(model.teams || [], incoming, now),
  };
}

export { alarmPeriodMinutes };
