import { accentHex } from "../lib/color.js";
import { defaultSettings, mergeSettings, sortTeams } from "../lib/defaults.js";
import { DOMESTIC_CUPS, EUROPEAN_DOMESTIC, LEAGUES, parseTeamList } from "../lib/leagues.js";
import { h, logoNode } from "../shared/dom.js";

const params = new URLSearchParams(location.search);
const preview = params.has("preview") || !globalThis.chrome?.storage?.local;
const page = document.querySelector("#page");

let settings = defaultSettings();
let catalog = [];
let catalogStatus = "Choose a league, then search.";
let query = "";
let leagueId = LEAGUES[0].id;
let note = "";

function resolvedTheme() {
  const choice = params.get("theme") || settings.theme || "system";
  if (choice === "light" || choice === "dark") return choice;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function logoOf(team, dark) {
  const logos = team.logos || [];
  if (dark) {
    const match = logos.find((logo) => (logo.rel || []).includes("dark") && (logo.rel || []).includes("default"));
    if (match?.href) return match.href;
  }
  const match = logos.find((logo) => (logo.rel || []).includes("default") && !(logo.rel || []).includes("dark"));
  return match?.href || (typeof team.logo === "string" ? team.logo : "") || logos[0]?.href || "";
}

async function persist(next, { refresh = false } = {}) {
  settings = mergeSettings(next);
  note = "Saved";
  render();
  if (preview) return;
  await chrome.storage.local.set({ settings });
  if (refresh) chrome.runtime.sendMessage({ type: "settings-updated" });
}

function updateTeam(key, patch, refresh) {
  const teams = settings.teams.map((team) => (team.key === key ? { ...team, ...patch } : team));
  return persist({ ...settings, teams }, { refresh });
}

function move(key, direction) {
  const teams = sortTeams(settings.teams).map((team, order) => ({ ...team, order }));
  const index = teams.findIndex((team) => team.key === key);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= teams.length) return;
  const [item] = teams.splice(index, 1);
  teams.splice(target, 0, item);
  teams.forEach((team, order) => { team.order = order; });
  return persist({ ...settings, teams }, { refresh: false });
}

function removeTeam(key) {
  const teams = settings.teams.filter((team) => team.key !== key).map((team, order) => ({ ...team, order }));
  return persist({ ...settings, teams }, { refresh: true });
}

function addEspnTeam(raw, league) {
  const key = `${league.league}:${raw.id}`;
  if (settings.teams.some((team) => team.key === key)) return;
  const order = settings.teams.reduce((max, team) => Math.max(max, team.order), -1) + 1;
  const dark = resolvedTheme() === "dark";
  const team = {
    key,
    name: raw.displayName,
    shortName: raw.shortDisplayName || raw.displayName,
    chip: raw.abbreviation || raw.shortDisplayName || raw.displayName,
    sportLabel: league.short || league.label,
    abbreviation: raw.abbreviation || "",
    sport: league.sport,
    league: league.league,
    espnId: String(raw.id),
    followCups: EUROPEAN_DOMESTIC.has(league.league) || !!DOMESTIC_CUPS[league.league],
    logo: logoOf(raw, false),
    logoDark: logoOf(raw, true) || logoOf(raw, false),
    color: raw.color || "",
    alternateColor: raw.alternateColor || "",
    enabled: true,
    custom: true,
    order,
  };
  if (!team.logoDark) team.logoDark = team.logo;
  void dark;
  return persist({ ...settings, teams: [...settings.teams, team] }, { refresh: true });
}

async function loadCatalog(id) {
  leagueId = id;
  catalog = [];
  catalogStatus = "Loading teams…";
  render();
  const league = LEAGUES.find((item) => item.id === id);
  try {
    const response = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${league.sport}/${league.league}/teams?limit=500`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    catalog = parseTeamList(await response.json());
    catalogStatus = catalog.length ? `${catalog.length} teams` : "No teams returned.";
  } catch {
    catalog = [];
    catalogStatus = preview
      ? "Team search runs inside the installed extension."
      : "Couldn't load that league from ESPN.";
  }
  render();
}

function matches(team, q) {
  if (!q) return true;
  const hay = [team.displayName, team.shortDisplayName, team.name, team.nickname, team.location, team.abbreviation]
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

function rankMatch(team, q) {
  const fields = [team.displayName, team.shortDisplayName, team.nickname, team.location, team.abbreviation]
    .map((value) => String(value || "").toLowerCase());
  if (fields.some((field) => field === q)) return 0;
  if (fields.some((field) => field.startsWith(q))) return 1;
  return 2;
}

function filteredCatalog() {
  const q = query.trim().toLowerCase();
  return catalog
    .filter((team) => matches(team, q))
    .sort((a, b) => rankMatch(a, q) - rankMatch(b, q) || a.displayName.localeCompare(b.displayName))
    .slice(0, 25);
}

function teamRow(team, index, total) {
  const dark = resolvedTheme() === "dark";
  return h("div", { class: "team-row", style: `--accent:${accentHex(team.color, team.alternateColor)}` }, [
    logoNode(dark && team.logoDark ? team.logoDark : team.logo, team.name, team.abbreviation),
    h("div", { class: "team-copy" }, [
      h("strong", {}, team.name),
      h("span", {}, [team.sportLabel, team.abbreviation].filter(Boolean).join(" · ")),
    ]),
    h("div", { class: "nudge" }, [
      h("button", { type: "button", title: "Move up", "aria-label": `Move ${team.name} up`, disabled: index === 0, onclick: () => move(team.key, -1) }, "↑"),
      h("button", { type: "button", title: "Move down", "aria-label": `Move ${team.name} down`, disabled: index === total - 1, onclick: () => move(team.key, 1) }, "↓"),
    ]),
    h("label", { class: "switch" }, [
      h("input", {
        type: "checkbox",
        checked: team.enabled ? "checked" : null,
        "aria-label": `${team.enabled ? "Disable" : "Enable"} ${team.name}`,
        onchange: (event) => updateTeam(team.key, { enabled: event.target.checked }, true),
      }),
      h("i"),
    ]),
    team.custom
      ? h("button", { type: "button", class: "remove", onclick: () => removeTeam(team.key) }, "Remove")
      : h("span"),
  ]);
}

function render() {
  document.documentElement.dataset.theme = resolvedTheme();
  const teams = sortTeams(settings.teams);
  const league = LEAGUES.find((item) => item.id === leagueId) || LEAGUES[0];
  const groups = [...new Set(LEAGUES.map((item) => item.group))];
  page.replaceChildren(h("div", {}, [
    h("header", { class: "mast" }, [
      h("img", { src: "../icons/icon128.png", alt: "" }),
      h("div", {}, [
        h("h1", {}, "SCORE TRACKER"),
        h("p", {}, "Live scores, kickoff times, and recent results for the teams you follow. Data comes from ESPN's public scoreboard — no API key."),
      ]),
    ]),
    h("section", { class: "panel prefs-wrap" }, [
      h("h2", {}, "PREFERENCES"),
      h("div", { class: "prefs" }, [
        h("div", { class: "field" }, [
          h("label", { for: "theme" }, "Theme"),
          h("select", {
            id: "theme",
            onchange: (event) => persist({ ...settings, theme: event.target.value }),
          }, [
            option("system", "Match system", settings.theme === "system"),
            option("light", "Light", settings.theme === "light"),
            option("dark", "Dark", settings.theme === "dark"),
          ]),
        ]),
        h("div", { class: "field" }, [
          h("label", { for: "badge" }, "Toolbar badge"),
          h("select", {
            id: "badge",
            onchange: (event) => persist({ ...settings, badgeMode: event.target.value }, { refresh: true }),
          }, [
            option("auto", "LIVE, otherwise today's games", settings.badgeMode === "auto"),
            option("live", "Only when a game is live", settings.badgeMode === "live"),
            option("today", "Today's game count", settings.badgeMode === "today"),
            option("off", "Hidden", settings.badgeMode === "off"),
          ]),
        ]),
        h("div", { class: "field" }, [
          h("label", { for: "live-mins" }, "Refresh while live (minutes)"),
          h("input", {
            id: "live-mins",
            type: "number",
            min: "1",
            max: "30",
            value: String(settings.liveIntervalMinutes),
            onchange: (event) => persist({ ...settings, liveIntervalMinutes: Number(event.target.value) }, { refresh: true }),
          }),
          h("span", { class: "hint" }, "Chrome's fastest alarm is about once a minute."),
        ]),
        h("div", { class: "field" }, [
          h("label", { for: "idle-mins" }, "Refresh when idle (minutes)"),
          h("input", {
            id: "idle-mins",
            type: "number",
            min: "1",
            max: "180",
            value: String(settings.idleIntervalMinutes),
            onchange: (event) => persist({ ...settings, idleIntervalMinutes: Number(event.target.value) }, { refresh: true }),
          }),
          h("span", { class: "hint" }, "Used when nobody you follow is playing."),
        ]),
        h("div", { class: "field span" }, [
          h("span", {}, "Notifications"),
          h("div", { class: "checks" }, [
            h("label", { class: "check" }, [
              h("input", {
                type: "checkbox",
                checked: settings.notifications.gameStart ? "checked" : null,
                onchange: (event) => persist({
                  ...settings,
                  notifications: { ...settings.notifications, gameStart: event.target.checked },
                }, { refresh: true }),
              }),
              h("span", {}, "Game start"),
            ]),
            h("label", { class: "check" }, [
              h("input", {
                type: "checkbox",
                checked: settings.notifications.finalScore ? "checked" : null,
                onchange: (event) => persist({
                  ...settings,
                  notifications: { ...settings.notifications, finalScore: event.target.checked },
                }, { refresh: true }),
              }),
              h("span", {}, "Final score"),
            ]),
            h("button", {
              type: "button",
              class: "ghost",
              onclick: async () => {
                if (preview) {
                  note = "Test alerts are available after you load the extension.";
                  render();
                  return;
                }
                await chrome.runtime.sendMessage({ type: "test-notification" });
                note = "Test notification sent.";
                render();
              },
            }, "Send a test"),
            h("span", { class: "saved" }, note),
          ]),
        ]),
      ]),
    ]),
    h("div", { class: "columns" }, [
      h("section", { class: "panel" }, [
        h("h2", {}, "YOUR TEAMS"),
        h("p", { class: "hint" }, "The eight favorites are built in. Turn one off or move it. Added teams can be removed."),
        ...teams.map((team, index) => teamRow(team, index, teams.length)),
      ]),
      h("section", { class: "panel" }, [
        h("h2", {}, "ADD A TEAM"),
        h("div", { class: "field" }, [
          h("label", { for: "league" }, "League"),
          h("select", {
            id: "league",
            onchange: (event) => { query = ""; loadCatalog(event.target.value); },
          }, groups.flatMap((group) => [
            h("optgroup", { label: group }, LEAGUES.filter((item) => item.group === group).map((item) => (
              option(item.id, item.label, item.id === leagueId)
            ))),
          ])),
        ]),
        h("div", { class: "field" }, [
          h("label", { for: "search" }, "Search"),
          h("input", {
            id: "search",
            type: "search",
            placeholder: `Find a ${league.short} team`,
            value: query,
            oninput: (event) => { query = event.target.value; render(); },
          }),
          h("span", { class: "hint" }, catalogStatus),
        ]),
        h("div", { class: "results" }, filteredCatalog().map((team) => {
          const key = `${league.league}:${team.id}`;
          const added = settings.teams.some((item) => item.key === key);
          return h("div", { class: "result" }, [
            logoNode(logoOf(team, resolvedTheme() === "dark"), team.displayName, team.abbreviation),
            h("div", { class: "team-copy" }, [
              h("strong", {}, team.displayName),
              h("span", {}, team.abbreviation || league.short),
            ]),
            h("button", {
              type: "button",
              class: "primary",
              disabled: added,
              onclick: () => addEspnTeam(team, league),
            }, added ? "Added" : "Add"),
          ]);
        })),
      ]),
    ]),
  ]));
  const search = document.querySelector("#search");
  if (search && document.activeElement !== search && query) {
    search.focus();
    search.setSelectionRange(query.length, query.length);
  }
}

function option(value, label, selected) {
  return h("option", { value, selected: selected ? "selected" : null }, label);
}

async function init() {
  if (!preview) {
    const stored = await chrome.storage.local.get("settings");
    settings = mergeSettings(stored.settings);
    if (!stored.settings) await chrome.storage.local.set({ settings });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.settings?.newValue) {
        settings = mergeSettings(changes.settings.newValue);
        render();
      }
    });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => render());
  }
  render();
}

init();
