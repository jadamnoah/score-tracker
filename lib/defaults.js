import { DOMESTIC_CUPS } from "./leagues.js";

/**
 * Verified against site.api.espn.com on 22 Dec 2026:
 * Steelers 23, Penguins 16, Pirates 23, Marshall FB 276, Marshall soccer 6816,
 * WVU FB 277, WVU soccer 5658, Real Madrid 86.
 * Marshall and WVU soccer reuse the school NCAA logo (same artwork as football).
 */
const DEFAULT_TEAM_SEED = [
  {
    key: "nfl:23",
    name: "Pittsburgh Steelers",
    shortName: "Steelers",
    chip: "Steelers",
    sportLabel: "NFL",
    abbreviation: "PIT",
    sport: "football",
    league: "nfl",
    espnId: "23",
    followCups: false,
    logo: "https://a.espncdn.com/i/teamlogos/nfl/500/pit.png",
    logoDark: "https://a.espncdn.com/i/teamlogos/nfl/500-dark/pit.png",
    color: "000000",
    alternateColor: "ffb612",
  },
  {
    key: "nhl:16",
    name: "Pittsburgh Penguins",
    shortName: "Penguins",
    chip: "Penguins",
    sportLabel: "NHL",
    abbreviation: "PIT",
    sport: "hockey",
    league: "nhl",
    espnId: "16",
    followCups: false,
    logo: "https://a.espncdn.com/i/teamlogos/nhl/500/pit.png",
    logoDark: "https://a.espncdn.com/i/teamlogos/nhl/500-dark/pit.png",
    color: "000000",
    alternateColor: "fdb71a",
  },
  {
    key: "mlb:23",
    name: "Pittsburgh Pirates",
    shortName: "Pirates",
    chip: "Pirates",
    sportLabel: "MLB",
    abbreviation: "PIT",
    sport: "baseball",
    league: "mlb",
    espnId: "23",
    followCups: false,
    logo: "https://a.espncdn.com/i/teamlogos/mlb/500/pit.png",
    logoDark: "https://a.espncdn.com/i/teamlogos/mlb/500-dark/pit.png",
    color: "000000",
    alternateColor: "fdb827",
  },
  {
    key: "college-football:276",
    name: "Marshall Football",
    shortName: "Marshall",
    chip: "Marshall FB",
    sportLabel: "Men's Football",
    abbreviation: "MRSH",
    sport: "football",
    league: "college-football",
    espnId: "276",
    followCups: false,
    logo: "https://a.espncdn.com/i/teamlogos/ncaa/500/276.png",
    logoDark: "https://a.espncdn.com/i/teamlogos/ncaa/500-dark/276.png",
    color: "00b140",
    alternateColor: "000000",
  },
  {
    key: "usa.ncaa.m.1:6816",
    name: "Marshall Soccer",
    shortName: "Marshall",
    chip: "Marshall SC",
    sportLabel: "Men's Soccer",
    abbreviation: "MRSH",
    sport: "soccer",
    league: "usa.ncaa.m.1",
    espnId: "6816",
    followCups: false,
    logo: "https://a.espncdn.com/i/teamlogos/ncaa/500/276.png",
    logoDark: "https://a.espncdn.com/i/teamlogos/ncaa/500-dark/276.png",
    color: "00B140",
    alternateColor: "000000",
  },
  {
    key: "college-football:277",
    name: "West Virginia Football",
    shortName: "West Virginia",
    chip: "WVU FB",
    sportLabel: "Men's Football",
    abbreviation: "WVU",
    sport: "football",
    league: "college-football",
    espnId: "277",
    followCups: false,
    logo: "https://a.espncdn.com/i/teamlogos/ncaa/500/277.png",
    logoDark: "https://a.espncdn.com/i/teamlogos/ncaa/500-dark/277.png",
    color: "eaaa00",
    alternateColor: "002855",
  },
  {
    key: "usa.ncaa.m.1:5658",
    name: "West Virginia Soccer",
    shortName: "West Virginia",
    chip: "WVU SC",
    sportLabel: "Men's Soccer",
    abbreviation: "WVU",
    sport: "soccer",
    league: "usa.ncaa.m.1",
    espnId: "5658",
    followCups: false,
    logo: "https://a.espncdn.com/i/teamlogos/ncaa/500/277.png",
    logoDark: "https://a.espncdn.com/i/teamlogos/ncaa/500-dark/277.png",
    color: "EAAA00",
    alternateColor: "002855",
  },
  {
    key: "esp.1:86",
    name: "Real Madrid",
    shortName: "Real Madrid",
    chip: "Madrid",
    sportLabel: "Men's Soccer",
    abbreviation: "RMA",
    sport: "soccer",
    league: "esp.1",
    espnId: "86",
    followCups: true,
    logo: "https://a.espncdn.com/i/teamlogos/soccer/500/86.png",
    logoDark: "https://a.espncdn.com/i/teamlogos/soccer/500-dark/86.png",
    color: "ffffff",
    alternateColor: "1B4D3E",
  },
];

export function defaultTeams() {
  return DEFAULT_TEAM_SEED.map((team, order) => ({
    ...team,
    enabled: true,
    custom: false,
    order,
  }));
}

export function defaultSettings() {
  return {
    theme: "system",
    liveIntervalMinutes: 1,
    idleIntervalMinutes: 15,
    badgeMode: "auto",
    notifications: { gameStart: false, finalScore: false },
    teams: defaultTeams(),
  };
}

function clamp(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

export function normalizeTeamConfig(input, order = 0) {
  if (!input?.espnId || !input.sport || !input.league) return null;
  const espnId = String(input.espnId);
  const key = input.key || `${input.league}:${espnId}`;
  return {
    key,
    name: input.name || "Team",
    shortName: input.shortName || input.name || "Team",
    chip: input.chip || input.abbreviation || input.shortName || "Team",
    sportLabel: input.sportLabel || "",
    abbreviation: input.abbreviation || "",
    sport: input.sport,
    league: input.league,
    espnId,
    followCups: input.followCups != null ? !!input.followCups : !!DOMESTIC_CUPS[input.league],
    logo: input.logo || "",
    logoDark: input.logoDark || "",
    color: input.color || "",
    alternateColor: input.alternateColor || "",
    enabled: input.enabled !== false,
    custom: !!input.custom,
    order: Number.isFinite(Number(input.order)) ? Number(input.order) : order,
  };
}

export function mergeSettings(saved) {
  const base = defaultSettings();
  if (!saved || typeof saved !== "object") return base;
  const teams = [];
  const seen = new Set();
  for (const raw of Array.isArray(saved.teams) ? saved.teams : []) {
    const team = normalizeTeamConfig(raw, teams.length);
    if (!team || seen.has(team.key)) continue;
    seen.add(team.key);
    teams.push(team);
  }
  let order = teams.reduce((max, team) => Math.max(max, team.order), -1);
  for (const seed of base.teams) {
    if (seen.has(seed.key)) continue;
    order += 1;
    teams.push({ ...seed, order });
  }
  teams.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const badgeMode = ["auto", "live", "today", "off"].includes(saved.badgeMode) ? saved.badgeMode : "auto";
  const theme = ["system", "light", "dark"].includes(saved.theme) ? saved.theme : "system";
  return {
    theme,
    liveIntervalMinutes: clamp(saved.liveIntervalMinutes, 1, 30, 1),
    idleIntervalMinutes: clamp(saved.idleIntervalMinutes, 1, 180, 15),
    badgeMode,
    notifications: {
      gameStart: !!saved.notifications?.gameStart,
      finalScore: !!saved.notifications?.finalScore,
    },
    teams,
  };
}

export function sortTeams(teams) {
  return [...teams].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}
