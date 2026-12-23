import { accentHex } from "../lib/color.js";
import { h, logoNode } from "../shared/dom.js";
import { formatUpdated, formatWhen, localTimeZone } from "../lib/time.js";
import { buildBoard, lastFinal, nextGame } from "../lib/view.js";

const params = new URLSearchParams(location.search);
const app = document.querySelector("#app");
const preview = params.has("preview") || !globalThis.chrome?.storage?.local;

let settings = null;
let model = null;
let tab = params.get("tab") || "overview";
let teamKey = params.get("team") || "all";
let refreshing = false;
let themeOverride = params.get("theme");

function resolvedTheme() {
  if (themeOverride === "light" || themeOverride === "dark") return themeOverride;
  const choice = settings?.theme || "system";
  if (choice === "light" || choice === "dark") return choice;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme() {
  document.documentElement.dataset.theme = resolvedTheme();
  document.documentElement.dataset.themeChoice = themeOverride || settings?.theme || "system";
}

function zone() {
  return localTimeZone();
}

function teams() {
  return (model?.teams || []).filter((team) => team);
}

function visibleTeams() {
  if (teamKey === "all") return teams();
  return teams().filter((team) => team.key === teamKey);
}

function placeWord(game) {
  if (game.homeAway === "away") return "Away";
  if (game.homeAway === "neutral") return "Neutral";
  return "Home";
}

function atWord(game) {
  return game.homeAway === "away" ? "at" : "vs";
}

function resultMark(game) {
  if (game.winner === "us") return "W";
  if (game.winner === "them") return "L";
  if (game.winner === "tie") return "T";
  return "";
}

function teamLogo(team, dark) {
  return dark && team.logoDark ? team.logoDark : team.logo;
}

function nameLine(name, rank, mark) {
  const kids = [rank ? `#${rank} ${name}` : name];
  if (mark) kids.push(h("span", { class: `pill ${mark.toLowerCase()}` }, mark));
  return h("div", { class: "name" }, kids);
}

function row({ logo, fallback, name, rank, mark, sub, score, ours, pending }) {
  return h("div", { class: ours ? "bug-row us" : "bug-row" }, [
    logoNode(logo, name, fallback),
    h("div", { class: "who" }, [
      nameLine(name, rank, mark),
      sub ? h("div", { class: "sub" }, sub) : null,
    ]),
    h("div", { class: pending ? "pts pending" : "pts" }, pending ? "" : (score == null || score === "" ? "–" : score)),
  ]);
}

function gameCard(game, team) {
  const dark = resolvedTheme() === "dark";
  const when = formatWhen(game.startTime, new Date(), zone(), game.timeValid !== false);
  const upcoming = game.status === "upcoming" || game.status === "postponed";
  const mark = game.status === "final" ? resultMark(game) : "";
  const record = [team.record, team.recordNote].filter(Boolean).join(" · ");
  const usSub = [record, placeWord(game)].filter(Boolean).join(" · ");
  const oppSub = game.opponent.rank ? `Ranked #${game.opponent.rank}` : "";
  const us = {
    logo: teamLogo(team, dark),
    fallback: team.abbreviation,
    name: team.shortName,
    rank: game.usRank,
    mark,
    sub: usSub,
    score: upcoming ? null : game.score.us,
    ours: true,
    pending: upcoming,
  };
  const opp = {
    logo: game.opponent.logo,
    fallback: game.opponent.abbreviation,
    name: game.opponent.shortName,
    rank: game.opponent.rank,
    sub: oppSub,
    score: upcoming ? null : game.score.them,
    pending: upcoming,
  };
  const away = game.homeAway === "away" ? us : opp;
  const home = game.homeAway === "away" ? opp : us;
  const ordered = (game.homeAway === "neutral" ? [us, opp] : [away, home]).map((item) => row(item));
  const kicker = h("header", { class: "card-kicker" }, [
    h("span", { class: "comp" }, competitionLabel(game, team)),
    game.preseason && competitionLabel(game, team) === "Spring Training" ? null : (game.preseason ? h("span", { class: "phase" }, "Preseason") : null),
    game.broadcast ? h("span", { class: "tv" }, game.broadcast) : null,
    h("span", { class: "spacer" }),
    game.link ? h("a", { class: "gc", href: game.link, target: "_blank", rel: "noopener noreferrer" }, "Gamecast") : null,
  ]);

  if (upcoming) {
    return h("article", { class: "card", style: `--accent:${accentHex(team.color, team.alternateColor)}` }, [
      kicker,
      h("div", { class: "match" }, [
        h("div", { class: "teams" }, ordered),
        h("div", { class: "when-block" }, [
          h("div", { class: "when-kicker" }, when.kicker),
          h("div", { class: "when-time" }, when.time || "TBD"),
          game.statusLabel ? h("div", { class: "when-note" }, game.statusLabel) : null,
        ]),
      ]),
    ]);
  }

  const foot = game.status === "live"
    ? h("footer", { class: "card-foot" }, [
      h("span", { class: "status-live" }, [h("span", { class: "live-dot" }), game.statusLabel || "Live"]),
      game.venue ? h("span", { class: "venue" }, game.venue) : null,
    ])
    : h("footer", { class: "card-foot" }, [
      h("span", { class: "status-final" }, game.statusLabel || "Final"),
      game.venue ? h("span", { class: "venue" }, game.venue) : null,
    ]);

  return h("article", { class: "card", style: `--accent:${accentHex(team.color, team.alternateColor)}` }, [
    kicker,
    ...ordered,
    foot,
  ]);
}

function resultSentence(game) {
  if (!game) return "No final on the books";
  const when = formatWhen(game.startTime, new Date(), zone(), true);
  const mark = resultMark(game);
  const score = `${game.score.us ?? "–"}–${game.score.them ?? "–"}`;
  return `Last: ${mark ? `${mark} ` : ""}${score} ${atWord(game)} ${game.opponent.shortName} · ${when.kicker}`;
}

function competitionLabel(game, team) {
  if (game.preseason && (game.sport === "baseball" || team?.sport === "baseball")) return "Spring Training";
  return game.competition || team?.sportLabel || "Game";
}

function nextSentence(game, team) {
  if (!game) return "No game scheduled";
  const when = formatWhen(game.startTime, new Date(), zone(), game.timeValid !== false);
  const label = game.preseason ? competitionLabel(game, team) : "Next";
  return `${label} · ${when.text} ${atWord(game)} ${game.opponent.shortName}`;
}

function offseasonCard(team) {
  const dark = resolvedTheme() === "dark";
  const upcoming = nextGame(team);
  const finalGame = lastFinal(team);
  const record = [team.sportLabel, [team.record, team.recordNote].filter(Boolean).join(" "), team.standing].filter(Boolean).join(" · ");
  return h("article", { class: "card", style: `--accent:${accentHex(team.color, team.alternateColor)}` }, [
    h("div", { class: "off-top" }, [
      logoNode(teamLogo(team, dark), team.name, team.abbreviation),
      h("div", { class: "off-lines" }, [
        h("div", { class: "name" }, [team.name, h("span", { class: "phase" }, "Offseason")]),
        record ? h("p", {}, record) : null,
        h("p", {}, upcoming?.link
          ? h("a", { href: upcoming.link, target: "_blank", rel: "noopener noreferrer" }, nextSentence(upcoming, team))
          : nextSentence(upcoming, team)),
        h("p", {}, resultSentence(finalGame)),
      ]),
    ]),
  ]);
}

function hero(team) {
  const dark = resolvedTheme() === "dark";
  const record = [team.sportLabel, [team.record, team.recordNote].filter(Boolean).join(" "), team.standing].filter(Boolean).join(" · ");
  const phase = team.phase === "live" ? "Live" : team.phase === "offseason" ? "Offseason" : "In season";
  return h("article", { class: "card hero", style: `--accent:${accentHex(team.color, team.alternateColor)}` }, [
    logoNode(teamLogo(team, dark), team.name, team.abbreviation),
    h("div", { class: "hero-copy" }, [
      h("div", { class: "name" }, [
        team.name,
        h("span", { class: team.phase === "live" ? "phase live" : "phase" }, [
          team.phase === "live" ? h("span", { class: "live-dot" }) : null,
          phase,
        ]),
      ]),
      record ? h("p", {}, record) : null,
      team.error ? h("p", {}, "Couldn't refresh — showing the last update.") : null,
    ]),
  ]);
}

function section(label, nodes, { live = false } = {}) {
  if (!nodes?.length) return null;
  return h("section", {}, [
    h("div", { class: live ? "section-label live" : "section-label" }, [
      live ? h("span", { class: "live-dot" }) : null,
      label,
    ]),
    h("div", { class: "stack" }, nodes),
  ]);
}

function teamByGame(game) {
  return teams().find((team) => team.key === game.teamKey);
}

function cardsFor(games) {
  return games.map((game) => {
    const team = teamByGame(game);
    return team ? gameCard(game, team) : null;
  }).filter(Boolean);
}

function emptyState(title, copy) {
  return h("div", { class: "empty" }, [h("strong", {}, title), copy]);
}

function overview(board) {
  const blocks = [
    section("Live now", cardsFor(board.live), { live: true }),
    section("Upcoming", cardsFor(board.upcoming)),
    section("Recent results", cardsFor(board.recent)),
    section("Offseason", board.offseason.map(offseasonCard)),
  ].filter(Boolean);
  if (!blocks.length) {
    return emptyState("No games yet", "Enable a team in Settings, or pull to refresh.");
  }
  return blocks;
}

function teamDetail(team) {
  const games = team.games || [];
  const live = games.filter((game) => game.status === "live");
  const upcoming = games.filter((game) => game.status === "upcoming" || game.status === "postponed");
  const recent = games.filter((game) => game.status === "final").sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
  const blocks = [
    hero(team),
    section("Live now", cardsFor(live), { live: true }),
    section("Upcoming", cardsFor(upcoming)),
    section("Recent results", cardsFor(recent)),
  ].filter(Boolean);
  if (live.length + upcoming.length + recent.length === 0) {
    blocks.push(emptyState("No games on the schedule", team.error || "This team has nothing listed right now."));
  }
  return blocks;
}

function listView(title, games, emptyTitle, emptyCopy) {
  if (!games.length) return emptyState(emptyTitle, emptyCopy);
  return section(title, cardsFor(games), { live: title.startsWith("Live") });
}

function buildBody() {
  if (!model) {
    return h("div", { class: "stack" }, [h("div", { class: "skeleton" }), h("div", { class: "skeleton" }), h("div", { class: "skeleton" })]);
  }
  const selected = visibleTeams();
  if (!selected.length) {
    return emptyState("No teams turned on", "Open Settings and enable the clubs you follow.");
  }
  if (teamKey !== "all" && selected[0]) return teamDetail(selected[0]);
  const board = buildBoard(selected, new Date());
  if (tab === "live") {
    const next = board.nextUp;
    const hint = next
      ? `Next up: ${next.teamShortName || next.teamAbbreviation} ${atWord(next)} ${next.opponent.shortName}, ${formatWhen(next.startTime, new Date(), zone(), next.timeValid !== false).text}.`
      : "None of your teams have a game on the clock.";
    return listView("Live now", board.live, "Nothing is live", hint);
  }
  if (tab === "upcoming") {
    return listView("Upcoming", board.allUpcoming, "No upcoming games", "Offseason teams are listed on Overview.");
  }
  if (tab === "recent") {
    return listView("Recent results", board.allRecent.slice(0, 40), "No final scores yet", "Finished games will collect here.");
  }
  return overview(board);
}

function tabButton(id, label, count) {
  return h("button", {
    type: "button",
    role: "tab",
    "aria-selected": tab === id ? "true" : "false",
    onclick: () => { tab = id; render(); },
  }, [
    label,
    count ? h("span", { class: "count" }, String(count)) : null,
  ]);
}

function chip(label, key, logo, fallback) {
  return h("button", {
    type: "button",
    class: "chip",
    "aria-pressed": teamKey === key ? "true" : "false",
    onclick: () => { teamKey = key; render(); },
  }, [
    key === "all" ? null : logoNode(logo, label, fallback),
    label,
  ]);
}

function iconRefresh() {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "aria-hidden": "true" }, [
    h("path", { d: "M20 12a8 8 0 1 1-2.2-5.5" }),
    h("path", { d: "M20 4v5h-5" }),
  ]);
}
function iconSun() {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "aria-hidden": "true" }, [
    h("circle", { cx: "12", cy: "12", r: "4" }),
    h("path", { d: "M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" }),
  ]);
}
function iconMoon() {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "aria-hidden": "true" }, [
    h("path", { d: "M21 14.5A8.5 8.5 0 1 1 9.5 3 7 7 0 0 0 21 14.5z" }),
  ]);
}
function iconGear() {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "aria-hidden": "true" }, [
    h("circle", { cx: "12", cy: "12", r: "3" }),
    h("path", { d: "M12 2v2.2M12 19.8V22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2 12h2.2M19.8 12H22M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" }),
  ]);
}

async function cycleTheme() {
  const order = ["system", "light", "dark"];
  const current = themeOverride || settings?.theme || "system";
  const next = order[(order.indexOf(current) + 1) % order.length];
  themeOverride = null;
  settings = { ...settings, theme: next };
  render();
  if (!preview && chrome.storage?.local) {
    const stored = await chrome.storage.local.get("settings");
    const merged = { ...(stored.settings || settings), theme: next };
    await chrome.storage.local.set({ settings: merged });
  }
}

async function onRefresh() {
  if (preview || refreshing) return;
  refreshing = true;
  render();
  try {
    await chrome.runtime.sendMessage({ type: "refresh" });
  } finally {
    refreshing = false;
    render();
  }
}

function openSettings() {
  if (preview || !chrome.runtime?.openOptionsPage) return;
  chrome.runtime.openOptionsPage();
}

function buildApp() {
  const selected = visibleTeams();
  const board = buildBoard(selected, new Date());
  const dark = resolvedTheme() === "dark";
  const errors = (model?.errors || []).length;
  return h("div", { class: "app" }, [
    h("div", { class: "top" }, [
      h("header", { class: "header" }, [
        h("div", { class: "brand" }, [
          h("img", { src: "../icons/icon48.png", alt: "" }),
          h("div", {}, [
            h("div", { class: "brand-name" }, "SCORE TRACKER"),
            h("div", { class: "updated" }, refreshing ? "Refreshing…" : formatUpdated(model?.updatedAt, new Date(), zone())),
          ]),
        ]),
        h("div", { class: "header-actions" }, [
          h("button", {
            type: "button",
            class: refreshing ? "icon-btn is-busy" : "icon-btn",
            title: "Refresh scores",
            "aria-label": "Refresh scores",
            onclick: onRefresh,
          }, iconRefresh()),
          h("button", {
            type: "button",
            class: "icon-btn",
            title: `Theme: ${themeOverride || settings?.theme || "system"}`,
            "aria-label": `Theme ${themeOverride || settings?.theme || "system"}. Activate to change.`,
            onclick: cycleTheme,
          }, dark ? iconMoon() : iconSun()),
          h("button", {
            type: "button",
            class: "icon-btn",
            title: "Settings",
            "aria-label": "Open settings",
            onclick: openSettings,
          }, iconGear()),
        ]),
      ]),
      h("nav", { class: "tabs", role: "tablist", "aria-label": "Score views" }, [
        tabButton("overview", "Overview"),
        tabButton("live", "Live", board.live.length),
        tabButton("upcoming", "Upcoming", board.allUpcoming.length || null),
        tabButton("recent", "Recent"),
      ]),
      h("div", { class: "chips" }, [
        chip("All", "all"),
        ...teams().map((team) => chip(team.chip || team.shortName, team.key, teamLogo(team, dark), team.abbreviation)),
      ]),
    ]),
    h("div", { class: "scroller" }, [
      errors ? h("div", { class: "banner" }, "Some teams didn't refresh. Showing the last scores we have.") : null,
      ...[].concat(buildBody()),
      h("p", { class: "source" }, "Public scores from ESPN · times in your timezone"),
    ]),
  ]);
}

function render() {
  applyTheme();
  const scroller = document.querySelector(".scroller");
  const scroll = scroller?.scrollTop || 0;
  const chipScroll = document.querySelector(".chips")?.scrollLeft || 0;
  app.replaceChildren(buildApp());
  const nextScroller = document.querySelector(".scroller");
  const nextChips = document.querySelector(".chips");
  if (nextScroller) nextScroller.scrollTop = scroll;
  if (nextChips) nextChips.scrollLeft = chipScroll;
}

async function maybeRefresh() {
  const updated = model?.updatedAt ? Date.parse(model.updatedAt) : 0;
  const age = Date.now() - updated;
  const live = teams().some((team) => team.phase === "live" || team.games?.some((game) => game.status === "live"));
  if (!updated || age > (live ? 60 * 1000 : 10 * 60 * 1000)) {
    refreshing = true;
    render();
    try {
      await chrome.runtime.sendMessage({ type: "refresh" });
    } finally {
      refreshing = false;
      render();
    }
  }
}

async function init() {
  applyTheme();
  render();
  if (preview) {
    try {
      const response = await fetch("../preview/snapshot.json");
      const data = await response.json();
      settings = data.settings;
      model = data.model;
    } catch {
      model = { updatedAt: null, teams: [], errors: [{ key: "preview", message: "Missing preview snapshot" }] };
      settings = { theme: "system", teams: [] };
    }
    render();
    return;
  }
  const state = await chrome.runtime.sendMessage({ type: "get-state" });
  settings = state?.settings || settings;
  model = state?.model || null;
  render();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.settings?.newValue) settings = changes.settings.newValue;
    if (changes.model) model = changes.model.newValue || null;
    render();
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if ((settings?.theme || "system") === "system") render();
  });
  setInterval(() => render(), 30000);
  maybeRefresh();
}

if (params.has("tall")) document.documentElement.classList.add("tall");
init();
