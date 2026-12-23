import { shouldPollFast } from "../lib/alarm.js";
import { computeBadge } from "../lib/badge.js";
import { mergeSettings } from "../lib/defaults.js";
import { alarmPeriodMinutes, fetchJson, loadAll, refreshLive } from "../lib/espn.js";
import { notificationCopy, planNotifications } from "../lib/notifications.js";
import { localTimeZone } from "../lib/time.js";
import { flattenGames } from "../lib/view.js";

const ALARM = "score-tracker-refresh";

let chain = Promise.resolve();

function enqueue(task) {
  const run = chain.then(task, task);
  chain = run.then(() => {}, () => {});
  return run;
}

async function readSettings() {
  const data = await chrome.storage.local.get("settings");
  const settings = mergeSettings(data.settings);
  const storedTeams = data.settings?.teams || [];
  const missingDefaults = settings.teams.some((team) => !team.custom && !storedTeams.some((item) => item.key === team.key));
  if (!data.settings || missingDefaults) {
    await chrome.storage.local.set({ settings });
  }
  return settings;
}

async function readModel() {
  const data = await chrome.storage.local.get("model");
  return data.model || null;
}

async function ensureAlarm(settings, model) {
  const period = alarmPeriodMinutes(model?.teams || [], settings, new Date());
  const existing = await chrome.alarms.get(ALARM);
  if (existing && Number(existing.periodInMinutes) === Number(period)) return;
  chrome.alarms.create(ALARM, { periodInMinutes: period, delayInMinutes: period });
}

async function applyBadge(model, settings) {
  const badge = computeBadge(model?.teams || [], settings, new Date(), localTimeZone());
  await chrome.action.setBadgeText({ text: badge.text });
  await chrome.action.setBadgeBackgroundColor({ color: badge.color });
  if (chrome.action.setBadgeTextColor) {
    try {
      await chrome.action.setBadgeTextColor({ color: badge.textColor });
    } catch {
      /* Older Chrome builds omit this method. */
    }
  }
  await chrome.action.setTitle({ title: badge.title });
}

async function publishNotifications(items) {
  if (!items.length || !chrome.notifications?.create) return;
  const stored = await chrome.storage.local.get("noticeLinks");
  const noticeLinks = stored.noticeLinks || {};
  for (const item of items) {
    const copy = notificationCopy(item);
    noticeLinks[item.id] = item.game.link || "";
    chrome.notifications.create(item.id, {
      type: "basic",
      iconUrl: chrome.runtime.getURL("icons/icon128.png"),
      title: copy.title,
      message: copy.message,
    });
  }
  const keys = Object.keys(noticeLinks);
  if (keys.length > 40) {
    for (const key of keys.slice(0, keys.length - 40)) delete noticeLinks[key];
  }
  await chrome.storage.local.set({ noticeLinks });
}

async function refreshInner(mode) {
  const settings = await readSettings();
  const previous = await readModel();
  const now = new Date();
  const lastFull = previous?.fullRefreshAt ? Date.parse(previous.fullRefreshAt) : 0;
  const idleMs = (settings.idleIntervalMinutes || 15) * 60 * 1000;
  const stale = !lastFull || (now.getTime() - lastFull) > idleMs * 0.9;
  const fast = previous?.teams?.length && shouldPollFast(previous.teams, now);
  const model = mode === "alarm" && fast && !stale
    ? await refreshLive(previous, { fetchJson, now })
    : await loadAll(settings.teams.filter((team) => team.enabled !== false), {
      fetchJson,
      now,
      previous: previous?.teams || [],
    });
  const notices = planNotifications(
    previous?.teams ? flattenGames(previous.teams) : null,
    flattenGames(model.teams),
    settings,
  );
  await publishNotifications(notices);
  await chrome.storage.local.set({ model });
  await applyBadge(model, settings);
  await ensureAlarm(settings, model);
  return { ok: true, updatedAt: model.updatedAt, errors: model.errors || [] };
}

function refresh(mode) {
  return enqueue(() => refreshInner(mode).catch((error) => {
    console.error("Score Tracker refresh failed", error);
    return { ok: false, error: error?.message || "Refresh failed" };
  }));
}

chrome.runtime.onInstalled.addListener(() => {
  refresh("install");
});

chrome.runtime.onStartup.addListener(() => {
  refresh("startup");
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) refresh("alarm");
});

if (chrome.notifications?.onClicked) {
  chrome.notifications.onClicked.addListener(async (id) => {
    const stored = await chrome.storage.local.get("noticeLinks");
    const url = stored.noticeLinks?.[id];
    if (url) chrome.tabs.create({ url });
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message?.type) return false;
  if (message.type === "refresh" || message.type === "settings-updated") {
    refresh("full").then(sendResponse);
    return true;
  }
  if (message.type === "get-state") {
    Promise.all([readSettings(), readModel()]).then(([settings, model]) => {
      sendResponse({ settings, model });
    });
    return true;
  }
  if (message.type === "test-notification") {
    chrome.notifications.create("score-tracker-test", {
      type: "basic",
      iconUrl: chrome.runtime.getURL("icons/icon128.png"),
      title: "Score Tracker",
      message: "Game start and final alerts will look like this.",
    });
    sendResponse({ ok: true });
    return false;
  }
  return false;
});
