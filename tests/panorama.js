// Run with: node tests/panorama.js. No Dota process or real bindings are touched.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const scripts = path.join(__dirname, '../files_uncompiled/panorama/scripts');
let now = 1783409000000, local = true, mmr = '6,025', calibration = 'MMRCalibrated';
const data = {UIState: 3}, tables = {}, sent = [], scheduled = [], events = [], names = [], logs = [];
const playClasses = new Set(['PlayButtonStartsSearching']), dashboardClasses = new Set();
const core = {Data: {ShowMMR: data}};
let profileTabPanel = null;
const registeredEvents = [];
const nativePanels = {
    RecentGames: {id: 'RecentGames', visible: true},
    RecentGamesOptionsContainer: {id: 'RecentGamesOptionsContainer', visible: true},
    HeroStatsGrid: {id: 'HeroStatsGrid', visible: false},
    TeammateStats: {id: 'TeammateStats', visible: false},
};
let haveDotaPlus = false;
const dotaPlusBanner = {id: 'DotaPlusStatsBanner', visible: true, GetParent: () => root};
const findPanel = (panel, id) => {
    if (!panel) return null;
    if (panel.id === id) return panel;
    for (const child of panel.children || []) {
        const found = findPanel(child, id);
        if (found) return found;
    }
    return null;
};
const root = {
    paneltype: 'DOTAProfileHeroStatsPage', visible: true,
    children: [...Object.values(nativePanels), dotaPlusBanner],
    BHasClass: name => name === 'PageVisible' || name === calibration || (name === 'LocalUser' && local) ||
        (name === 'HaveDotaPlus' && haveDotaPlus),
    FindAncestor: name => name === 'DashboardCore' ? core : null,
    GetParent: () => null,
    FindChildTraverse: id => id === 'MMRNumber' ? {text: mmr, BHasClass: () => false, GetParent: () => root} :
        findPanel(root, id),
};
const play = {paneltype: 'DOTAPlay', BHasClass: name => playClasses.has(name)};
const dashboard = {FindChildInLayoutFile: () => core,
    FindChildTraverse: () => play,
    BHasClass: name => dashboardClasses.has(name)};
const $ = id => id === '#Dashboard' ? dashboard : null;
Object.assign($, {
    Msg: message => logs.push(message), GetContextPanel: () => root,
    Schedule: (delay, callback) => scheduled.push(callback),
    DispatchEvent: (name, ...args) => events.push([name, ...args]),
    CreatePanel: (type, parent, id) => {
        const panel = {
            id, type, parent, children: [], style: {}, visible: true,
            FindChildTraverse: childId => findPanel(panel, childId),
            RemoveAndDeleteChildren() { this.children = []; },
            SetPanelEvent(name, callback) { this[name] = callback; },
            GetAttributeString: () => '',
            SetAttributeString(name, value) { this.attributes = this.attributes || {}; this.attributes[name] = value; },
            SetImage(value) { this.image = value; },
        };
        parent.children.push(panel);
        return panel;
    },
    RegisterForUnhandledEvent: name => {
        registeredEvents.push(name);
        if (['DOTAGameUIStateChanged', 'DOTARankUpdated', 'DOTAGameAccountClientUpdated'].includes(name)) {
            throw new Error('unsupported unhandled event');
        }
    },
    Localize: (text, panel) => text === '{i:showmmr}' ? String(panel.mmr) : text,
});
const context = vm.createContext({$, Date: class extends Date { static now() { return now; } },
    GameUI: {}, // Current Dota dashboard has no GetDotaGameUIState method.
    GameEvents: {SendCustomGameEventToServer: (name, payload) => { names.push(name); sent.push(payload); }},
    CustomNetTables: {GetTableValue: (_, key) => tables[key], SubscribeNetTableListener() {}},
});
for (const script of ['base', 'profile', 'profile_nav', 'profile_days', 'profile_tab', 'last_match']) {
    vm.runInContext(fs.readFileSync(path.join(scripts, `show_mmr_${script}.js`), 'utf8'), context);
}
assert.doesNotMatch(
    fs.readFileSync(path.join(scripts, 'show_mmr_match_probe.js'), 'utf8'),
    /RegisterForUnhandledEvent\("DOTAGameUIStateChanged"/
);
const startupScheduleCount = scheduled.length;
assert.doesNotThrow(() => context.ShowMMR_Init());
assert.equal(data.Installed, true, 'unsupported optional events cannot abort initialization');
assert.equal(data.UIState, 3, 'initial dashboard state is loaded without a UI-state event');
assert.equal(registeredEvents.includes('DOTAGameUIStateChanged'), false, 'UI-state changes are polled');
assert.equal(scheduled.length, startupScheduleCount + 1,
    'startup schedules dashboard polling but not a delayed profile-opening refresh');
dashboardClasses.add('IsInGame');
context.ShowMMR_WatchDashboard();
assert.equal(data.UIState, 2, 'poller detects entering a match');
dashboardClasses.delete('IsInGame');
context.ShowMMR_WatchDashboard();
assert.equal(data.UIState, 3, 'poller detects returning to dashboard');
data.IsIdle = context.ShowMMR_IsIdle;
data.FinishCapture = success => context.ShowMMR_FinishCapture(data, success);
const snapshot = (revision, records, user = '123', pending = {phase: 0}) => {
    tables.page1 = {user, revision, records};
    tables.state = {user, revision, pages: Object.keys(records).length ? 1 : 0,
        count: Object.keys(records).length, blocked: 0, pending};
    context.ShowMMR_LoadHistory(data);
};
const wasIdle = data.WasIdle;
playClasses.add('LobbyVisible');
tables.state = {user: '123', revision: 1, pages: 0, count: 0, blocked: 0, pending: {phase: 0}};
context.ShowMMR_WatchDashboard();
assert.equal(data.historyReady, true, 'dashboard retries history when Lua publishes it after startup');
data.WasIdle = wasIdle;
playClasses.delete('LobbyVisible');
const startupIdle = data.WasIdle;
data.WasIdle = false;
context.ShowMMR_WatchDashboard();
scheduled.pop();
assert.equal(data.CaptureRequested, false, 'an idle dashboard at startup does not request a baseline capture');
assert.equal(data.Refreshing, false, 'startup does not open the profile for an automatic capture');
assert.equal(events.some(([name]) => name === 'DOTAShowLocalProfileHeroStatsPage'), false);
const startupRankUpdateSchedules = scheduled.length;
context.ShowMMR_RankUpdated();
assert.equal(data.CaptureRequested, false, 'a startup rank refresh does not arm an automatic profile visit');
assert.equal(scheduled.length, startupRankUpdateSchedules, 'startup rank updates do not schedule profile capture');
data.WasIdle = startupIdle;

// Reuse this minimal Panorama environment for the Lua/JS round-trip check.
exports.step = input => {
    now = input.now * 1000;
    mmr = input.mmr;
    local = input.local !== false;
    calibration = input.calibration || 'MMRCalibrated';
    playClasses.clear();
    for (const name of input.playClasses || ['PlayButtonStartsSearching']) playClasses.add(name);
    for (const key of Object.keys(tables)) delete tables[key];
    Object.assign(tables, input.tables);
    context.ShowMMR_LoadHistory(data);
    const row = {...input.row, isRanked: true};
    const entry = {BHasClass: name => (input.row.classes || ['Won']).includes(name)};
    row.finished = context.ShowMMR_ProfileFinished(entry, input.row.duration || '30:00', row.epoch);
    row.outcome = context.ShowMMR_ProfileOutcome(entry);
    const start = sent.length;
    context.ShowMMR_ProfileAttachNewest(data, row, root, input.previous);
    const getContext = $.GetContextPanel;
    const running = context.ShowMMR_ProfileScannerRunning;
    try {
        $.GetContextPanel = () => ({...root, visible: false});
        context.ShowMMR_ProfileScannerRunning = true;
        context.ShowMMR_ProfileScanRows();
    } finally {
        $.GetContextPanel = getContext;
        context.ShowMMR_ProfileScannerRunning = running;
    }
    return sent.slice(start).map((payload, index) => ({name: names[start + index], payload}));
};

if (require.main === module) {
const originalLocalize = $.Localize;
$.Localize = (_, panel) => panel.idText;
for (const id of ['8883733433', '18446744073709551615']) {
    assert.equal(context.ShowMMR_ProfileMatchID({idText: id}), id);
}
for (const id of ['{s:match_id}', '', '0', '000123', '8,883,733,433', '1e10', '18446744073709551616']) {
    assert.equal(context.ShowMMR_ProfileMatchID({idText: id}), null);
}
assert.equal(context.ShowMMR_ProfileHeroIcon({
    FindChildrenWithClassTraverse: name => name === 'HeroImage' ?
        [{heroname: 'npc_dota_hero_axe'}] : [],
}), 'hero:npc_dota_hero_axe');
assert.equal(context.ShowMMR_ProfileHeroIcon({
    FindChildrenWithClassTraverse: name => name === 'HeroIcon' ?
        [{GetAttributeString: (name, fallback) => name === 'src' ? 'file://{images}/heroes/axe.png' : fallback}] : [],
}), 'image:file://{images}/heroes/axe.png');
assert.equal(context.ShowMMR_ProfileHeroIcon({
    FindChildrenWithClassTraverse: () => [],
}, {text: 'Grimstroke'}), 'name:Grimstroke',
'visible English hero names provide an icon fallback when the native row exposes no image panel');
assert.equal(context.ShowMMR_ProfileHeroIcon({
    FindChildrenWithClassTraverse: () => [],
}, {heroname: 'npc_dota_hero_grimstroke'}), 'hero:npc_dota_hero_grimstroke',
'hero entity attributes are preferred over display-name guesses');
assert.equal(context.ShowMMR_ProfileHeroIcon({FindChildrenWithClassTraverse: () => []}), '');
const fallbackIconParent = {children: []};
const fallbackIcon = context.ShowMMR_ProfileTabCreateDayHeroIcon(
    fallbackIconParent, 'FallbackHeroIcon', 'name:Grimstroke');
assert.equal(fallbackIcon.type, 'Image');
assert.equal(fallbackIcon.image, 'file://{images}/heroes/icons/grimstroke.png');
$.Localize = originalLocalize;
const netHistory = {};
for (let i = 1; i <= 105; i++) netHistory[1000 + i] = [6000, i - 50];
netHistory[2000] = [0, 0];
netHistory.invalid = [6000, 'not a delta'];
const last100 = context.ShowMMR_ProfileTotals100(netHistory, Math.floor(now / 1000));
assert.equal(last100.count, 100, 'limit the display to the newest 100 saved ranked results');
assert.equal(last100.gained, 1540);
assert.equal(last100.lost, 990);
assert.equal(last100.net, 550);
assert.equal(last100.wins, 55);
assert.equal(last100.losses, 44);
assert.equal(last100.matches[0].epoch, 1006, 'oldest displayed match is on the left');
assert.equal(last100.matches[99].epoch, 1105, 'newest displayed match is on the right');
const largeHistory = {};
for (let i = 1; i <= 650; i++) largeHistory[10000 + i] = [6000, 0];
const lastFromLarge = context.ShowMMR_ProfileTotals100(largeHistory, Math.floor(now / 1000));
assert.equal(lastFromLarge.count, 100, 'a 600-record history still shows only the newest 100 matches');
assert.equal(lastFromLarge.matches[0].epoch, 10551);
assert.equal(lastFromLarge.matches[99].epoch, 10650);
assert.equal(context.ShowMMR_ProfileTotals100({
    1: [6000, 25], 2: [5975, -30], 3: [0, 0],
}, Math.floor(now / 1000)).count, 2, 'exclude uncalibrated records');
const date = new Date(now);
const todayStart = Math.floor(new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() / 1000);
const detailedHistory = {
    [todayStart - 86400 + 60]: [6005, 5],
    [todayStart + 60]: [6030, 25],
    [todayStart + 120]: [6000, -30],
    [todayStart + 180]: [5990, -10],
};
const total = context.ShowMMR_ProfileTabBuildSummary(detailedHistory, todayStart + 300, {
    [todayStart + 180]: {hero: 'Axe', hero_icon: 'hero:npc_dota_hero_axe', time: '21:15', match_id: '8883733433'},
});
assert.equal(total.count, 4);
assert.equal(total.net, -10);
assert.equal(total.gained, 30);
assert.equal(total.lost, 40);
assert.equal(total.wins, 2);
assert.equal(total.losses, 2);
assert.equal(total.today, -15);
assert.equal(total.minimum, 5990);
assert.equal(total.maximum, 6030);
assert.equal(total.current, 5990);
assert.equal(total.bestWins, 2);
assert.equal(total.worstLosses, 2);
assert.equal(total.currentStreak, -2);
assert.equal(context.ShowMMR_ProfileTabChartPoints(total)[0].mmr, 6000,
    'the chart begins at MMR immediately before the oldest match');
assert.equal(total.days.length, 2);
assert.equal(total.days[0].key, context.ShowMMR_ProfileTabDateKey(new Date((todayStart + 60) * 1000)),
    'local calendar day groups are newest first');
assert.equal(total.days[0].matches[0].epoch, todayStart + 180, 'matches within a day are newest first');
assert.equal(total.days[0].matches[0].hero, 'Axe', 'hero metadata is joined by match epoch');
assert.equal(total.days[0].matches[0].time, '21:15', 'the match row shows local time without duplicating its day');
assert.equal(total.days[0].matches[0].heroIcon, 'hero:npc_dota_hero_axe');
assert.equal(total.days[0].matches[1].hero, '', 'missing hero metadata stays available for the em dash fallback');
assert.equal(total.days[1].matches[0].mmr, 6005, 'history MMR is retained for chart and rows');
assert.equal(total.days[0].matches[0].match_id, '8883733433', 'match ID is joined by match epoch');
const emptySummary = context.ShowMMR_ProfileTabBuildSummary({}, todayStart + 300);
assert.equal(emptySummary.count, 0);
assert.equal(emptySummary.days.length, 0);
assert.equal(emptySummary.bestWins, 0);
assert.equal(emptySummary.currentStreak, 0);
const openingHighSummary = context.ShowMMR_ProfileTabBuildSummary(
    {[todayStart + 240]: [6030, -25]}, todayStart + 300);
assert.equal(openingHighSummary.maximum, 6055,
    'the opening MMR is included when it is the chart maximum');
assert.equal(context.ShowMMR_ProfileTabChartPoints(openingHighSummary)[0].mmr, 6055);
assert.equal(context.ShowMMR_ProfileTabChartPoints(openingHighSummary).length, 2,
    'a single result still charts both the starting and ending ratings');
const openingLowSummary = context.ShowMMR_ProfileTabBuildSummary(
    {[todayStart + 240]: [6030, 25]}, todayStart + 300);
assert.equal(openingLowSummary.minimum, 6005,
    'the opening MMR is included when it is the chart minimum');
const rowOutcomeSummary = context.ShowMMR_ProfileTabBuildSummary(
    {[todayStart + 240]: [5990, 0]}, todayStart + 300,
    {[todayStart + 240]: {outcome: 1}},
);
assert.equal(rowOutcomeSummary.matches[0].result, 'win', 'the native match result overrides a neutral MMR delta');
assert.equal(rowOutcomeSummary.wins, 1);
assert.equal(rowOutcomeSummary.currentStreak, 1);
assert.equal(context.ShowMMR_ProfileTabChartX(0, 1, 200, 8), 8,
    'a one-point sequence remains at the left edge');
assert.equal(context.ShowMMR_ProfileTabChartX(0, 100, 200, 8), 8);
assert.equal(context.ShowMMR_ProfileTabChartX(99, 100, 200, 8), 208);
data.historyReady = true;
data.history = detailedHistory;
profileTabPanel = {
    id: 'ShowMMRTabContent', visible: false, children: [], style: {},
    FindChildTraverse: id => findPanel(profileTabPanel, id),
    GetAttributeString: () => '',
};
profileTabPanel.children.push({
    id: 'ShowMMRDailyScroll', children: [], style: {},
    FindChildTraverse: id => findPanel(profileTabPanel.children[0], id),
    RemoveAndDeleteChildren() { this.children = []; },
});
const trendPlot = $.CreatePanel('Panel', profileTabPanel, 'ShowMMRTrendPlot');
trendPlot.actuallayoutwidth = 800;
trendPlot.actuallayoutheight = 200;
trendPlot.actualuiscale_x = 1;
trendPlot.actualuiscale_y = 1;
const trendFill = $.CreatePanel('Panel', trendPlot, 'ShowMMRTrendFill');
const trendDash = $.CreatePanel('Panel', trendPlot, 'ShowMMRTrendDash');
for (let i = 0; i < 100; i++) $.CreatePanel('Panel', trendPlot, `ShowMMRTrendLine${i}`).visible = false;
for (let i = 0; i < 101; i++) $.CreatePanel('Panel', trendPlot, `ShowMMRTrendPoint${i}`).visible = false;
$.CreatePanel('Label', trendPlot, 'ShowMMRTrendStartLabel');
$.CreatePanel('Label', trendPlot, 'ShowMMRTrendCurrentLabel');
for (const id of ['ShowMMRNet', 'ShowMMRGained', 'ShowMMRLost', 'ShowMMRRecord', 'ShowMMRToday',
    'ShowMMRCurrentStreak', 'ShowMMRBestWins', 'ShowMMRWorstLosses', 'ShowMMRMaximum', 'ShowMMRMinimum']) {
    $.CreatePanel('Label', profileTabPanel, id);
}
root.children.push(profileTabPanel);
const topOf = panel => Number(panel.style.position.split('px ')[1]);
const leftOf = panel => Number(panel.style.position.split('px ')[0]);
const centerX = panel => leftOf(panel) + parseFloat(panel.style.width) / 2;
const centerY = panel => topOf(panel) + parseFloat(panel.style.height) / 2;
const shown = (parent, prefix) => parent.children.filter(child => child.id.startsWith(prefix) && child.visible);
const trendPointAt = i => trendPlot.FindChildTraverse(`ShowMMRTrendPoint${i}`);
for (const count of [1, 2, 20, 100]) {
    const panelWidth = count === 1 ? 320 : 1200;
    trendPlot.actuallayoutwidth = panelWidth;
    trendPlot.actuallayoutheight = 148;
    const chartHistory = {};
    for (let i = 0; i < count; i++) {
        chartHistory[todayStart + 60 * (i + 1)] = [6000 + i * 5, i % 2 ? -5 : 25];
    }
    const chartSummary = context.ShowMMR_ProfileTabBuildSummary(chartHistory, todayStart + 12000);
    context.ShowMMR_ProfileTabRenderTrend(profileTabPanel, chartSummary);
    assert.equal(shown(trendPlot, 'ShowMMRTrendPoint').length, count + 1);
    assert.equal(shown(trendPlot, 'ShowMMRTrendLine').length, count);
    assert.equal(centerX(trendPointAt(0)), 28);
    assert.equal(centerX(trendPointAt(count)), panelWidth - 28);
    for (let i = 0; i <= count; i++) {
        assert.ok(centerY(trendPointAt(i)) >= 24 - 1e-9 && centerY(trendPointAt(i)) <= 118 + 1e-9);
    }
    assert.equal(trendPointAt(0).style.backgroundColor, '#8C96A2');
    assert.ok(trendPointAt(count).style.border.startsWith('4px solid '), 'the last point is a ring');
    assert.ok(shown(trendDash, 'ShowMMRTrendDashMark').every(mark =>
        Math.abs(topOf(mark) + 0.5 - centerY(trendPointAt(0))) < 1e-9), 'dashes sit at the start MMR');
    const strips = shown(trendFill, 'ShowMMRTrendFillStrip');
    assert.ok(strips.length > 0 && strips.every(strip => topOf(strip) + parseFloat(strip.style.height) <= 148 + 1e-9));
    for (const id of ['ShowMMRTrendStartLabel', 'ShowMMRTrendCurrentLabel']) {
        const label = trendPlot.FindChildTraverse(id);
        assert.ok(leftOf(label) >= 0 && leftOf(label) + 80 <= panelWidth);
        assert.ok(topOf(label) >= 0 && topOf(label) + 18 <= 148, `${id} is not clipped`);
    }
    if (count === 100) {
        assert.equal(trendPointAt(50).style.opacity, '0', 'crowded middle points are hidden');
        assert.equal(trendPointAt(100).style.opacity, '1');
        assert.equal(trendPointAt(0).style.opacity, '1');
    } else if (count > 1) {
        assert.equal(trendPointAt(1).style.opacity, '1');
    }
}
context.ShowMMR_ProfileTabRenderTrend(profileTabPanel, emptySummary);
assert.equal(trendPlot.FindChildTraverse('ShowMMRTrendStartLabel').visible, false);
assert.equal(trendPlot.FindChildTraverse('ShowMMRTrendCurrentLabel').visible, false);
assert.equal(shown(trendFill, 'ShowMMRTrendFillStrip').length, 0);
assert.equal(shown(trendDash, 'ShowMMRTrendDashMark').length, 0);
const exampleSummary = context.ShowMMR_ProfileTabBuildSummary({
    [todayStart + 60]: [2213, 40],
    [todayStart + 120]: [2173, -40],
    [todayStart + 180]: [2213, 40],
}, todayStart + 300);
trendPlot.actuallayoutwidth = 2400;
trendPlot.actuallayoutheight = 296;
trendPlot.actualuiscale_x = 2;
trendPlot.actualuiscale_y = 2;
context.ShowMMR_ProfileTabRenderTrend(profileTabPanel, exampleSummary);
assert.equal(centerY(trendPointAt(1)), 24, 'the highest MMR is at the top inset');
assert.equal(centerY(trendPointAt(0)), 118, 'the lowest MMR is at the bottom inset');
assert.equal(trendPlot.FindChildTraverse('ShowMMRTrendStartLabel').text, '2 173');
assert.equal(trendPlot.FindChildTraverse('ShowMMRTrendCurrentLabel').text, '2 213');
assert.ok(context.ShowMMR_ProfileTabTooltipText(
    context.ShowMMR_ProfileTabChartPoints(exampleSummary)[0], {trend_start: 'Start'}) === 'Start: 2 173 MMR');

const heroStats = context.ShowMMR_ProfileTabHeroStats([
    {hero: 'Skywrath Mage', heroIcon: '', change: -40}, {hero: 'Grimstroke', heroIcon: '', change: -40},
    {hero: 'Bristleback', heroIcon: '', change: 40}, {hero: '', heroIcon: '', change: 25},
    {hero: 'constructor', heroIcon: '', change: 0},
]);
assert.deepEqual(Array.from(heroStats.heroes, hero => hero.name),
    ['Bristleback', 'constructor', 'Grimstroke', 'Skywrath Mage']);
assert.equal(heroStats.known, 4);
const russianHeroStrings = {hero_matches_one: '{0} матч', hero_matches_few: '{0} матча', hero_matches_many: '{0} матчей'};
for (const [value, text] of [[1, '1 матч'], [2, '2 матча'], [5, '5 матчей'], [11, '11 матчей'], [21, '21 матч']]) {
    assert.equal(context.ShowMMR_ProfileTabPlural(russianHeroStrings, 'hero_matches_', value), text);
}
const heroPanel = {children: [], FindChildTraverse: id => findPanel(heroPanel, id)};
const heroScroll = $.CreatePanel('Panel', heroPanel, 'ShowMMRHeroScroll');
heroScroll.RemoveAndDeleteChildren = function () { this.children = []; };
const heroCoverage = $.CreatePanel('Label', heroPanel, 'ShowMMRHeroCoverage');
heroPanel.children.push(heroScroll, heroCoverage);
for (const [names, height] of [[1, '26px'], [3, '78px'], [4, '104px'], [6, '104px']]) {
    context.ShowMMR_ProfileTabRenderHeroes(heroPanel, {
        matches: Array.from({length: names}, (_, i) => ({hero: `Hero ${i}`, heroIcon: '', change: 25})),
    }, {...russianHeroStrings, no_hero: '—', heroes_coverage: '{0} из {1}'});
    assert.equal(heroScroll.style.height, height);
    assert.equal(heroScroll.children.length, names, 'every hero stays reachable by scrolling');
    assert.equal(heroCoverage.text, '');
    assert.equal(heroScroll.style.overflow, names > 4 ? 'squish scroll' : 'clip',
        'four heroes get no scrollbar; longer lists scroll');
    assert.equal(heroScroll.children[0].style.height, '26px');
    const heroName = heroScroll.children[0].children.find(child => child.id === 'ShowMMRHeroName0');
    assert.equal(heroName.style.marginLeft, '5px', 'a row without an icon keeps the left inset');
    const heroTotal = heroScroll.children[0].children.find(child => child.id === 'ShowMMRHeroTotal0');
    assert.equal(heroTotal.style.marginRight, names > 4 ? '16px' : '5px',
        'the scrollbar gutter stays clear of the MMR change; rows never pad past their width');
}
context.ShowMMR_ProfileTabRenderHeroes(heroPanel, {
    matches: [{hero: 'Axe', heroIcon: '', change: 25}, {hero: '', heroIcon: '', change: -25}],
}, {...russianHeroStrings, no_hero: '—', heroes_coverage: '{0} из {1}'});
assert.equal(heroCoverage.text, '1 из 2');
assert.equal(context.ShowMMR_ProfileTabDayTotalText(0), '±0');
assert.equal(context.ShowMMR_ProfileTabDayTotalColor(0), '#D7DCE1');
assert.equal(context.ShowMMR_ProfileTabDayTotalColor(40), '#70BE50');
assert.equal(context.ShowMMR_ProfileTabDayTotalColor(-40), '#DC483A');
const russianStreakStrings = {
    current_wins_one: '{0} победа', current_wins_few: '{0} победы', current_wins_many: '{0} побед',
    current_losses_one: '{0} поражение', current_losses_few: '{0} поражения', current_losses_many: '{0} поражений',
};
assert.equal(context.ShowMMR_ProfileTabStreakText(russianStreakStrings, 'wins', 1), '1 победа');
assert.equal(context.ShowMMR_ProfileTabStreakText(russianStreakStrings, 'wins', 2), '2 победы');
assert.equal(context.ShowMMR_ProfileTabStreakText(russianStreakStrings, 'wins', 5), '5 побед');
assert.equal(context.ShowMMR_ProfileTabStreakText(russianStreakStrings, 'losses', -1), '1 поражение');
assert.equal(context.ShowMMR_ProfileTabStreakText(russianStreakStrings, 'losses', -2), '2 поражения');
assert.equal(context.ShowMMR_ProfileTabStreakText(russianStreakStrings, 'losses', -5), '5 поражений');
const tooltipPoint = trendPlot.FindChildTraverse('ShowMMRTrendPoint2');
tooltipPoint.onmouseover();
assert.equal(events.at(-1)[0], 'DOTAShowTextTooltip');
assert.ok(events.at(-1)[2].includes(context.ShowMMR_ProfileTabDateText(
    new Date((todayStart + 120) * 1000))));
assert.ok(events.at(-1)[2].includes('00:02'));
assert.ok(events.at(-1)[2].includes('−40'));
assert.ok(events.at(-1)[2].includes(' MMR'));
tooltipPoint.onmouseout();
assert.equal(events.at(-1)[0], 'DOTAHideTextTooltip');
data.profileRowsByEpoch = {
    [todayStart + 180]: {hero: 'Axe', hero_icon: 'hero:npc_dota_hero_axe', time: '21:15', match_id: '8883733433'},
};
context.SetTab = index => {
    const visibility = [
        [true, true, false, false],
        [false, false, true, false],
        [false, false, false, true],
    ][index];
    if (visibility) Object.values(nativePanels).forEach((panel, i) => { panel.visible = visibility[i]; });
    return index;
};
let nativeVisibilityOverrides = 0;
const selectNative = context.ShowMMR_ProfileTabSelectNative;
context.ShowMMR_ProfileTabSelectNative = (rootPanel, index) => {
    nativeVisibilityOverrides++;
    return selectNative(rootPanel, index);
};
assert.equal(context.ShowMMR_ProfileOpenTab(), true);
assert.equal(profileTabPanel.visible, true, 'MMR tab opens the custom panel');
assert.deepEqual(
    Object.values(nativePanels).map(panel => panel.visible),
    [false, false, false, false],
    'MMR hides every native history/hero/teammate panel to prevent click-through'
);
assert.equal(dotaPlusBanner.visible, false, 'MMR hides the native Dota Plus subscription banner');
const matchButton = root.FindChildTraverse('ShowMMRDayMatch0_0');
assert.equal(matchButton.type, 'Button', 'matched history rows are actionable buttons');
assert.equal(matchButton.hittest, true);
assert.equal(matchButton.hittestchildren, false, 'row children cannot swallow match clicks');
assert.equal(matchButton.style.height, '32px');
assert.equal(matchButton.style.borderBottom, '1px solid #1C242E80');
assert.equal(matchButton.style.overflow, 'clip');
assert.deepEqual(matchButton.children.map(child => child.id), [
    'ShowMMRDayStripe0_0', 'ShowMMRDayColumns0_0', 'ShowMMRDayOpenArrow0_0',
], 'daily rows keep their compact layout plus a hover-only open arrow');
assert.deepEqual(root.FindChildTraverse('ShowMMRDayColumns0_0').children.map(child => child.id), [
    'ShowMMRDayTime0_0', 'ShowMMRDayHeroGroup0_0', 'ShowMMRDayResult0_0',
    'ShowMMRDayChange0_0', 'ShowMMRDayMMR0_0',
]);
assert.deepEqual(root.FindChildTraverse('ShowMMRDayHeroGroup0_0').children.map(child => child.id), [
    'ShowMMRDayHeroIcon0_0', 'ShowMMRDayHero0_0',
]);
assert.equal(root.FindChildTraverse('ShowMMRDayHeroGroup0_0').style.width, '32%');
assert.equal(root.FindChildTraverse('ShowMMRDayResult0_0').style.width, '21%');
assert.equal(root.FindChildTraverse('ShowMMRDayChange0_0').style.width, '18%');
assert.equal(root.FindChildTraverse('ShowMMRDayMMR0_0').style.width, '21%');
const matchArrow = root.FindChildTraverse('ShowMMRDayOpenArrow0_0');
assert.equal(matchArrow.text, '↗');
assert.equal(matchArrow.style.opacity, '0');
assert.equal(matchArrow.style.width, '14px');
assert.equal(matchArrow.hittest, false);
assert.equal(root.FindChildTraverse('ShowMMRDayHeroIcon0_0').attributes.heroname, 'npc_dota_hero_axe');
assert.equal(root.FindChildTraverse('ShowMMRDayHeroIcon0_0').style.width, '24px');
assert.equal(root.FindChildTraverse('ShowMMRDayHeroIcon0_0').style.verticalAlign, 'center');
for (const id of ['ShowMMRDayTime0_0', 'ShowMMRDayHero0_0', 'ShowMMRDayResult0_0',
    'ShowMMRDayChange0_0', 'ShowMMRDayMMR0_0']) {
    assert.equal(root.FindChildTraverse(id).style.height, 'fit-children',
        `${id} keeps its natural line height so vertical-align centers it in the row strip`);
    assert.equal(root.FindChildTraverse(id).style.verticalAlign, 'center');
}
assert.equal(root.FindChildTraverse('ShowMMRDayTime0_0').text, '21:15');
assert.equal(root.FindChildTraverse('ShowMMRDayTime0_0').style.width, '8%');
assert.equal(root.FindChildTraverse('ShowMMRDayTime0_0').style.fontSize, '14px');
assert.equal(root.FindChildTraverse('ShowMMRDayHero0_0').text, 'Axe');
assert.equal(root.FindChildTraverse('ShowMMRDayHero0_0').style.fontSize, '14px');
assert.equal(root.FindChildTraverse('ShowMMRCurrentStreak').text, '2 losses');
assert.equal(root.FindChildTraverse('ShowMMRDayResult0_0').style.width, '21%');
assert.equal(root.FindChildTraverse('ShowMMRDayResult0_0').style.fontSize, '14px');
const dayTitle = root.FindChildTraverse('ShowMMRDayTitle0');
assert.equal(dayTitle.text, `Today, ${context.ShowMMR_ProfileTabDateText(new Date((todayStart + 60) * 1000))} · Matches: 3`);
assert.equal(dayTitle.style.textOverflow, 'shrink');
assert.equal(dayTitle.style.color, '#AEB8C2');
const dayTotal = root.FindChildTraverse('ShowMMRDayTotal0');
assert.equal(dayTotal.text, '−15');
assert.equal(dayTotal.style.color, '#DC483A');
assert.equal(dayTotal.style.fontWeight, 'bold');
assert.deepEqual(root.FindChildTraverse('ShowMMRDayHeader0').children.map(child => child.id), [
    'ShowMMRDayArrow0', 'ShowMMRDayTitle0', 'ShowMMRDayTotal0',
], 'the daily sum immediately follows the date and count');
assert.equal(root.FindChildTraverse('ShowMMRDayCount0'), null);
assert.equal(root.FindChildTraverse('ShowMMRDayMMR0_0').text, '5 990');
assert.equal(root.FindChildTraverse('ShowMMRDayMatch1_0').parent.visible, false,
    'only the newest day is expanded by default');
const dayHeader = root.FindChildTraverse('ShowMMRDayHeader0');
assert.equal(dayHeader.type, 'Button');
assert.equal(dayHeader.style.height, matchButton.style.height,
    'the day header band aligns with the match row height');
assert.equal(root.FindChildTraverse('ShowMMRDayArrow0').style.verticalAlign, 'center');
assert.equal(root.FindChildTraverse('ShowMMRDayArrow0').style.height, 'fit-children');
assert.equal(root.FindChildTraverse('ShowMMRDayTitle0').style.verticalAlign, 'center');
assert.equal(root.FindChildTraverse('ShowMMRDayTitle0').style.height, 'fit-children');
assert.equal(root.FindChildTraverse('ShowMMRDayTotal0').style.verticalAlign, 'center');
assert.equal(root.FindChildTraverse('ShowMMRDayTotal0').style.height, 'fit-children');
dayHeader.onactivate();
assert.equal(root.FindChildTraverse('ShowMMRDayMatches0').visible, false);
assert.equal(root.FindChildTraverse('ShowMMRDayMatches0').style.height, '0px',
    'a collapsed day does not leave a blank block in the scroll list');
assert.equal(typeof dayHeader.onmouseover, 'function');
assert.equal(dayHeader.style.backgroundColor, '#1E252E');
dayHeader.onmouseover();
assert.equal(dayHeader.style.backgroundColor, '#2A333F');
context.ShowMMR_ProfileTabUpdate(data, root);
assert.equal(root.FindChildTraverse('ShowMMRDayMatches0').visible, false,
    'day collapsed state survives rerender');
assert.equal(dotaPlusBanner.visible, false, 'periodic MMR updates keep the banner hidden');
root.FindChildTraverse('ShowMMRDayHeader0').onactivate();
assert.equal(root.FindChildTraverse('ShowMMRDayMatches0').visible, true);
assert.equal(root.FindChildTraverse('ShowMMRDayMatches0').style.height, 'fit-children');
matchButton.onmouseover();
assert.equal(matchButton.style.backgroundColor, '#2E3A48BF');
assert.equal(matchArrow.style.opacity, '1', 'clickable rows reveal the open arrow on hover');
assert.deepEqual(events.at(-1), ['DOTAShowTextTooltip', matchButton, 'Open match']);
matchButton.onmouseout();
assert.equal(matchButton.style.backgroundColor, '#161C24');
assert.equal(matchArrow.style.opacity, '0');
assert.deepEqual(events.at(-1), ['DOTAHideTextTooltip', matchButton]);
const eventsBeforeWrongMatch = events.length;
assert.equal(context.ShowMMR_ProfileOpenMatch(todayStart + 180, '8883733444'), false,
    'a row cannot navigate to a different match ID than its timestamp-matched history record');
assert.equal(events.length, eventsBeforeWrongMatch);
const matchDetail = data.profileRowsByEpoch[todayStart + 180];
delete data.profileRowsByEpoch[todayStart + 180];
matchButton.onactivate();
assert.equal(events.at(-1)[0], 'DOTAShowMatchDetails');
assert.equal(events.at(-1)[1], 8883733433,
    'activating a daily match passes the epoch-joined ID as the event argument');
data.profileRowsByEpoch[todayStart + 180] = matchDetail;
const unclickableMatchRow = root.FindChildTraverse('ShowMMRDayMatch0_1');
assert.equal(unclickableMatchRow.type, 'Panel', 'rows without a match ID are not buttons');
assert.equal(unclickableMatchRow.hittest, true, 'rows without an ID still receive hover feedback');
assert.equal(typeof unclickableMatchRow.onactivate, 'undefined');
assert.equal(typeof unclickableMatchRow.onmouseover, 'function');
const unclickableArrow = root.FindChildTraverse('ShowMMRDayOpenArrow0_1');
assert.equal(unclickableArrow.text, '', 'rows without an ID reserve the arrow slot but show nothing');
const eventsBeforeUnclickableHover = events.length;
unclickableMatchRow.onmouseover();
assert.equal(unclickableMatchRow.style.backgroundColor, '#252D38BF');
assert.equal(unclickableArrow.style.opacity, '0');
assert.equal(events.length, eventsBeforeUnclickableHover, 'rows without an ID do not show an open-match tooltip');
unclickableMatchRow.onmouseout();
assert.equal(unclickableMatchRow.style.backgroundColor, '#131920');
const matchChange = root.FindChildTraverse('ShowMMRDayChange0_0');
assert.equal(matchChange.text, '−10');
assert.equal(matchChange.style.width, '18%');
assert.equal(matchChange.style.textAlign, 'right');
assert.equal(root.FindChildTraverse('ShowMMRDayMMR0_0').text, '5 990');
assert.equal(root.FindChildTraverse('ShowMMRDayMMR0_0').style.paddingRight, '8px');
assert.equal(root.FindChildTraverse('ShowMMRDayDateTime0_0'), null,
    'daily rows omit the date already shown in their day header');
assert.equal(root.FindChildTraverse('ShowMMRDayTotal0').text, '−15');
data.history = {};
data.profileRowsByEpoch = {};
context.ShowMMR_ProfileTabUpdate(data, root);
assert.equal(root.FindChildTraverse('ShowMMRDayMatch0_0'), null, 'no matches replace the day list');
const emptyBox = root.FindChildTraverse('ShowMMREmptyBox');
assert.equal(emptyBox.style.height, '100%');
const emptyHint = root.FindChildTraverse('ShowMMREmptyDays');
assert.equal(emptyHint.text, 'Play a ranked match to see your stats');
assert.equal(emptyHint.style.height, 'fit-children');
assert.equal(emptyHint.style.verticalAlign, 'center');
assert.equal(emptyHint.style.textAlign, 'center');
data.history = {[todayStart + 240]: [5990, 25]};
data.profileRowsByEpoch = {[todayStart + 240]: {outcome: 1}};
context.ShowMMR_ProfileTabUpdate(data, root);
assert.equal(root.FindChildTraverse('ShowMMRBestWins').text, '1',
    'a recorded winning streak remains numeric');
data.history = {[todayStart + 240]: [5990, 0]};
data.profileRowsByEpoch = {};
context.ShowMMR_ProfileTabUpdate(data, root);
assert.equal(root.FindChildTraverse('ShowMMRBestWins').text, 'None',
    'no recorded win streak is shown as a label instead of a misleading zero');
assert.equal(root.FindChildTraverse('ShowMMRGained').text, '0');
assert.equal(root.FindChildTraverse('ShowMMRGained').style.color, '#D7DCE1',
    'a zero gain is shown neutrally without a plus sign');
assert.equal(root.FindChildTraverse('ShowMMRGained').style.textShadow,
    '0px 0px 0.2px 0.5 #D7DCE1', 'card values use a subtle synthetic weight increase');
assert.equal(root.FindChildTraverse('ShowMMRLost').text, '0');
assert.equal(root.FindChildTraverse('ShowMMRLost').style.color, '#D7DCE1');
assert.equal(context.SetTab(1), 1);
assert.equal(nativeVisibilityOverrides, 1, 'MMR exit reapplies the selected native panel');
assert.equal(profileTabPanel.visible, false, 'native tab selection closes the custom panel');
assert.equal(dotaPlusBanner.visible, true, 'selecting a native tab restores the Dota Plus banner');
assert.deepEqual(
    Object.values(nativePanels).map(panel => panel.visible),
    [false, false, true, false],
    'the Heroes tab shows only Valve hero statistics, not match history'
);
assert.equal(data.ProfileMMRTabOpen, false, 'selecting a native tab clears the active MMR state');
assert.equal(context.ShowMMR_ProfileTabUpdate(data, root), false,
    'the periodic profile scanner must not reopen MMR over a selected native tab');
assert.equal(profileTabPanel.visible, false);
assert.equal(dotaPlusBanner.visible, true, 'periodic updates leave the restored banner visible');
assert.deepEqual(
    Object.values(nativePanels).map(panel => panel.visible),
    [false, false, true, false],
    'periodic MMR updates leave native panel visibility unchanged after closing'
);
assert.equal(context.SetTab(0), 0);
assert.deepEqual(Object.values(nativePanels).map(panel => panel.visible), [true, true, false, false],
    'the Match History tab shows its native content');
assert.equal(nativeVisibilityOverrides, 2, 'native content is reapplied on every tab selection');
assert.equal(context.SetTab(1), 1);
assert.deepEqual(Object.values(nativePanels).map(panel => panel.visible), [false, false, true, false],
    'switching from Match History to Heroes restores Valve hero statistics');
assert.equal(nativeVisibilityOverrides, 3);
assert.equal(context.SetTab(2), 2);
assert.deepEqual(Object.values(nativePanels).map(panel => panel.visible), [false, false, false, true],
    'the Allies tab shows only Valve teammate statistics');
assert.equal(nativeVisibilityOverrides, 4);
// Leaving the profile through the Dota logo keeps the MMR tab selected; returning
// re-applies its overlay even if the native page refreshes match history underneath.
assert.equal(context.ShowMMR_ProfileOpenTab(), true);
assert.equal(dotaPlusBanner.visible, false, 'reopening MMR hides the banner again');
root.FindChildrenWithClassTraverse = () => [];
context.ShowMMR_ProfileScannerRunning = true;
root.visible = false;
context.ShowMMR_ProfileScanRows();
assert.equal(data.ProfileMMRTabOpen, true, 'hiding the profile keeps the MMR tab state');
assert.equal(profileTabPanel.visible, true, 'the hidden MMR tab is not torn down while away');
root.visible = true;
nativePanels.RecentGames.visible = true;
nativePanels.RecentGamesOptionsContainer.visible = true;
context.ShowMMR_ProfileScanRows();
assert.equal(profileTabPanel.visible, true, 'returning to the profile reopens the MMR tab');
assert.equal(dotaPlusBanner.visible, false, 'the banner stays hidden while the MMR tab is selected');
assert.deepEqual(Object.values(nativePanels).map(panel => panel.visible), [false, false, false, false],
    'native history refreshed on return is hidden again behind MMR');
context.ShowMMR_ProfileScannerRunning = false;
let loadMoreCalls = 0;
context.DOTAStatsEnsureRecentGamesLoaded = () => { loadMoreCalls++; };
delete data.profileRowsByEpoch[todayStart + 180];
assert.equal(context.ShowMMR_ProfileOpenMatch(todayStart + 180), true,
    'the lookup helper can still request older native rows when invoked directly');
assert.equal(loadMoreCalls, 1);
assert.equal(data.ProfileMatchPending.epoch, todayStart + 180);
assert.equal(context.ShowMMR_ProfileTabResolvePendingMatch(data, {
    [todayStart + 180]: {match_id: '8883733433'},
}, 25), true);
assert.equal(events.at(-1)[0], 'DOTAShowMatchDetails');
assert.equal(events.at(-1)[1], 8883733433,
    'pending match passes its ID as the event argument');
profileTabPanel.visible = true;
local = false;
context.ShowMMR_ProfileScannerRunning = true;
context.ShowMMR_ProfileScanRows();
context.ShowMMR_ProfileScannerRunning = false;
assert.equal(profileTabPanel.visible, false, 'switching to another profile hides local MMR data');
assert.equal(dotaPlusBanner.visible, true, 'switching to another profile restores the Dota Plus banner');
local = true;
haveDotaPlus = true;
dotaPlusBanner.visible = false;
assert.equal(context.ShowMMR_ProfileOpenTab(), true);
assert.equal(context.SetTab(0), 0);
assert.equal(dotaPlusBanner.visible, false, 'a Dota Plus profile keeps its natively collapsed banner');
haveDotaPlus = false;
dotaPlusBanner.visible = true;
profileTabPanel = null;
playClasses.clear();
assert.equal(context.ShowMMR_IsIdle(), false, 'unresolved labels cannot establish idle');
$.Localize = text => text === '#dota_play' || text === '{s:play_button_label}' ? 'Jouer a Dota' : originalLocalize(text);
assert.equal(context.ShowMMR_IsIdle(), true, 'closed play panel uses the localized native idle label');
for (const active of ['CanReconnect', 'CanDisconnect', 'CanAbandonGame', 'CanSafeLeaveGame', 'Connecting', 'InReadyUp', 'ReturningToQueue', 'FindMsgInFlight', 'LobbyVisible']) {
    playClasses.add(active);
    assert.equal(context.ShowMMR_IsIdle(), false, active + ' must override a stale idle label');
    playClasses.delete(active);
}
$.Localize = originalLocalize;
playClasses.add('PlayButtonStartsSearching');
snapshot(1, {' 1783404000': {'1': 6000, '2': 25}}, '789',
    {phase: 1, mmr: 6000, at: 1783405000, previous: 1783404000, match_id: '0', started: 0, reason: 0});
data.Candidate = {signature: 'before Lua reload', since: 1783405001};
snapshot(1, {' 1783406000': {'1': 6025, '2': 25}}, '789',
    {phase: 3, mmr: 6025, at: 1783407000, previous: 1783406000, match_id: '0', started: 0, reason: 1});
assert.equal(data.history[1783406000]?.[0], 6025, 'reused Lua revision must not hide a changed snapshot');
assert.equal(data.history[1783404000], undefined);
assert.equal(data.pending.phase, 3);
assert.equal(data.Candidate, null, 'new pending evidence must restart the observation window');
const sameCandidate = data.Candidate = {signature: 'stable snapshot'};
const overlayEvents = events.length;
context.ShowMMR_AccountUpdated();
assert.equal(data.Candidate, sameCandidate, 'identical complete snapshots preserve stability');
assert.equal(events.length, overlayEvents, 'identical snapshots do not rebuild overlays');
const currentPage = tables.page1;
delete tables.page1;
context.ShowMMR_AccountUpdated();
assert.equal(data.historyReady, false, 'cached revision cannot conceal a missing page');
assert.equal(data.Candidate, null);
tables.page1 = currentPage;
context.ShowMMR_AccountUpdated();
assert.equal(data.historyReady, true, 'same complete snapshot can recover after a missing page');
const currentHeader = tables.state;
delete tables.state;
context.ShowMMR_AccountUpdated();
assert.equal(data.historyReady, false, 'missing header invalidates old readiness');
tables.state = currentHeader;
context.ShowMMR_AccountUpdated();
assert.equal(data.historyReady, true);
snapshot(1, {});
assert.equal(data.historyReady, true, 'empty storage must be ready before seeding');
snapshot(2, {' 1783404000': {'1': 6000, '2': 25}});
snapshot(3, {' 1783404000': {'1': 6000, '2': 25}, ' 1783405000': {'1': 6025, '2': 25}});
context.ShowMMR_AccountUpdated();
assert.equal(data.history[1783405000][1], 25, 'account refresh must retain new saves');
tables.state = {...tables.state, revision: 4};
context.ShowMMR_LoadHistory(data);
assert.equal(data.historyReady, false, 'partial snapshots cannot be used to capture');
assert.equal(data.history[1783405000][1], 25);
snapshot(4, {}, '456');
assert.equal(Object.keys(data.history).length, 0, 'account switch must not merge histories');

const row = {isRanked: true, epoch: 1783406000, finished: true, outcome: 1};
context.ShowMMR_ProfileAttachNewest(data, row, root, 1783405000);
assert.equal(sent.length, 0, 'wait for stable rows/MMR');
now += 4000;
context.ShowMMR_ProfileAttachNewest(data, row, root, 1783405000);
assert.equal(sent.length, 1);
assert.equal(sent[0].user, '456');
assert.equal(names[0], 'ShowMMR_Baseline');
assert.equal(sent[0].previous, row.epoch);
assert.equal(sent[0].idle, 1);
assert.equal(sent[0].calibrated, 1);
assert.equal(sent[0].time, undefined, 'seed pending baseline, not a fictitious historical result');
assert.equal('change' in sent[0], false, 'Lua computes delta');
snapshot(5, {}, '456', {phase: 1, mmr: 6025, previous: row.epoch, at: 1783409004, match_id: '0', started: 0, reason: 0});
row.epoch = 1783410000;
now += 20000;
context.ShowMMR_ProfileAttachNewest(data, row, root, 1783406000);
now += 4000;
context.ShowMMR_ProfileAttachNewest(data, row, root, 1783406000);
assert.equal(sent.length, 1, 'unchanged MMR must not be written');
mmr = '6,050';
now = 1783415000000;
playClasses.add('CanReconnect');
context.ShowMMR_ProfileAttachNewest(data, row, root, 1783406000);
assert.equal(sent.length, 1, 'disconnected with reconnect available is not idle');
playClasses.delete('CanReconnect');
context.ShowMMR_ProfileAttachNewest(data, row, root, 1783406000);
now += 4000;
context.ShowMMR_ProfileAttachNewest(data, row, root, 1783406000);
assert.equal(sent.length, 2);
assert.equal(names[1], 'ShowMMR_Refresh');
assert.equal(sent[1].finished, 1);
assert.equal(sent[1].outcome, 1);
assert.equal(sent[1].previous, 1783406000);
assert.equal('change' in sent[1], false);
// A second, cached profile keeps scanning while hidden. It must not reset the
// visible local profile's shared stability timer or suppress its next save.
data.Candidate = null;
data.LastSubmission = null;
const activeContext = $.GetContextPanel;
const hiddenProfile = {...root, visible: false};
context.ShowMMR_ProfileScannerRunning = true;
const writesBeforeHiddenProfile = sent.length;
for (let tick = 0; tick < 5; tick++) {
    now += 1000;
    $.GetContextPanel = activeContext;
    context.ShowMMR_ProfileAttachNewest(data, row, root, 1783406000);
    $.GetContextPanel = () => hiddenProfile;
    context.ShowMMR_ProfileScanRows();
}
$.GetContextPanel = activeContext;
assert.equal(sent.length, writesBeforeHiddenProfile + 1, 'hidden profile must not starve active capture');
const activeCandidate = data.Candidate;
assert.equal(activeCandidate.root, root);
context.ShowMMR_ProfileResetCandidate(data, hiddenProfile, 'foreign scanner failed');
assert.equal(data.Candidate, activeCandidate, 'another profile exception cannot invalidate this capture');
root.visible = false;
context.ShowMMR_ProfileScanRows();
assert.equal(data.Candidate, null, 'hiding the owning profile must invalidate its capture');
root.visible = true;
const replacementProfile = {...root};
data.Candidate = {...activeCandidate, since: Math.floor(now / 1000) - 10};
context.ShowMMR_ProfileAttachNewest(data, row, replacementProfile, 1783406000);
assert.equal(data.Candidate.root, replacementProfile);
assert.equal(data.Candidate.since, Math.floor(now / 1000), 'replacement profile needs a fresh stability window');
data.Candidate = null;
// Keep the existing assertion counts below independent of this extra save.
sent.splice(writesBeforeHiddenProfile);
names.splice(writesBeforeHiddenProfile);
local = false;
assert.equal(context.ShowMMR_ProfileReadMMR(root), -1);
context.ShowMMR_ProfileAttachNewest(data, row, root, 1783406000);
assert.equal(sent.length, 2, 'other profiles cannot capture');
local = true;
mmr = '#ranked_mmr_value';
assert.equal(context.ShowMMR_ProfileReadMMR(root), -1);
mmr = '6000 (+25)';
assert.equal(context.ShowMMR_ProfileReadMMR(root), -1);
mmr = '6,050'; context.ShowMMR_GameUIStateChanged(3, 2);
context.ShowMMR_ProfileAttachNewest(data, row, root, 1783406000);
assert.equal(sent.length, 2, 'outside-dashboard capture must not send');
context.ShowMMR_GameUIStateChanged(1, 3);
calibration = 'MMRCalibrating';
assert.equal(context.ShowMMR_ProfileReadMMR(root), -1, 'hidden stale numeric MMR is not calibrated');
calibration = 'MMRCalibrated';
const won = {BHasClass: name => name === 'Won'};
assert.equal(context.ShowMMR_ProfileOutcome(won), 1);
assert.equal(context.ShowMMR_ProfileOutcome({BHasClass: name => name === 'Lost'}), -1);
assert.equal(context.ShowMMR_ProfileOutcome({BHasClass: () => true}), 0);
assert.equal(context.ShowMMR_ProfileFinished(won, '30:00', 1783410000), true);
assert.equal(context.ShowMMR_ProfileFinished(won, '30:99', 1783410000), false);
assert.equal(context.ShowMMR_ProfileFinished(won, '30:00', Math.floor(now / 1000)), false);
assert.equal(context.ShowMMR_ProfileFinished({BHasClass: name => name === 'Won' || name === 'Abandoned'}, '30:00', 1783410000), false);

// Failed epoch parsing must retry and update the cache once dialog variables load.
const epochPanel = {SetDialogVariableTime() {}};
const localize = $.Localize;
$.Localize = text => text === '{T:d:timestamp}' ? '12:00:00' :
    text === '{T:timestamp}' ? 'resolved' : text.includes('|') ? 'resolved|x|x|x|x|x' : text;
const epoch = context.ShowMMR_ProfileEpoch(epochPanel, '07/07/2026', '', '', {epoch: 0});
assert.equal(epoch, Date.UTC(2026, 6, 7, 12) / 1000);
assert.equal(context.ShowMMR_LastEpoch(epochPanel, '07/07/2026', {epoch: 0}), epoch);
$.Localize = localize;
const label = {text: 'Win'};
const entry = {BHasClass: () => false, SetDialogVariableInt: (_, value) => { entry.mmr = value; }};
context.ShowMMR_ProfileApplyLabel(entry, label, data, {mmr: 6025, shift: 0});
assert.equal(label.text, '6025', 'baseline has no invented zero delta');
context.ShowMMR_ProfileApplyLabel(entry, label, data, {mmr: -1, shift: -1});
assert.equal(label.text, 'Win', 'reused unknown rows regain original labels');
context.ShowMMR_Refresh(true);
assert.equal(data.Refreshing, true);
now += 27000;
scheduled.splice(0).forEach(callback => callback());
assert.equal(data.Refreshing, false, 'missing layout cannot permanently lock refresh');
data.Candidate = {root, signature: 'stale'};
root.FindChildrenWithClassTraverse = () => { throw new Error('row replaced'); };
context.ShowMMR_ProfileScannerRunning = true;
const callbacksBefore = scheduled.length;
assert.doesNotThrow(() => context.ShowMMR_ProfileScanRows());
assert.equal(scheduled.length, callbacksBefore + 1, 'transient panel exception must not kill scanner');
assert.equal(data.Candidate, null, 'failed scan breaks the stability window');
root.FindChildrenWithClassTraverse = () => [];
assert.doesNotThrow(() => context.ShowMMR_ProfileScanRows());
assert.equal(context.ShowMMR_ProfileLastScanError, '');
const hasClass = play.BHasClass;
play.BHasClass = () => { throw new Error('play panel replaced'); };
data.Candidate = {signature: 'stale'};
const watchCallbacksBefore = scheduled.length;
assert.doesNotThrow(() => context.ShowMMR_WatchDashboard());
assert.equal(scheduled.length, watchCallbacksBefore + 1, 'watcher must retry native panel failures');
assert.equal(data.Candidate, null);
assert.equal(data.CaptureRequested, true, 'failed transition capture must retry');
play.BHasClass = hasClass;
assert.doesNotThrow(() => context.ShowMMR_WatchDashboard());
assert.equal(context.ShowMMR_WatchError, '');
data.options = {auto: false, show: false};
data.Refreshing = false;
data.LastRefreshAt = 0;
assert.equal(context.ShowMMR_Refresh(true), undefined, 'automatic capture toggle applies to forced scheduled refreshes');
assert.equal(context.ShowMMR_Refresh(true, true), true, 'manual refresh remains available');
label.text = '6025';
entry._showMMRResult = '6025';
entry._showMMROriginalResult = 'Win';
context.ShowMMR_ProfileApplyLabel(entry, label, data, {mmr: 6025, shift: 25});
assert.equal(label.text, 'Win', 'hidden overlay restores native result without deleting history');
vm.runInContext(fs.readFileSync(path.join(scripts, 'show_mmr_settings.js'), 'utf8'), context);
const controls = Object.fromEntries(['ShowMMRAccount', 'ShowMMRStatus', 'ShowMMRBaseline', 'ShowMMRPending', 'ShowMMRHistory', 'ShowMMRRefresh', 'ShowMMRShow', 'ShowMMRAuto',
    'ShowMMRCapture', 'ShowMMRLast', 'ShowMMRToday', 'ShowMMRReset', 'ShowMMRResetStats', 'ShowMMRResetStatsLabel'].map(id => [id, {}]));
const settingsRoot = {id: 'ShowMMRSettingsSection', IsValid: () => true, FindChildTraverse: id => controls[id]};
const getContext = $.GetContextPanel;
$.GetContextPanel = () => settingsRoot;
context.ShowMMR_SettingsStart();
assert.equal(controls.ShowMMRShow.checked, false);
assert.equal(controls.ShowMMRAccount.text, 'Account: 456');
controls.ShowMMRShow.checked = true;
context.ShowMMR_SettingsChange('show', 'ShowMMRShow');
assert.equal(data.options.show, true);
assert.equal(controls.ShowMMRReset.enabled, false, 'healthy or missing baseline cannot be reset');
const nowSeconds = Math.floor(now / 1000);
context.ShowMMR_SettingsResults(settingsRoot, {[nowSeconds - 90000]: [7000, 30],
    [nowSeconds - 7200]: [7025, 25], [nowSeconds - 600]: [7005, -20]});
assert.equal(controls.ShowMMRLast.text, 'Last result: -20 -> 7005 (10 min ago)');
assert.equal(controls.ShowMMRToday.text, 'Last 24 hours: +5 (1W 1L)', 'older results stay out of the window');
context.ShowMMR_SettingsResults(settingsRoot, {});
assert.equal(controls.ShowMMRToday.text, 'Last 24 hours: no recorded ranked results');
assert.equal(context.ShowMMR_SettingsCapture({CaptureRequested: true, CaptureStatus: 'waiting for match history after game; newest row=1'}),
    'waiting for Dota to publish the last match');
assert.equal(context.ShowMMR_SettingsCapture({CaptureRequested: false, CaptureStatus: 'awaiting save acknowledgement'}), 'idle');
const locked = {historyReady: true, user: '456', pending: {phase: 3, reason: 2}};
const resetStart = sent.length;
assert.equal(context.ShowMMR_ResetBaseline({...locked, pending: {phase: 3, reason: 1}}), false, 'gap locks recover by themselves');
assert.equal(context.ShowMMR_ResetBaseline({...locked, storageBlocked: true}), false);
assert.equal(context.ShowMMR_ResetBaseline(locked), true);
assert.deepEqual([names.at(-1), sent.length - resetStart, locked.CaptureRequested], ['ShowMMR_ResetBaseline', 1, true]);
// Settings "Reset statistics" is armed by the first click and clears only on the second.
data.history = {[nowSeconds - 3600]: [6000, 25], [nowSeconds - 60]: [6025, 25]};
const refreshingBeforeQueue = data.Refreshing;
data.Refreshing = false;
playClasses.add('FindingMatch');
context.ShowMMR_SettingsUpdate(settingsRoot);
assert.equal(controls.ShowMMRRefresh.enabled, false, 'matchmaking disables manual refresh');
playClasses.delete('FindingMatch');
context.ShowMMR_SettingsUpdate(settingsRoot);
assert.equal(controls.ShowMMRRefresh.enabled, true, 'refresh is available again after matchmaking');
data.Refreshing = refreshingBeforeQueue;
context.ShowMMR_SettingsUpdate(settingsRoot);
assert.equal(controls.ShowMMRResetStats.enabled, true);
assert.equal(controls.ShowMMRResetStatsLabel.text, 'Reset statistics');
const resetStatsStart = sent.length;
context.ShowMMR_SettingsResetStats();
assert.equal(sent.length, resetStatsStart, 'first click only arms reset');
assert.equal(controls.ShowMMRResetStatsLabel.text, 'Confirm reset');
assert.equal(controls.ShowMMRResetStats.enabled, true);
const disarmReset = scheduled.at(-1);
disarmReset();
assert.equal(controls.ShowMMRResetStatsLabel.text, 'Reset statistics', 'arming expires after five seconds');
context.ShowMMR_SettingsResetStats();
context.ShowMMR_SettingsResetStats();
assert.equal(names.at(-1), 'ShowMMR_ResetStats');
assert.equal(sent.at(-1).user, '456');
assert.equal(sent.length, resetStatsStart + 1, 'second click sends one reset request');
assert.equal(controls.ShowMMRResetStatsLabel.text, 'Reset statistics');
data.history = {};
context.ShowMMR_SettingsUpdate(settingsRoot);
assert.equal(controls.ShowMMRResetStats.enabled, false, 'empty history cannot be reset');
assert.equal(context.ShowMMR_ResetStats({historyReady: true, user: '456', history: {}, storageBlocked: false}), false);
assert.equal(context.ShowMMR_ResetStats({historyReady: true, user: '456', history: {1: [6000, 25]}, storageBlocked: true}), false);
assert.equal(context.ShowMMR_T('day_value', '+5', 1, 1), '+5 (1W 1L)');
context.ShowMMR_SettingsLoadStrings({GetAttributeString: () => '{"idle":"простой","day_value":"{0} ({1}/{2})"}'});
assert.equal(context.ShowMMR_T('idle') + context.ShowMMR_T('day_value', '+5', 1, 1), 'простой+5 (1/1)', 'patch-time translations apply');
context.ShowMMR_SettingsLoadStrings({GetAttributeString: () => '{"idle":"idle","day_value":"{0} ({1}W {2}L)"}'});
context.ShowMMR_SettingsLoadStrings({GetAttributeString: () => 'not json'});
assert.equal(context.ShowMMR_T('idle'), 'idle', 'bad strings keep the defaults');
const savedOptions = data.options;
tables.state = {...tables.state, options: {show: 0, auto: 1, summary: 0}};
context.ShowMMR_LoadHistory(data);
assert.deepEqual(JSON.parse(JSON.stringify(data.options)), {show: false, auto: true},
    'legacy summary preference is ignored when saved settings load');
const settingsStart = sent.length;
assert.equal(context.ShowMMR_SaveSettings({historyReady: true, user: '456', options: {show: false}}), true);
assert.equal(names.at(-1) + JSON.stringify(sent.at(-1)),
    'ShowMMR_Settings{"user":"456","show":0,"auto":1}');
assert.equal(context.ShowMMR_SaveSettings({historyReady: true, storageBlocked: true}), false);
assert.equal(sent.length, settingsStart + 1);
delete tables.state.options;
context.ShowMMR_LoadHistory(data);
data.options = savedOptions;
const settingsCallbacks = scheduled.length;
settingsRoot.IsValid = () => false;
context.ShowMMR_SettingsUpdate(settingsRoot);
assert.equal(scheduled.length, settingsCallbacks, 'closed settings stop polling');
$.GetContextPanel = getContext;
vm.runInContext(fs.readFileSync(path.join(scripts, 'show_mmr_battle_stats.js'), 'utf8'), context);
const children = values => ({GetChildCount: () => values.length, GetChild: i => values[i]});
const battleHeader = children([{title: 'Date / Time'}, {title: 'Rank Change'}]);
const battleRow = children(['4/9/2026 23:32', '21'].map(text => ({FindChildTraverse: () => ({text})})));
const battleRoot = {IsValid: () => true, BHasClass: () => true, FindAncestor: () => core,
    FindChildTraverse: id => id === 'MatchesColumnsHeader' ? battleHeader : {FindChildrenWithClassTraverse: () => [battleRow]}};
$.Localize = (text, panel) => text === '{s:column_name}' ? panel.title : originalLocalize(text, panel);
const submissionsBeforeRead = sent.length;
context.ShowMMR_BattleRead(battleRoot);
assert.deepEqual(JSON.parse(battleRoot._showMMRBattleSample).rows[0], ['4/9/2026 23:32', '21']);
assert.equal(data.BattleStatsSample, undefined, 'unverified discovery must not attach data to the account');
battleRoot.paneltype = 'DOTAProfileBattleStatsPage';
$.GetContextPanel = () => ({paneltype: 'Panel', GetParent: () => battleRoot});
context.ShowMMR_BattleStart();
assert.equal(battleRoot._showMMRBattleStarted, true, 'native page has a type but no matching ID');
$.GetContextPanel = getContext;
assert.equal(sent.length, submissionsBeforeRead, 'Dota+ discovery must never submit a storage event');
$.Localize = originalLocalize;
// Native loading/pregame discovery has no storage event and stops after a short sample.
vm.runInContext(fs.readFileSync(path.join(scripts, 'show_mmr_match_probe.js'), 'utf8'), context);
$.GetContextPanel = () => ({id: 'PreGame', IsValid: () => true, FindChildTraverse: () => null});
const probeEventsBefore = names.length;
for (let i = 0; i < 35; i++) context.ShowMMR_MatchProbe();
assert.deepEqual(names.slice(probeEventsBefore), ['ShowMMR_Probe']);
const probeCallbacks = scheduled.length;
context.ShowMMR_MatchProbe();
assert.equal(scheduled.length, probeCallbacks, 'diagnostic probe is bounded');
context.ShowMMR_MatchProbeStart();
assert.equal(names.length, probeEventsBefore + 2, 'preloaded pregame probe wakes on a later game transition');
const restartedCallbacks = scheduled.length;
context.ShowMMR_MatchProbeStart();
assert.equal(scheduled.length, restartedCallbacks, 'repeated transitions must not create parallel polling loops');
$.GetContextPanel = getContext;
// Sept 12: the owned history page disappears two seconds into stabilization.
// Retry before ready-up, but never consider an event submission a completed save.
data.options = {};
data.Refreshing = false;
data.LastRefreshAt = 0;
data.CaptureAttempts = 0;
data.UIState = 3;
data.WasIdle = false;
now = 1798250253000;
mmr = '5321';
snapshot(20, {}, '123456789', {phase: 1, mmr: 5281, previous: 1798241774,
    at: 1798246883, match_id: '0', started: 0, reason: 0});
data.ExpectResultAfter = Math.floor(now / 1000) - 120;
const retryRow = {isRanked: true, epoch: 1798246981, finished: true, outcome: 1};
context.ShowMMR_WatchDashboard();
assert.equal(data.CaptureRequested, true, 'opening history is not a save acknowledgement');
assert.equal(data.CaptureAttempts, 1);
const oldTimeout = scheduled[scheduled.length - 2];
context.ShowMMR_ProfileAttachNewest(data, retryRow, root, 1798241774);
now += 2000;
root.visible = false;
context.ShowMMR_ProfileScanRows();
assert.equal(data.Refreshing, false, 'owned page interruption releases the active attempt');
assert.equal(data.CaptureRequested, true);
root.visible = true;
context.ShowMMR_WatchDashboard();
assert.equal(data.Refreshing, false, 'retry must be throttled');
now += 3000;
context.ShowMMR_WatchDashboard();
assert.equal(data.Refreshing, true, 'retry after five seconds, not the old 30-second cooldown');
assert.equal(data.CaptureAttempts, 2);
const retryWrites = sent.length;
context.ShowMMR_ProfileAttachNewest(data, retryRow, root, 1798241774);
now += 3000;
context.ShowMMR_ProfileAttachNewest(data, retryRow, root, 1798241774);
assert.equal(sent.length, retryWrites + 1);
assert.equal(data.CaptureRequested, true, 'submission is not acknowledgement');
now += 18000;
oldTimeout();
assert.equal(data.Refreshing, true, 'old timeout must not end a newer attempt');
snapshot(21, {' 1798246981': {'1': 5321, '2': 40}}, '123456789',
    {phase: 1, mmr: 5321, previous: 1798246981, at: 1798250261, match_id: '0', started: 0, reason: 0});
assert.equal(data.Refreshing, false, 'matching snapshot immediately completes the save');
assert.equal(data.AwaitingCapture, null);
assert.equal(context.ShowMMR_ProfileAttachNewest(data, retryRow, root, 1798241774), true);
assert.equal(data.CaptureRequested, false, 'only confirmed baseline ends pending capture');
assert.equal(data.CaptureAttempts, 0);
data.Refreshing = false;
// Bounded retries retain the request without endlessly navigating; manual refresh resets the budget.
for (let attempt = 0; attempt < 3; attempt++) {
    now += 30000;
    assert.equal(context.ShowMMR_Refresh(true), true);
    data.FinishCapture(false);
}
now += 30000;
assert.equal(context.ShowMMR_Refresh(true), undefined);
assert.equal(data.CaptureRequested, true);
playClasses.add('InReadyUp');
assert.equal(context.ShowMMR_Refresh(true, true), undefined, 'never retry through ready-up');
playClasses.delete('InReadyUp');
assert.equal(context.ShowMMR_Refresh(true, true), true);
assert.equal(data.CaptureAttempts, 1);
// Empty views retry early; active stabilization and in-flight saves keep their full window.
data.FinishCapture(true);
now += 30000;
context.ShowMMR_Refresh(true);
const emptyTimeout = scheduled[scheduled.length - 2];
now += 8000;
emptyTimeout();
assert.equal(data.Refreshing, false, 'empty view need not wait 26 seconds');
assert.equal(data.CaptureRequested, true);
context.ShowMMR_Refresh(true);
const activeTimeout = scheduled[scheduled.length - 2];
data.Candidate = {root, since: Math.floor(now / 1000)};
now += 8000;
activeTimeout();
assert.equal(data.Refreshing, true, 'early timeout must not reset a stabilizing row');
data.Candidate = null;
data.AwaitingCapture = {user: data.user, epoch: 1798256000, mmr: 5352, at: Math.floor(now / 1000), change: 31, root};
activeTimeout();
assert.equal(data.Refreshing, true, 'early timeout must not interrupt an in-flight save');
const expected = {...data.AwaitingCapture};
snapshot(22, {}, data.user, {phase: 1, mmr: expected.mmr, at: expected.at,
    previous: expected.epoch, match_id: '0', started: 0, reason: 0});
assert.equal(data.Refreshing, true, 'normal result acknowledgement also requires its history record');
snapshot(23, {' 1798256000': {'1': 5352, '2': 31}}, data.user,
    {phase: 1, mmr: expected.mmr, at: expected.at - 1, previous: expected.epoch, match_id: '0', started: 0, reason: 0});
assert.equal(data.Refreshing, true, 'an older observation is not this submission acknowledgement');
root.visible = false;
tables.state = {user: data.user, revision: 24, pages: 1, count: 1, blocked: 0,
    pending: {phase: 1, mmr: expected.mmr, at: expected.at, previous: expected.epoch, match_id: '0', started: 0, reason: 0}};
delete tables.page1;
context.ShowMMR_AccountUpdated();
assert.equal(data.Refreshing, true, 'partial snapshots must not acknowledge a save');
const navigationBeforeAck = events.length;
snapshot(24, {' 1798256000': {'1': 5352, '2': 31}}, data.user,
    {phase: 1, mmr: expected.mmr, at: expected.at, previous: expected.epoch, match_id: '0', started: 0, reason: 0});
assert.equal(data.Refreshing, false, 'saved snapshot acknowledges even when the profile has disappeared');
assert.equal(events.slice(navigationBeforeAck).includes('DOTANavigateBack'), false);
assert.equal(data.CaptureRequested, false);
root.visible = true;
// Sept 26: returning from a game before GC publishes it must not end capture as
// "baseline acknowledged"; that left the match unrecorded until the next queue.
data.options = {};
data.Refreshing = false;
data.AwaitingCapture = null;
data.CaptureRequested = false;
data.CaptureAttempts = 0;
data.ExpectResultAfter = 0;
now = 1798300000000;
mmr = '5400';
const anchorEpoch = 1798290000;
snapshot(30, {}, data.user, {phase: 1, mmr: 5400, previous: anchorEpoch, at: 1798295000, match_id: '0', started: 0, reason: 0});
const enteredGame = Math.floor(now / 1000);
context.ShowMMR_GameUIStateChanged(3, 2);
assert.equal(data.ExpectResultAfter, enteredGame - 120, 'leaving the dashboard expects a new result');
now += 2400000;
context.ShowMMR_GameUIStateChanged(2, 3);
const anchorRow = {isRanked: true, epoch: anchorEpoch, finished: true, outcome: 1};
assert.equal(context.ShowMMR_ProfileAttachNewest(data, anchorRow, root, 0, anchorEpoch), false,
    'unpublished post-game history is not a baseline acknowledgement');
assert.match(data.CaptureStatus, /waiting for match history after game/);
data.CaptureRequested = true;
const retryGaps = [];
let lastAttempt = now;
for (let attempt = 0; attempt < 6; attempt++) {
    let waited = 0;
    while (context.ShowMMR_Refresh(true) !== true) {
        now += 1000;
        assert.ok(++waited < 120, 'post-game retry must eventually run');
    }
    retryGaps.push((now - lastAttempt) / 1000);
    lastAttempt = now;
    data.FinishCapture(false);
}
assert.deepEqual(retryGaps.slice(1), [5, 5, 15, 30, 60], 'post-game retries back off instead of stopping at three');
assert.equal(data.ExpectResultAfter, 0, 'exhausted post-game budget stops treating the anchor as stale');
now += 120000;
assert.equal(context.ShowMMR_Refresh(true), undefined);
assert.equal(data.CaptureRequested, true, 'request is retained for later re-arms');
// A newer unranked row proves history caught up; the anchor is acknowledged.
context.ShowMMR_GameUIStateChanged(3, 2);
const turboStart = Math.floor(now / 1000);
now += 1800000;
context.ShowMMR_GameUIStateChanged(2, 3);
const cells = text => [{text}];
const historyRow = (type, date, epoch) => {
    data.show['E' + (date + '12:00' + '30:00').replace(/\D/g, '')] = {label: '', epoch, mmr: -1, shift: -1};
    return {FindAncestor: () => null, BHasClass: name => name === 'Won',
        SetDialogVariableInt() {}, FindChildrenWithClassTraverse: name => ({GameTypeColumn: cells(type),
            ResultColumn: [{text: 'Win'}], TimestampDate: cells(date), TimestampTime: cells('12:00'),
            DurationColumn: cells('30:00')})[name]};
};
let historyRows = [historyRow('Рейтинговая', '2', anchorEpoch)];
root.FindChildrenWithClassTraverse = () => historyRows;
context.ShowMMR_ProfileScannerRunning = true;
data.CaptureRequested = true;
context.ShowMMR_ProfileScanRows();
assert.equal(data.CaptureRequested, true, 'scanner keeps waiting while only the anchor is listed');
historyRows = [historyRow('Turbo', '1', turboStart + 30), historyRows[0]];
context.ShowMMR_ProfileScanRows();
assert.equal(data.CaptureRequested, false, 'newer unranked row acknowledges the unchanged anchor');
assert.equal(data.ExpectResultAfter, 0);
assert.equal(data.LatestRowEpoch, turboStart + 30);
root.FindChildrenWithClassTraverse = () => [];
context.ShowMMR_ProfileScannerRunning = false;
// Dota's last-match panel updating with an unrecorded, newer match re-arms capture once.
data.CaptureAttempts = 3;
const published = Math.floor(now / 1000) - 600;
data.SignalLastMatch = epoch => context.ShowMMR_LastMatchSignal(data, epoch);
context.ShowMMR_LastMatchPanel = {IsValid: () => true, FindAncestor: () => core, FindChildTraverse: () => null};
data.show.E = {label: '', epoch: published, mmr: -1, shift: -1};
context.ShowMMR_LastMatchUpdated();
assert.equal(data.CaptureRequested, true, 'last-match update requests capture');
assert.equal(data.CaptureAttempts, 0, 'last-match update resets the retry budget');
assert.equal(data.ExpectResultAfter, published, 'profile must show the signalled match before acknowledging');
assert.equal(context.ShowMMR_ProfileAttachNewest(data, anchorRow, root, 0, turboStart + 30), false);
data.CaptureAttempts = 2;
context.ShowMMR_LastMatchUpdated();
assert.equal(data.CaptureAttempts, 2, 'the same last match signals only once');
data.ExpectResultAfter = 0;
context.ShowMMR_LastMatchSignal(data, anchorEpoch);
context.ShowMMR_LastMatchSignal(data, turboStart + 30);
context.ShowMMR_LastMatchSignal(data, Math.floor(now / 1000) + 3600);
assert.equal(data.ExpectResultAfter, 0, 'anchor, already-listed and future epochs are not new results');
// Starting a ranked search must not open match history; a pending capture waits for the queue to end.
dashboardClasses.clear();
playClasses.clear();
playClasses.add('PlayButtonStartsSearching');
data.AwaitingCapture = null;
data.Candidate = null;
data.Refreshing = false;
data.CaptureRequested = false;
data.CaptureAttempts = 0;
data.ExpectResultAfter = 0;
data.LastRefreshAt = 0;
data.StartupGraceUntil = 0;
data.WasIdle = true;
data.UIState = 3;
data.options = {};
snapshot(40, {}, data.user, {phase: 1, mmr: 6200, previous: 1798300000,
    at: 1798350000, match_id: '0', started: 0, reason: 0});
const queueEvents = events.length;
playClasses.add('FindingMatch');
context.ShowMMR_WatchDashboard();
assert.equal(context.ShowMMR_IsSearching(), true);
assert.equal(data.CaptureRequested, false, 'starting matchmaking must not arm capture');
assert.equal(data.Refreshing, false, 'starting matchmaking must not open history');
assert.equal(events.length, queueEvents, 'starting matchmaking must not navigate to the profile');
playClasses.delete('FindingMatch');
context.ShowMMR_WatchDashboard();
assert.equal(context.ShowMMR_IsSearching(), false);
assert.equal(data.CaptureRequested, false, 'canceling matchmaking must not arm capture');
assert.equal(data.Refreshing, false, 'canceling matchmaking must not open history');
assert.equal(events.length, queueEvents);
data.CaptureRequested = true;
data.LastRefreshAt = 0;
playClasses.add('FindingMatch');
context.ShowMMR_WatchDashboard();
assert.equal(data.Refreshing, false, 'an already-requested capture waits while searching');
assert.equal(events.length, queueEvents, 'queued search blocks profile history popup');
playClasses.delete('FindingMatch');
context.ShowMMR_WatchDashboard();
assert.equal(data.Refreshing, true, 'pending capture resumes only after matchmaking ends');
assert.equal(events.slice(queueEvents).some(([name]) => name === 'DOTAShowLocalProfileHeroStatsPage'), true);
// Browsing event tabs changes the dashboard Play label (Play Now / Play Dota) without a game.
data.Refreshing = false;
data.CaptureRequested = false;
data.CaptureAttempts = 0;
data.ExpectResultAfter = 0;
data.LastRefreshAt = 0;
data.WasIdle = true;
playClasses.clear();
let dashboardLabel = 'Play Now';
const eventTabLocalize = $.Localize;
$.Localize = (text, panel) => text === '#dota_play' ? 'Play Dota' :
    text === '{s:play_button_label}' ? dashboardLabel : eventTabLocalize(text, panel);
const eventTabEvents = events.length;
context.ShowMMR_WatchDashboard();
assert.equal(data.WasIdle, false, 'event page label is not treated as idle');
dashboardLabel = 'Play Dota';
context.ShowMMR_WatchDashboard();
assert.equal(data.WasIdle, true, 'leaving the event page returns to idle');
assert.equal(data.CaptureRequested, false, 'tab switching must not arm capture without a game');
assert.equal(data.Refreshing, false, 'tab switching must not open match history');
assert.equal(events.length, eventTabEvents, 'event tabs must not navigate to the profile');
$.Localize = eventTabLocalize;
playClasses.add('PlayButtonStartsSearching');
// Returning from an actual game still arms automatic capture.
data.Refreshing = false;
data.CaptureRequested = false;
data.CaptureAttempts = 0;
data.ExpectResultAfter = 0;
data.LastRefreshAt = 0;
data.LastSubmission = null;
data.WasIdle = true;
const postGameEvents = events.length;
dashboardClasses.add('IsInGame');
context.ShowMMR_WatchDashboard();
assert.equal(data.UIState, 2);
assert.equal(data.WasIdle, false);
assert.ok(data.ExpectResultAfter > 0, 'leaving the dashboard marks a post-game result as expected');
dashboardClasses.delete('IsInGame');
context.ShowMMR_WatchDashboard();
assert.equal(data.UIState, 3);
assert.equal(data.CaptureRequested, true);
assert.equal(data.Refreshing, true, 'returning from a game still opens history capture');
assert.equal(events.slice(postGameEvents).some(([name]) => name === 'DOTAShowLocalProfileHeroStatsPage'), true);
console.log('Panorama regression checks passed');
}
