/** ESPN public site API league catalog. Slugs were checked against site.api.espn.com. */

export const LEAGUES = [
  { id: "nfl", label: "NFL", short: "NFL", sport: "football", league: "nfl", group: "Pro" },
  { id: "nhl", label: "NHL", short: "NHL", sport: "hockey", league: "nhl", group: "Pro" },
  { id: "mlb", label: "MLB", short: "MLB", sport: "baseball", league: "mlb", group: "Pro" },
  { id: "nba", label: "NBA", short: "NBA", sport: "basketball", league: "nba", group: "Pro" },
  { id: "ncaaf", label: "NCAA Football", short: "NCAA Football", sport: "football", league: "college-football", group: "College" },
  { id: "ncaam", label: "NCAA Men's Basketball", short: "NCAA Basketball", sport: "basketball", league: "mens-college-basketball", group: "College" },
  { id: "ncaaw", label: "NCAA Women's Basketball", short: "NCAA Women's Basketball", sport: "basketball", league: "womens-college-basketball", group: "College" },
  { id: "ncaams", label: "NCAA Men's Soccer", short: "NCAA Soccer", sport: "soccer", league: "usa.ncaa.m.1", group: "College" },
  { id: "ncaaws", label: "NCAA Women's Soccer", short: "NCAA Women's Soccer", sport: "soccer", league: "usa.ncaa.w.1", group: "College" },
  { id: "epl", label: "Premier League", short: "Premier League", sport: "soccer", league: "eng.1", group: "Soccer" },
  { id: "laliga", label: "La Liga", short: "La Liga", sport: "soccer", league: "esp.1", group: "Soccer" },
  { id: "seriea", label: "Serie A", short: "Serie A", sport: "soccer", league: "ita.1", group: "Soccer" },
  { id: "bundesliga", label: "Bundesliga", short: "Bundesliga", sport: "soccer", league: "ger.1", group: "Soccer" },
  { id: "ligue1", label: "Ligue 1", short: "Ligue 1", sport: "soccer", league: "fra.1", group: "Soccer" },
  { id: "eredivisie", label: "Eredivisie", short: "Eredivisie", sport: "soccer", league: "ned.1", group: "Soccer" },
  { id: "ligaportugal", label: "Liga Portugal", short: "Liga Portugal", sport: "soccer", league: "por.1", group: "Soccer" },
  { id: "mls", label: "MLS", short: "MLS", sport: "soccer", league: "usa.1", group: "Soccer" },
  { id: "ucl", label: "UEFA Champions League", short: "Champions League", sport: "soccer", league: "uefa.champions", group: "Soccer" },
];

export const CUP_NAMES = {
  "uefa.champions": "Champions League",
  "uefa.europa": "Europa League",
  "uefa.europa.conf": "Conference League",
  "uefa.super_cup": "UEFA Super Cup",
  "esp.copa_del_rey": "Copa del Rey",
  "esp.super_cup": "Supercopa",
  "eng.fa": "FA Cup",
  "eng.league_cup": "EFL Cup",
  "ita.coppa_italia": "Coppa Italia",
  "ger.dfb_pokal": "DFB-Pokal",
  "fra.coupe_de_france": "Coupe de France",
  "ned.cup": "KNVB Cup",
  "concacaf.champions": "CONCACAF Champions Cup",
  "usa.open": "U.S. Open Cup",
};

/** Domestic cups whose ESPN team id matches the club's league id. */
export const DOMESTIC_CUPS = {
  "esp.1": ["esp.copa_del_rey", "esp.super_cup", "uefa.super_cup"],
  "eng.1": ["eng.fa", "eng.league_cup", "uefa.super_cup"],
  "ita.1": ["ita.coppa_italia", "uefa.super_cup"],
  "ger.1": ["ger.dfb_pokal", "uefa.super_cup"],
  "fra.1": ["fra.coupe_de_france", "uefa.super_cup"],
  "ned.1": ["ned.cup", "uefa.super_cup"],
  "por.1": ["uefa.super_cup"],
  "usa.1": ["concacaf.champions", "usa.open"],
};

/** Tried in order; a club is in at most one of these in a given season. */
export const EUROPEAN_CHAIN = ["uefa.champions", "uefa.europa", "uefa.europa.conf"];

export const EUROPEAN_DOMESTIC = new Set(["esp.1", "eng.1", "ita.1", "ger.1", "fra.1", "ned.1", "por.1"]);

export function leagueBySlug(sport, league) {
  return LEAGUES.find((item) => item.sport === sport && item.league === league) || null;
}

export function competitionNameFor(sport, league) {
  return CUP_NAMES[league] || leagueBySlug(sport, league)?.short || league;
}

export function parseTeamList(body) {
  const out = [];
  const leagues = body?.sports?.[0]?.leagues || [];
  for (const league of leagues) {
    for (const wrap of league.teams || []) {
      const team = wrap.team || wrap;
      if (team?.id && team?.displayName) out.push(team);
    }
  }
  return out;
}
