# Score Tracker

A Manifest V3 Chrome extension that shows live scores, recent results, and upcoming games for the teams you follow. Scores come from ESPN's public site API. There is no API key.

Open the toolbar popup for Overview, Live, Upcoming, and Recent. Times use your browser's timezone (`Today 7:00 PM`, `Tomorrow 3:00 PM`, `Sun, Dec 27 · 1:00 PM`). While a game is in progress the toolbar badge says **LIVE**; otherwise it shows how many of your teams play today. A background alarm refreshes about every minute when a game is live or about to start, and every 15 minutes otherwise. Both intervals, the badge, notifications, and theme are on the Settings page. Notifications stay off until you turn them on.

Offseason teams show their record, last final, and next scheduled game. European clubs also follow their domestic cup and one UEFA club competition, and fixtures are listed once when the same game appears in more than one competition.

## Teams included

| Team | League | ESPN id |
| --- | --- | --- |
| Pittsburgh Steelers | NFL | 23 |
| Pittsburgh Penguins | NHL | 16 |
| Pittsburgh Pirates | MLB | 23 |
| Marshall Football | NCAA Football | 276 |
| Marshall Soccer | NCAA Men's Soccer | 6816 |
| West Virginia Football | NCAA Football | 277 |
| West Virginia Soccer | NCAA Men's Soccer | 5658 |
| Real Madrid | La Liga, plus Champions League, Copa del Rey, Supercopa, and the UEFA Super Cup when scheduled | 86 |

Marshall and West Virginia soccer use the same school crest as the football teams, so the popup labels them FB and SC.

## Install

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked**.
4. Select this folder — the one that contains `manifest.json`.

Pin **Score Tracker** from the puzzle-piece menu if you want it on the toolbar.

## Customize teams

Open Settings either way:

- Click the extension icon, then the gear in the popup header.
- On `chrome://extensions`, open **Score Tracker** details and choose **Extension options**.

Under **Your teams**:

- Flip the switch to hide a team without deleting it.
- Use the up and down arrows to change the order in the popup.

Under **Add a team**:

1. Pick a league. The list covers the NFL, NHL, MLB, NBA, NCAA football, NCAA men's and women's basketball and soccer, the Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Eredivisie, Liga Portugal, MLS, and the UEFA Champions League.
2. Search by name or abbreviation.
3. Choose **Add**.

Teams you add can be removed. The eight built-in favorites stay in the list; turn them off if you do not want them in the popup. Clubs from the major European leagues also follow their domestic cup and one UEFA club competition (Champions League, Europa League, or Conference League).

The same page sets the theme (match system, light, or dark), the toolbar badge, how often scores refresh, and game-start or final-score notifications. Use **Send a test** to confirm notifications after you enable them.

## Fonts

Barlow and Barlow Condensed are bundled under the SIL Open Font License. See `fonts/ATTRIBUTION.txt`.
