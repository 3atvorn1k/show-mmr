"use strict";

var ShowMMR_ProfileTabFallbackStrings = {
	today_date: "Today, {0}", matches: "{0} matches", matches_count: "Matches: {0}", win: "Win", loss: "Loss",
	trend_start: "Start",
	hero_matches_one: "{0} match", hero_matches_few: "{0} matches", hero_matches_many: "{0} matches",
	heroes_coverage: "{0} of {1}",
	no_result: "—", no_hero: "—", no_matches: "No recorded matches",
	empty_hint: "Play a ranked match to see your stats",
	open_match: "Open match",
	current_wins_one: "{0} win", current_wins_few: "{0} wins", current_wins_many: "{0} wins",
	current_losses_one: "{0} loss", current_losses_few: "{0} losses", current_losses_many: "{0} losses",
	no_streak: "None"
};

var ShowMMR_ProfileTabFormat = function (template, values) {
	var text = String(template || "");
	for (var i = 0; i < values.length; i++) text = text.split("{" + i + "}").join(String(values[i]));
	return text;
};

var ShowMMR_ProfileTabStreakText = function (strings, kind, value) {
	var count = Math.abs(Math.floor(Number(value) || 0));
	var lastTwo = count % 100, last = count % 10;
	var form = last === 1 && lastTwo !== 11 ? "one" :
		last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? "few" : "many";
	return ShowMMR_ProfileTabFormat(strings["current_" + kind + "_" + form], [count]);
};

var ShowMMR_ProfileTabNumber = function (value) {
	return String(Math.round(Number(value) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
};

var ShowMMR_ProfileTabSigned = function (value) {
	value = Number(value) || 0;
	return value > 0 ? "+" + ShowMMR_ProfileTabNumber(value) :
		value < 0 ? "−" + ShowMMR_ProfileTabNumber(-value) : "0";
};

var ShowMMR_ProfileTabChartX = function (index, count, width, padding) {
	return count < 2 ? padding : padding + index * width / (count - 1);
};

var ShowMMR_ProfileTabChartY = function (mmr, scaleMin, scaleMax, top, height) {
	var range = scaleMax - scaleMin;
	return range > 0 ? top + (scaleMax - mmr) / range * height : top + height / 2;
};

var ShowMMR_ProfileTabDayTotalText = function (value) {
	return Number(value) === 0 ? "±0" : ShowMMR_ProfileTabSigned(value);
};

var ShowMMR_ProfileTabDayTotalColor = function (value) {
	return value > 0 ? "#70BE50" : value < 0 ? "#DC483A" : "#D7DCE1";
};

var ShowMMR_ProfileTabDateKey = function (date) {
	var month = String(date.getMonth() + 1);
	var day = String(date.getDate());
	if (month.length < 2) month = "0" + month;
	if (day.length < 2) day = "0" + day;
	return date.getFullYear() + "-" + month + "-" + day;
};

var ShowMMR_ProfileTabDateText = function (date) {
	var month = String(date.getMonth() + 1);
	var day = String(date.getDate());
	if (month.length < 2) month = "0" + month;
	if (day.length < 2) day = "0" + day;
	return day + "." + month + "." + date.getFullYear();
};

var ShowMMR_ProfileTabBuildSummary = function (history, now, rowDetails) {
	var summary = ShowMMR_ProfileTotals100(history, now);
	rowDetails = rowDetails || {};
	var groups = {}, days = [];
	summary.wins = 0;
	summary.losses = 0;
	for (var i = 0; i < summary.matches.length; i++) {
		var match = summary.matches[i], date = new Date(match.epoch * 1000);
		var key = ShowMMR_ProfileTabDateKey(date), group = groups[key];
		var detail = rowDetails[String(match.epoch)] || {};
		match.time = detail.time || (("0" + date.getHours()).slice(-2) + ":" + ("0" + date.getMinutes()).slice(-2));
		match.hero = detail.hero || "";
		match.heroIcon = detail.hero_icon || "";
		match.match_id = detail.match_id || "";
		match.result = detail.outcome === 1 ? "win" : detail.outcome === -1 ? "loss" :
			match.change > 0 ? "win" : match.change < 0 ? "loss" : "none";
		match.streakSign = match.result === "win" ? 1 : match.result === "loss" ? -1 : 0;
		if (match.streakSign > 0) summary.wins++;
		if (match.streakSign < 0) summary.losses++;
		if (!group) {
			group = groups[key] = {key: key, date: date, matches: [], total: 0};
			days.push(group);
		}
		group.matches.push(match);
		group.total += match.change;
	}
	days.sort(function (a, b) { return b.date.getTime() - a.date.getTime(); });
	for (var d = 0; d < days.length; d++) days[d].matches.reverse();
	summary.days = days;

	var bestWins = 0, worstLosses = 0, winRun = 0, lossRun = 0;
	for (var j = 0; j < summary.matches.length; j++) {
		if (summary.matches[j].streakSign > 0) {
			winRun++;
			lossRun = 0;
		} else if (summary.matches[j].streakSign < 0) {
			lossRun++;
			winRun = 0;
		} else {
			winRun = 0;
			lossRun = 0;
		}
		if (winRun > bestWins) bestWins = winRun;
		if (lossRun > worstLosses) worstLosses = lossRun;
	}
	summary.currentStreak = 0;
	if (summary.matches.length) {
		var sign = summary.matches[summary.matches.length - 1].streakSign;
		if (sign) {
			for (var k = summary.matches.length - 1; k >= 0; k--) {
				if (summary.matches[k].streakSign !== sign) break;
				summary.currentStreak += sign;
			}
		}
	}
	summary.bestWins = bestWins;
	summary.worstLosses = worstLosses;
	summary.minimum = summary.matches.length ? summary.matches[0].mmr : 0;
	summary.maximum = summary.minimum;
	for (var m = 1; m < summary.matches.length; m++) {
		if (summary.matches[m].mmr < summary.minimum) summary.minimum = summary.matches[m].mmr;
		if (summary.matches[m].mmr > summary.maximum) summary.maximum = summary.matches[m].mmr;
	}
	if (summary.matches.length) {
		var beforeOldest = summary.matches[0].mmr - summary.matches[0].change;
		if (beforeOldest < summary.minimum) summary.minimum = beforeOldest;
		if (beforeOldest > summary.maximum) summary.maximum = beforeOldest;
	}
	summary.current = summary.matches.length ? summary.matches[summary.matches.length - 1].mmr : 0;
	return summary;
};

var ShowMMR_ProfileTabChartPoints = function (summary) {
	if (!summary.matches.length) return [];
	var first = summary.matches[0];
	return [{
		mmr: first.mmr - first.change, epoch: first.epoch, time: first.time,
		change: null, result: "start"
	}].concat(summary.matches);
};

var ShowMMR_ProfileTabStrings = function (panel) {
	if (panel._showMMRTabStrings) return panel._showMMRTabStrings;
	var strings = {};
	for (var key in ShowMMR_ProfileTabFallbackStrings) strings[key] = ShowMMR_ProfileTabFallbackStrings[key];
	var json = panel.GetAttributeString ? panel.GetAttributeString("showmmr_strings", "") : "";
	if (json) {
		try {
			var translated = JSON.parse(json);
			for (var name in strings) if (typeof translated[name] === "string") strings[name] = translated[name];
		} catch (error) {
			ShowMMR_ProfileDebug("profile tab: strings ignored: " + error);
		}
	}
	panel._showMMRTabStrings = strings;
	return strings;
};

var ShowMMR_ProfileTabLabel = function (root, id, text, color) {
	var label = root.FindChildTraverse(id);
	if (!label) return;
	label.text = text;
	if (color) label.style.color = color;
};

var ShowMMR_ProfileTabCreatePanel = function (parent, type, id) {
	return $.CreatePanel(type, parent, id);
};

var ShowMMR_ProfileTabCreateLabel = function (parent, id, text, width, color, align) {
	var label = ShowMMR_ProfileTabCreatePanel(parent, "Label", id);
	label.text = text;
	label.style.width = width;
	label.style.height = "fit-children";
	label.style.color = color || "#D7DCE1";
	label.style.fontSize = "14px";
	label.style.verticalAlign = "center";
	label.style.textOverflow = "shrink";
	label.hittest = false;
	if (align) label.style.textAlign = align;
	return label;
};

var ShowMMR_ProfileTabTooltipText = function (point, strings) {
	if (point.change === null) {
		return strings.trend_start + ": " + ShowMMR_ProfileTabNumber(point.mmr) + " MMR";
	}
	var date = new Date(point.epoch * 1000);
	var time = point.time || ("0" + date.getHours()).slice(-2) + ":" + ("0" + date.getMinutes()).slice(-2);
	return ShowMMR_ProfileTabDateText(date) + " " + time + (point.hero ? "\n" + point.hero : "") +
		"\n" + ShowMMR_ProfileTabSigned(point.change) + " · " + ShowMMR_ProfileTabNumber(point.mmr) + " MMR";
};

// Card-relative geometry from the reference: 40px from the card edge (12px card padding + 28px here).
var ShowMMR_ProfileTabChartLayout = {side: 28, top: 24, bottom: 30, strip: 4, denseSpacing: 16};

var ShowMMR_ProfileTabHexByte = function (value) {
	var text = Math.max(0, Math.min(255, Math.round(value))).toString(16).toUpperCase();
	return text.length < 2 ? "0" + text : text;
};

var ShowMMR_ProfileTabPooled = function (parent, prefix, index) {
	var child = parent.FindChildTraverse(prefix + index);
	if (child) return child;
	child = ShowMMR_ProfileTabCreatePanel(parent, "Panel", prefix + index);
	child.hittest = false;
	return child;
};

var ShowMMR_ProfileTabHidePool = function (parent, prefix, from) {
	for (var i = from, child; (child = parent.FindChildTraverse(prefix + i)); i++) child.visible = false;
};

// Panorama has no polygon fill, so the area under the line is built from thin gradient strips.
var ShowMMR_ProfileTabRenderFill = function (fill, coords, base) {
	var used = 0;
	if (coords.length > 1) {
		var first = coords[0].x, last = coords[coords.length - 1].x, top = base;
		for (var t = 0; t < coords.length; t++) top = Math.min(top, coords[t].y);
		var segment = 1;
		for (var x = first; x < last - 0.01; x += ShowMMR_ProfileTabChartLayout.strip) {
			var width = Math.min(ShowMMR_ProfileTabChartLayout.strip, last - x), middle = x + width / 2;
			while (segment < coords.length - 1 && coords[segment].x < middle) segment++;
			var from = coords[segment - 1], to = coords[segment];
			var y = from.y + (to.y - from.y) * (middle - from.x) / (to.x - from.x);
			var alpha = 40 * (base - y) / Math.max(1, base - top);
			var strip = ShowMMR_ProfileTabPooled(fill, "ShowMMRTrendFillStrip", used++);
			strip.style.position = x + "px " + y + "px 0px";
			strip.style.width = width + "px";
			strip.style.height = Math.max(0, base - y) + "px";
			strip.style.backgroundColor = "gradient( linear, 0% 0%, 0% 100%, from( #D8BE7C" +
				ShowMMR_ProfileTabHexByte(alpha) + " ), to( #D8BE7C00 ) )";
			strip.visible = true;
		}
	}
	ShowMMR_ProfileTabHidePool(fill, "ShowMMRTrendFillStrip", used);
};

var ShowMMR_ProfileTabRenderStartLine = function (dash, left, right, y) {
	var used = 0;
	for (var x = left; x < right; x += 9) {
		var mark = ShowMMR_ProfileTabPooled(dash, "ShowMMRTrendDashMark", used++);
		mark.style.position = x + "px " + (y - 0.5) + "px 0px";
		mark.style.width = Math.min(4, right - x) + "px";
		mark.style.height = "1px";
		mark.style.backgroundColor = "#687282";
		mark.visible = true;
	}
	ShowMMR_ProfileTabHidePool(dash, "ShowMMRTrendDashMark", used);
};

var ShowMMR_ProfileTabRenderTrend = function (panel, summary) {
	var plot = panel.FindChildTraverse("ShowMMRTrendPlot");
	var fill = panel.FindChildTraverse("ShowMMRTrendFill");
	var dash = panel.FindChildTraverse("ShowMMRTrendDash");
	if (!plot || !fill || !dash) return;
	var strings = ShowMMR_ProfileTabStrings(panel);
	var scaleX = Number(plot.actualuiscale_x), scaleY = Number(plot.actualuiscale_y);
	if (!(scaleX > 0) || !isFinite(scaleX)) scaleX = 1;
	if (!(scaleY > 0) || !isFinite(scaleY)) scaleY = 1;
	var width = (Number(plot.actuallayoutwidth) || 0) / scaleX;
	var height = (Number(plot.actuallayoutheight) || 0) / scaleY;
	if (width < 2 || height < 2) return;
	var points = ShowMMR_ProfileTabChartPoints(summary);
	// The row scan calls this twice a second; rebuilding hundreds of strips is only needed on change.
	var signature = JSON.stringify([width, height, points.map(function (point) {
		return [point.epoch, point.mmr, point.change, point.result, point.hero, point.time];
	})]);
	if (plot._showMMRSignature === signature) return;
	plot._showMMRSignature = signature;

	for (var i = 0; i < 101; i++) {
		var oldPoint = plot.FindChildTraverse("ShowMMRTrendPoint" + i);
		if (oldPoint) oldPoint.visible = false;
		var oldLine = plot.FindChildTraverse("ShowMMRTrendLine" + i);
		if (oldLine) oldLine.visible = false;
	}
	var startLabel = plot.FindChildTraverse("ShowMMRTrendStartLabel");
	var currentLabel = plot.FindChildTraverse("ShowMMRTrendCurrentLabel");
	if (startLabel) startLabel.visible = false;
	if (currentLabel) currentLabel.visible = false;
	if (!points.length) {
		ShowMMR_ProfileTabHidePool(fill, "ShowMMRTrendFillStrip", 0);
		ShowMMR_ProfileTabHidePool(dash, "ShowMMRTrendDashMark", 0);
		return;
	}

	var layout = ShowMMR_ProfileTabChartLayout;
	var side = Math.min(layout.side, (width - 1) / 2);
	var plotWidth = width - side * 2;
	var plotHeight = Math.max(1, height - layout.top - layout.bottom);
	var coords = [];
	for (var c = 0; c < points.length; c++) {
		coords.push({
			x: ShowMMR_ProfileTabChartX(c, points.length, plotWidth, side),
			y: ShowMMR_ProfileTabChartY(points[c].mmr, summary.minimum, summary.maximum, layout.top, plotHeight)
		});
	}
	ShowMMR_ProfileTabRenderFill(fill, coords, height);
	ShowMMR_ProfileTabRenderStartLine(dash, side, width - side, coords[0].y);

	var dense = points.length > 2 && plotWidth / (points.length - 1) < layout.denseSpacing;
	for (var p = 0; p < points.length; p++) {
		var x = coords[p].x, y = coords[p].y, isLast = p === points.length - 1;
		var size = isLast && p > 0 ? 14 : p === 0 ? 10 : 8;
		var point = plot.FindChildTraverse("ShowMMRTrendPoint" + p);
		if (point) {
			var color = p === 0 ? "#8C96A2" : points[p].result === "win" ? "#70BE50" :
				points[p].result === "loss" ? "#DC483A" : "#8C96A2";
			point.style.width = size + "px";
			point.style.height = size + "px";
			point.style.borderRadius = size / 2 + "px";
			point.style.position = (x - size / 2) + "px " + (y - size / 2) + "px 0px";
			// The last point is a ring: white centre inside the result colour.
			point.style.backgroundColor = isLast && p > 0 ? "#E6E9ED" : color;
			point.style.border = isLast && p > 0 ? "4px solid " + color : "0px";
			// Crowded middle points stay hoverable but invisible until the cursor is on them.
			point._showMMRRestOpacity = dense && p > 0 && !isLast ? "0" : "1";
			point.style.opacity = point._showMMRRestOpacity;
			point.hittest = true;
			point.visible = true;
			point._showMMRTooltipData = points[p];
			if (point.SetPanelEvent && !point._showMMRTooltipEvents) {
				(function (mark) {
					mark.SetPanelEvent("onmouseover", function () {
						mark.style.opacity = "1";
						$.DispatchEvent("DOTAShowTextTooltip", mark,
							ShowMMR_ProfileTabTooltipText(mark._showMMRTooltipData, strings));
					});
					mark.SetPanelEvent("onmouseout", function () {
						mark.style.opacity = mark._showMMRRestOpacity;
						$.DispatchEvent("DOTAHideTextTooltip", mark);
					});
				})(point);
				point._showMMRTooltipEvents = true;
			}
		}
		if (p === 0) continue;
		var segment = plot.FindChildTraverse("ShowMMRTrendLine" + (p - 1));
		if (!segment) continue;
		var previousX = coords[p - 1].x, previousY = coords[p - 1].y;
		var dx = x - previousX, dy = y - previousY, length = Math.sqrt(dx * dx + dy * dy);
		segment.style.width = length + "px";
		segment.style.position = ((x + previousX - length) / 2) + "px " + ((y + previousY) / 2 - 1.5) + "px 0px";
		segment.style.transform = "rotateZ(" + (Math.atan2(dy, dx) * 180 / Math.PI) + "deg)";
		segment.visible = true;
	}

	var labelWidth = 80, labelHeight = 18;
	var placeLabel = function (label, mmr, left, y, below) {
		if (!label) return;
		var labelY = below ? y + 9 : y - labelHeight - 7;
		label.text = ShowMMR_ProfileTabNumber(mmr);
		label.style.position = Math.max(0, Math.min(left, width - labelWidth)) + "px " +
			Math.max(0, Math.min(labelY, height - labelHeight)) + "px 0px";
		label.visible = true;
	};
	var last = points.length - 1;
	// Keep each label on the side of its point that the line does not cross.
	placeLabel(startLabel, points[0].mmr, coords[0].x - 6, coords[0].y, last > 0 && coords[1].y < coords[0].y);
	if (last > 0) {
		placeLabel(currentLabel, points[last].mmr, coords[last].x - labelWidth, coords[last].y,
			coords[last].y >= coords[last - 1].y);
	}
};

var ShowMMR_ProfileTabPlural = function (strings, prefix, value) {
	var count = Math.abs(Math.floor(Number(value) || 0));
	var lastTwo = count % 100, last = count % 10;
	var form = last === 1 && lastTwo !== 11 ? "one" :
		last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? "few" : "many";
	return ShowMMR_ProfileTabFormat(strings[prefix + form], [count]);
};

var ShowMMR_ProfileTabHeroStats = function (matches) {
	var byName = {}, heroes = [], known = 0;
	for (var i = 0; i < matches.length; i++) {
		var match = matches[i];
		if (!match.hero) continue;
		known++;
		var key = "$" + match.hero, hero = byName[key];
		if (!hero) {
			hero = byName[key] = {name: match.hero, icon: match.heroIcon, matches: 0, total: 0};
			heroes.push(hero);
		}
		if (!hero.icon) hero.icon = match.heroIcon;
		hero.matches++;
		hero.total += match.change;
	}
	heroes.sort(function (a, b) {
		return b.total - a.total || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
	});
	return {heroes: heroes, known: known};
};

var ShowMMR_ProfileTabRenderHeroes = function (panel, summary, strings) {
	var scroll = panel.FindChildTraverse("ShowMMRHeroScroll");
	if (!scroll) return;
	var stats = ShowMMR_ProfileTabHeroStats(summary.matches);
	// Say so when some saved matches have no hero, otherwise the sums look wrong.
	var coverage = panel.FindChildTraverse("ShowMMRHeroCoverage");
	if (coverage) {
		coverage.text = stats.known < summary.matches.length ?
			ShowMMR_ProfileTabFormat(strings.heroes_coverage, [stats.known, summary.matches.length]) : "";
	}
	var signature = JSON.stringify(stats.heroes);
	if (scroll._showMMRDataSignature === signature) return;
	scroll._showMMRDataSignature = signature;
	scroll.RemoveAndDeleteChildren();
	// Four rows are visible; the rest is reached with the native scrollbar.
	var rowHeight = 26;
	scroll.style.height = Math.max(1, Math.min(4, stats.heroes.length)) * rowHeight + "px";
	// Four heroes need no scrollbar at all; only longer lists reserve a scroll gutter.
	scroll.style.overflow = stats.heroes.length > 4 ? "squish scroll" : "clip";
	if (!stats.heroes.length) {
		ShowMMR_ProfileTabCreateLabel(scroll, "ShowMMRHeroEmpty", strings.no_hero, "100%", "#808B96", "center");
		return;
	}
	for (var i = 0; i < stats.heroes.length; i++) {
		var hero = stats.heroes[i];
		var row = ShowMMR_ProfileTabCreatePanel(scroll, "Panel", "ShowMMRHeroRow" + i);
		row.style.width = "100%";
		row.style.height = rowHeight + "px";
		row.style.flowChildren = "right";
		row.style.backgroundColor = i % 2 ? "#11151B" : "#181E26";
		var icon = ShowMMR_ProfileTabCreateDayHeroIcon(row, "ShowMMRHeroIcon" + i, hero.icon);
		if (icon) icon.style.marginLeft = "5px";
		var name = ShowMMR_ProfileTabCreateLabel(row, "ShowMMRHeroName" + i, hero.name, "fill-parent-flow(1)", "#D7DCE1");
		if (!icon) name.style.marginLeft = "5px";
		ShowMMR_ProfileTabCreateLabel(row, "ShowMMRHeroCount" + i,
			ShowMMR_ProfileTabPlural(strings, "hero_matches_", hero.matches), "22%", "#808B96", "right");
		var total = ShowMMR_ProfileTabCreateLabel(row, "ShowMMRHeroTotal" + i,
			ShowMMR_ProfileTabDayTotalText(hero.total), "18%",
			ShowMMR_ProfileTabDayTotalColor(hero.total), "right");
		total.style.fontWeight = "bold";
		// Use a margin so the label stays inside the row width; the 16px gutter clears the scrollbar.
		total.style.marginRight = stats.heroes.length > 4 ? "16px" : "5px";
	}
};

var ShowMMR_ProfileTabCardValue = function (root, id, text, color) {
	var label = root.FindChildTraverse(id);
	if (!label) return;
	label.text = text;
	if (color) {
		label.style.color = color;
		label.style.textShadow = "0px 0px 0.2px 0.5 " + color;
	}
};

var ShowMMR_ProfileTabUpdate = function (data, root) {
	if (!data || !root) return false;
	var panel = root.FindChildTraverse("ShowMMRTabContent");
	if (!panel) return false;
	if (!data.ProfileMMRTabOpen || !data.historyReady || !root.BHasClass("LocalUser") || data.UIState !== 3) {
		if (typeof ShowMMR_ProfileTabClose === "function") ShowMMR_ProfileTabClose(root);
		return false;
	}
	if (typeof ShowMMR_ProfileTabHideNative === "function") ShowMMR_ProfileTabHideNative(root, panel);
	if (typeof ShowMMR_ProfileTabSelectButton === "function") ShowMMR_ProfileTabSelectButton(root, true);
	panel._showMMRData = data;
	panel.visible = true;
	var strings = ShowMMR_ProfileTabStrings(panel), now = ShowMMR_ProfileNow();
	var summary = ShowMMR_ProfileTabBuildSummary(data.history, now, data.profileRowsByEpoch);
	ShowMMR_ProfileTabCardValue(root, "ShowMMRNet", ShowMMR_ProfileSigned(summary.net),
		summary.net > 0 ? "#70BE50" : summary.net < 0 ? "#DC483A" : "#D7DCE1");
	ShowMMR_ProfileTabCardValue(root, "ShowMMRGained",
		summary.gained ? "+" + ShowMMR_ProfileTabNumber(summary.gained) : "0",
		summary.gained ? "#70BE50" : "#D7DCE1");
	ShowMMR_ProfileTabCardValue(root, "ShowMMRLost",
		summary.lost ? "-" + ShowMMR_ProfileTabNumber(summary.lost) : "0",
		summary.lost ? "#DC483A" : "#D7DCE1");
	ShowMMR_ProfileTabCardValue(root, "ShowMMRRecord",
		summary.wins + " / " + summary.losses, "#D7DCE1");
	ShowMMR_ProfileTabCardValue(root, "ShowMMRToday", ShowMMR_ProfileSigned(summary.today),
		summary.today > 0 ? "#70BE50" : summary.today < 0 ? "#DC483A" : "#D7DCE1");
	var currentText = summary.currentStreak > 0 ?
		ShowMMR_ProfileTabStreakText(strings, "wins", summary.currentStreak) :
		summary.currentStreak < 0 ? ShowMMR_ProfileTabStreakText(strings, "losses", summary.currentStreak) :
		strings.no_streak;
	ShowMMR_ProfileTabLabel(root, "ShowMMRCurrentStreak", currentText,
		summary.currentStreak > 0 ? "#70BE50" : summary.currentStreak < 0 ? "#DC483A" : "#D7DCE1");
	ShowMMR_ProfileTabLabel(root, "ShowMMRBestWins",
		summary.bestWins ? ShowMMR_ProfileTabNumber(summary.bestWins) : strings.no_streak,
		summary.bestWins ? "#70BE50" : "#AEB8C2");
	ShowMMR_ProfileTabLabel(root, "ShowMMRWorstLosses", ShowMMR_ProfileTabNumber(summary.worstLosses), "#DC483A");
	ShowMMR_ProfileTabLabel(root, "ShowMMRMaximum", summary.count ? ShowMMR_ProfileTabNumber(summary.maximum) : "—", "#D7C38D");
	ShowMMR_ProfileTabLabel(root, "ShowMMRMinimum", summary.count ? ShowMMR_ProfileTabNumber(summary.minimum) : "—", "#AEB8C2");
	ShowMMR_ProfileTabRenderTrend(panel, summary);
	ShowMMR_ProfileTabRenderDays(panel, summary, strings, now, data);
	ShowMMR_ProfileTabRenderHeroes(panel, summary, strings);
	return summary;
};

