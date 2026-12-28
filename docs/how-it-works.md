# How Show MMR works

- Panorama reads the visible ranked MMR value from your local profile page.
- VScript stores recent ranked MMR history in Dota's local controller slot 3
  keybind file, using the original ShowMMR storage trick.
- Opening the local profile match-history page while idle saves current MMR and
  the latest completed ranked epoch as a separate pending baseline. It does not
  invent a result for the historical row used as the anchor.
- Capture requires your visible local profile, a loaded account snapshot, and
  stable ranked rows/MMR for three seconds. Lua validates the capture and computes
  the delta; existing observations cannot be overwritten by later UI refreshes.
- For a consecutive result, unchanged MMR or an available reconnect leaves pending intact.
  A win/loss result that conflicts with the MMR change also leaves pending intact.
  After a forward history gap, a stable completed/calibrated observation advances
  only the baseline, even if net MMR is unchanged. Missing results stay unknown;
  the next consecutive game can be recorded normally. Existing history-gap locks
  recover this way, but calibration and conflicting-match locks are retained.
- Opening history is not a save acknowledgement. Interrupted automatic captures
  retry with a five-second minimum interval, up to three attempts per request.
  A fresh post-game return to idle (marked by `ExpectResultAfter`), rating update, or
  manual refresh re-arms capture. Event-tab navigation and Play button label changes
  do not arm capture without that post-game marker. Entering matchmaking never
  starts a capture or opens the profile; a pending capture waits until the queue
  ends, and an already-open capture may finish.
- Launching into an idle dashboard does not request a baseline capture or open the
  profile. Automatic capture begins after returning from a game or on an explicit
  refresh, so the first ranked result can establish the baseline after the game.
- After returning from a game, history that still ends at the saved baseline row
  with unchanged MMR means Dota has not published the result yet; it is not
  treated as an acknowledgement. Post-game capture gets three more attempts,
  backing off 15, 30, and 60 seconds. A newer unranked row shows history has caught up.
  When Dota's last-match panel shows an unrecorded match newer than the
  baseline, capture is re-armed once for that match.
  A matching complete save snapshot is acknowledged immediately, without another
  three-second wait. Empty views retry after eight seconds; active stabilization
  and in-flight saves retain the longer timeout. Snapshot acknowledgement is not
  independent verification that the binding file has flushed to disk.
- The profile match-history page is scanned while it is open, so if Dota reloads
  the rows the MMR labels are applied again.
- The local profile adds an MMR tab beside Valve's match history, hero stats,
  and teammate stats tabs. Selecting it hides the four native content panels so
  their match rows cannot receive clicks, and hides the native Dota Plus
  subscription banner below the stats so the MMR content uses that height;
  profiles with Dota Plus already have that banner collapsed and keep it that
  way. Selecting a Valve tab closes MMR, lets Valve handle the selection, shows
  only that tab's native content, and restores the banner.
- The MMR tab summarizes the newest 100 saved ranked results, plots their
  after-match ratings starting from the rating before the oldest displayed
  match, groups matches by local calendar day, and shows streaks and rating
  records. The tab uses Dota's own Radiance font; its background is transparent
  over the native translucent profile backdrop. Cards use solid dark `#11151B`
  surfaces with 34px `#1A2028` header strips and muted 13px semi-bold section
  headings with wide letter spacing; daily rows, hero rows and streak rows use
  alternating dark stripes. Summary card headings stay 13.2px; summary card
  paddings are tightened while value sizes stay unchanged, values sit slightly
  lower and get a subtle synthetic weight increase because Panorama has no
  intermediate `font-weight` between bold and black. The chart has no axis,
  gridlines or legend: the lowest and highest MMR of the history (including the
  starting value) set its vertical range, a dashed line marks the starting MMR,
  and labels show the starting and current values. The area under the gold line
  is filled with thin gradient strips. The starting point is gray, wins green
  and losses red, and the last point is a ring. When points are closer than 16
  layout pixels the middle ones stay hoverable but invisible. Hover shows date,
  hero, change and MMR. Column captions sit above the day list. "MMR by hero"
  sums the saved matches whose hero is known from the loaded match history rows
  and says how many of the matches that covers; four 26px hero rows stay visible
  without a scrollbar, and only longer lists scroll with a 16px right gutter so
  the native scrollbar never covers the MMR totals. Day
  headers put a muted date and match count plus a bold, signed, colored daily
  total together on the left; clicking a header collapses only that day's
  matches. The newest day starts expanded, and open/closed state lasts while the
  profile page remains loaded. Match rows show local time, hero icon and name,
  result, MMR change and rating after the match; the date stays in the day
  header. Thin separators divide adjacent match rows. Hero names, icons, IDs and
  times come from matching profile history rows; if a native hero image is
  unavailable, an English hero name falls back to its standard icon asset. A
  missing hero name is shown as an em dash. The chart opens a match only when
  that row has a safe native match ID, passing it as the numeric argument to
  Dota's `DOTAShowMatchDetails` event; clickable rows have a stronger hover
  highlight and reveal a small open arrow on hover, while rows without an ID are
  inert, receive only a subtle hover highlight and show no tooltip. An empty
  daily list shows a centered neutral hint to play a ranked match instead of a
  blank list. The lower panels fill the remaining profile height, and the day
  list scrolls within that space. The day-header band matches the row height and
  centers its text; match-row labels and hero icons are centered vertically
  against each row strip; compact 22px streak rows keep all five records and the
  four hero rows inside the side column without clipping.
  Current streak counts use the proper singular and plural forms. A zero
  best-win streak uses the translated no-streak label, and each match row groups
  the hero with its icon and the result with its MMR change. Matches with a
  loaded Dota match ID open their native match-details page when clicked.
- The MMR tab and its settings section are localized from `resources/strings.json` for
  Minify's output language. Every Dota language has a table; English uses the
  script fallbacks, and `latam`/`portuguese` share Spanish/Brazilian. Hero names
  stay Dota's own native names.
- Settings > Show MMR has **Reset statistics**. The first click arms the destructive
  action and changes the label to **Confirm reset**; the arm expires after five seconds,
  and only a second click within that window sends the reset. Lua clears the account's
  saved history and rewrites `JOY1`-`JOY30` empty, but keeps `JOY31` settings and the
  current `JOY32` baseline, so the MMR tab empties and the next ranked match still
  records from the current rating. Other accounts and blocked storage are ignored.
- Normal matches without known stored MMR data stay unchanged.
- Console logging is intentionally verbose while this port is being stabilized:
  search `console.log` for `[ShowMMR]`.

The local storage file Dota writes is account-specific and lives under Steam
userdata:

```text
C:\Program Files (x86)\Steam\userdata\<steam_user_id>\570\local\cfg\user_keys_0_slot3.vcfg
```

Minify's patch hook supplies its actual Steam installation path to the runtime.
The loader checks that userdata path first, then falls back to Dota's game cfg
paths. Absolute `LoadKeyValues` support is an engine dependency, not a portable
file-I/O guarantee. The default path above is used only if the generated path
file is unavailable.

The VScript loader reads the same data from Dota's account-specific game cfg
search path:

```text
<dota 2 beta>\game\dota\cfg\user_keys_<account_id>_slot3.vcfg
```

The mod also accepts `cfg/user_keys_0_slot3.vcfg` when `JOY32` contains the
same-account `showmmr_user:<account_id>` marker written by this mod. Unmarked
shared slot files are ignored so another account's MMR history cannot leak into
a fresh account.

## Binding Storage Findings

The current mod uses Dota's local `user_keys_*_slot3.vcfg` controller bindings
as a small persistent key-value store:

- `JOY1` through `JOY30` store ranked MMR history (up to 600 records, 20 per page); `JOY31` stores the two settings toggles.
- `JOY32` stores the account marker and versioned pending baseline.
- Older three-field settings values are still read; new values store only the
  match-result and automatic-recording toggles.
- Each history page stores at most 20 records and at most 500 characters.
- Only the newest 600 matches are kept (up to 30 pages); the MMR tab still summarizes the newest 100.
  Files from older builds that used `JOY31` for history still load. Oldest records are dropped
  from both memory and serialized history on overflow.
- A malformed loaded page, conflicting account marker, or occupied non-mod
  binding blocks writing. It is not automatically cleared or repaired.

A stored history record currently looks like:

```text
1700000000:[6000,25]
```

That format is intentionally readable and conservative, but not space optimal.

Local inspection showed Dota creates these user key files:

```text
user_keys_0_slot0.vcfg
user_keys_0_slot1.vcfg
user_keys_0_slot2.vcfg
user_keys_0_slot3.vcfg
```

On the tested machine:

- `slot0` contains real user binds, such as `toggleconsole`, so it should be
  treated as off-limits.
- `slot1` and `slot2` were empty across sampled accounts.
- `slot3` was empty except for this mod's storage.

So a future shared Minify storage layer could conservatively use `slot1`,
`slot2`, and `slot3`, while avoiding `slot0`. With `JOY1` through `JOY32` in
three slots, this gives 96 possible binding cells. Reserving one cell for a
directory leaves about 95 data pages.

Candidate binding names seen in Dota key files include keyboard keys, mouse
buttons, gamepad buttons, analog axes, and joystick keys. For storage,
`JOY1` through `JOY32` are the least invasive because keyboard, mouse, and
gamepad names can collide with real player controls.

## Manual Test Seed

For debugging without waiting for a new ranked result, you can seed local data
manually. Close Dota first, then edit:

```text
C:\Program Files (x86)\Steam\userdata\<steam_user_id>\570\local\cfg\user_keys_0_slot3.vcfg
```

Example:

```text
"config"
{
	"bindings"
	{
		"JOY1" "1700000000:[6000,25],1699996400:[5975,-25]"
	}
}
```

The key is the match timestamp epoch. The value is `[mmr,change]`. Start Dota,
open your profile match history, and matching ranked rows should show the seeded
MMR values.

The account marker uses `JOY32` and looks like:

```text
"JOY32" "showmmr_user:123456789"
```
