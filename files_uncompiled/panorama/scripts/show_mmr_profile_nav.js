"use strict";

var ShowMMR_ProfileTabNativePanelIds = [
	"RecentGames", "RecentGamesOptionsContainer", "HeroStatsGrid", "TeammateStats"
];
var ShowMMR_ProfileTabNativeButtonIds = [
	"MatchHistoryTabButton", "HeroStatsTabButton", "TeammatesTabButton"
];
var ShowMMR_ProfileTabDotaPlusBannerId = "DotaPlusStatsBanner";
var ShowMMR_ProfileTabOriginalSetTab = null;
var ShowMMR_ProfileTabWrappedSetTab = null;

// The native banner is already collapsed for Dota Plus subscribers; leave that state alone.
var ShowMMR_ProfileTabHasClass = function (panel, name) {
	for (var current = panel; current; current = current.GetParent ? current.GetParent() : null) {
		if (current.BHasClass && current.BHasClass(name)) return true;
	}
	return false;
};

var ShowMMR_ProfileTabHideNative = function (root, tabPanel) {
	if (!root || !tabPanel) return;
	var visibility = tabPanel._showMMRNativeVisibility;
	if (!visibility) visibility = tabPanel._showMMRNativeVisibility = {};
	for (var i = 0; i < ShowMMR_ProfileTabNativePanelIds.length; i++) {
		var id = ShowMMR_ProfileTabNativePanelIds[i];
		var child = root.FindChildTraverse(id);
		if (!child) continue;
		if (!Object.prototype.hasOwnProperty.call(visibility, id)) visibility[id] = child.visible !== false;
		child.visible = false;
	}
	var banner = root.FindChildTraverse(ShowMMR_ProfileTabDotaPlusBannerId);
	if (banner && !ShowMMR_ProfileTabHasClass(banner, "HaveDotaPlus")) {
		if (!Object.prototype.hasOwnProperty.call(visibility, ShowMMR_ProfileTabDotaPlusBannerId)) {
			visibility[ShowMMR_ProfileTabDotaPlusBannerId] = banner.visible !== false;
		}
		banner.visible = false;
	}
};

var ShowMMR_ProfileTabSelectButton = function (root, mmrSelected, nativeIndex) {
	if (!root) return;
	var mmrButton = root.FindChildTraverse("ShowMMRTabButton");
	if (mmrButton && mmrButton.SetPanelSelected) mmrButton.SetPanelSelected(!!mmrSelected);
	for (var i = 0; i < ShowMMR_ProfileTabNativeButtonIds.length; i++) {
		var button = root.FindChildTraverse(ShowMMR_ProfileTabNativeButtonIds[i]);
		if (!button || !button.SetPanelSelected) continue;
		button.SetPanelSelected(!mmrSelected && Number(nativeIndex) === i);
	}
};

var ShowMMR_ProfileTabClose = function (root) {
	if (!root) return false;
	var tabPanel = root.FindChildTraverse("ShowMMRTabContent");
	if (!tabPanel) return false;
	tabPanel.visible = false;
	if (tabPanel._showMMRData) tabPanel._showMMRData.ProfileMMRTabOpen = false;
	tabPanel._showMMRData = null;
	var visibility = tabPanel._showMMRNativeVisibility;
	if (!visibility) return true;
	for (var i = 0; i < ShowMMR_ProfileTabNativePanelIds.length; i++) {
		var id = ShowMMR_ProfileTabNativePanelIds[i];
		if (!Object.prototype.hasOwnProperty.call(visibility, id)) continue;
		var child = root.FindChildTraverse(id);
		if (child) child.visible = visibility[id];
	}
	var banner = root.FindChildTraverse(ShowMMR_ProfileTabDotaPlusBannerId);
	if (banner && Object.prototype.hasOwnProperty.call(visibility, ShowMMR_ProfileTabDotaPlusBannerId)) {
		banner.visible = visibility[ShowMMR_ProfileTabDotaPlusBannerId];
	}
	tabPanel._showMMRNativeVisibility = null;
	return true;
};

var ShowMMR_ProfileTabSelectNative = function (root, index) {
	if (!root) return false;
	var selected = Number(index);
	if (selected < 0 || selected > 2 || Math.floor(selected) !== selected) return false;
	var visibility = {
		RecentGames: selected === 0,
		RecentGamesOptionsContainer: selected === 0,
		HeroStatsGrid: selected === 1,
		TeammateStats: selected === 2
	};
	for (var id in visibility) {
		var panel = root.FindChildTraverse(id);
		if (panel) panel.visible = visibility[id];
	}
	ShowMMR_ProfileTabSelectButton(root, false, selected);
	return true;
};

var ShowMMR_ProfileTabInstallHook = function () {
	if (typeof SetTab !== "function") return false;
	if (SetTab === ShowMMR_ProfileTabWrappedSetTab) return true;
	ShowMMR_ProfileTabOriginalSetTab = SetTab;
	ShowMMR_ProfileTabWrappedSetTab = function (index) {
		var root = ShowMMR_ProfileRoot();
		var panel = root && root.FindChildTraverse("ShowMMRTabContent");
		ShowMMR_ProfileTabClose(root);
		var result = ShowMMR_ProfileTabOriginalSetTab(index);
		if (panel) ShowMMR_ProfileTabSelectNative(root, index);
		return result;
	};
	SetTab = ShowMMR_ProfileTabWrappedSetTab;
	return true;
};

var ShowMMR_ProfileOpenTab = function () {
	var root = ShowMMR_ProfileRoot();
	if (!root || !root.BHasClass("LocalUser")) return false;
	var data = ShowMMR_ProfileData(root);
	var panel = root.FindChildTraverse("ShowMMRTabContent");
	if (!data || !panel || !data.historyReady) return false;
	if (!ShowMMR_ProfileTabInstallHook()) ShowMMR_ProfileDebug("profile tab: SetTab not ready");
	data.ProfileMMRTabOpen = true;
	panel._showMMRData = data;
	if (typeof ShowMMR_ProfileTabUpdate === "function") ShowMMR_ProfileTabUpdate(data, root);
	return panel.visible;
};

var ShowMMR_ProfileTabMatchNumber = function (matchId) {
	var text = String(matchId);
	if (!/^[1-9]\d*$/.test(text)) return null;
	var number = Number(matchId);
	if (!isFinite(number) || Math.floor(number) !== number || number <= 0 ||
		number > 9007199254740991 || String(number) !== text) return null;
	return number;
};

var ShowMMR_ProfileTabCanOpenMatch = function (matchId) {
	return ShowMMR_ProfileTabMatchNumber(matchId) !== null;
};

var ShowMMR_ProfileTabDispatchMatch = function (matchId) {
	var number = ShowMMR_ProfileTabMatchNumber(matchId);
	if (number === null) {
		ShowMMR_ProfileDebug("profile tab: cannot open invalid match id");
		return false;
	}
	$.DispatchEvent("DOTAShowMatchDetails", number);
	return true;
};

var ShowMMR_ProfileTabResolvePendingMatch = function (data, rowDetails, rowCount) {
	var pending = data && data.ProfileMatchPending;
	if (!pending) return false;
	var detail = rowDetails[String(pending.epoch)];
	if (detail && detail.match_id) {
		data.ProfileMatchPending = null;
		return ShowMMR_ProfileTabDispatchMatch(detail.match_id);
	}
	if (Date.now() < pending.nextAt) return false;
	if (pending.attempts >= 5 || typeof DOTAStatsEnsureRecentGamesLoaded !== "function") {
		data.ProfileMatchPending = null;
		ShowMMR_ProfileDebug("profile tab: match row unavailable epoch=" + pending.epoch);
		return false;
	}
	pending.attempts++;
	pending.nextAt = Date.now() + 1500;
	pending.rowCount = rowCount;
	DOTAStatsEnsureRecentGamesLoaded(true);
	return true;
};

var ShowMMR_ProfileOpenMatch = function (epoch, expectedMatchId) {
	var root = ShowMMR_ProfileRoot();
	if (!root || !root.BHasClass("LocalUser")) return false;
	var data = ShowMMR_ProfileData(root);
	if (!data) return false;
	var detail = data.profileRowsByEpoch && data.profileRowsByEpoch[String(epoch)];
	if (expectedMatchId !== undefined) {
		if (detail && detail.match_id && String(detail.match_id) !== String(expectedMatchId)) return false;
		// The visible row already has its ID joined by epoch; a scan can drop hidden native rows.
		return ShowMMR_ProfileTabDispatchMatch(expectedMatchId);
	}
	if (detail && detail.match_id) return ShowMMR_ProfileTabDispatchMatch(detail.match_id);
	data.ProfileMatchPending = {epoch: Number(epoch), attempts: 0, nextAt: 0, rowCount: 0};
	return ShowMMR_ProfileTabResolvePendingMatch(data, data.profileRowsByEpoch || {}, 0);
};
