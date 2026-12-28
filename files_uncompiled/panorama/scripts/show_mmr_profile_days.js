"use strict";

var ShowMMR_ProfileTabCreateDayHeroIcon = function (parent, id, value) {
	if (!value) return null;
	var imageSource = "";
	if (value.indexOf("name:") === 0) {
		var slug = value.slice(5).toLowerCase().replace(/[^a-z0-9]/g, "");
		if (!slug) return null;
		imageSource = "file://{images}/heroes/icons/" + slug + ".png";
	}
	var type = value.indexOf("image:") === 0 || imageSource ? "Image" : "DOTAHeroImage";
	var icon = ShowMMR_ProfileTabCreatePanel(parent, type, id);
	if (type === "Image") {
		if (icon.SetImage) icon.SetImage(imageSource || value.slice(6));
	} else {
		var hero = value.slice(5);
		icon.SetAttributeString("heroname", hero);
		icon.SetAttributeString("heroimagestyle", "icon");
		icon.heroname = hero;
		icon.heroimagestyle = "icon";
	}
	icon.style.width = "24px";
	icon.style.height = "24px";
	icon.style.marginRight = "4px";
	icon.style.verticalAlign = "center";
	icon.hittest = false;
	return icon;
};

var ShowMMR_ProfileTabRenderDays = function (panel, summary, strings, now, data) {
	var scroll = panel.FindChildTraverse("ShowMMRDailyScroll");
	if (!scroll) return;
	var signature = JSON.stringify([ShowMMR_ProfileTabDateKey(new Date(now * 1000)), summary.days.map(function (day) {
		return [day.key, day.total, day.matches.map(function (match) {
			return [match.epoch, match.mmr, match.change, match.hero, match.heroIcon, match.time,
				match.result, match.match_id];
		})];
	})]);
	if (scroll._showMMRDataSignature === signature) return;
	scroll._showMMRDataSignature = signature;
	scroll.RemoveAndDeleteChildren();
	if (!summary.days.length) {
		var emptyBox = ShowMMR_ProfileTabCreatePanel(scroll, "Panel", "ShowMMREmptyBox");
		emptyBox.style.width = "100%";
		emptyBox.style.height = "100%";
		emptyBox.style.flowChildren = "right";
		var empty = ShowMMR_ProfileTabCreateLabel(emptyBox, "ShowMMREmptyDays",
			strings.empty_hint || strings.no_matches, "100%", "#808B96", "center");
		empty.style.height = "fit-children";
		empty.style.verticalAlign = "center";
		empty.style.textOverflow = "shrink";
		empty.hittest = false;
		return;
	}
	var today = ShowMMR_ProfileTabDateKey(new Date(now * 1000));
	data.ProfileMMRDayOpenByKey = data.ProfileMMRDayOpenByKey || {};
	var dayStates = data.ProfileMMRDayOpenByKey;
	for (var i = 0; i < summary.days.length; i++) {
		var day = summary.days[i], dateText = ShowMMR_ProfileTabDateText(day.date);
		var dayPanel = ShowMMR_ProfileTabCreatePanel(scroll, "Panel", "ShowMMRDay" + i);
		dayPanel.style.width = "100%";
		dayPanel.style.flowChildren = "down";
		dayPanel.style.marginBottom = "3px";
		var isOpen = Object.prototype.hasOwnProperty.call(dayStates, day.key) ?
			!!dayStates[day.key] : i === 0;
		if (!Object.prototype.hasOwnProperty.call(dayStates, day.key)) dayStates[day.key] = isOpen;

		var header = ShowMMR_ProfileTabCreatePanel(dayPanel, "Button", "ShowMMRDayHeader" + i);
		header.style.width = "100%";
		header.style.height = "32px";
		header.style.flowChildren = "right";
		header.style.backgroundColor = "#1E252E";
		header.style.paddingTop = "0px";
		header.style.paddingBottom = "0px";
		header.hittest = true;
		header.hittestchildren = false;
		var arrow = ShowMMR_ProfileTabCreateLabel(header, "ShowMMRDayArrow" + i,
			isOpen ? "▼" : "▶", "24px", "#AEB8C2", "center");
		arrow.style.fontSize = "14px";
		arrow.style.verticalAlign = "center";
		var title = day.key === today ? ShowMMR_ProfileTabFormat(strings.today_date, [dateText]) : dateText;
		var headingText = title + " · " + ShowMMR_ProfileTabFormat(strings.matches_count, [day.matches.length]);
		var heading = ShowMMR_ProfileTabCreateLabel(header, "ShowMMRDayTitle" + i,
			headingText, "fit-children", "#AEB8C2");
		heading.style.textAlign = "left";
		heading.style.verticalAlign = "center";
		heading.style.textOverflow = "shrink";
		var totalLabel = ShowMMR_ProfileTabCreateLabel(header, "ShowMMRDayTotal" + i,
			ShowMMR_ProfileTabDayTotalText(day.total), "fit-children",
			ShowMMR_ProfileTabDayTotalColor(day.total));
		totalLabel.style.marginLeft = "6px";
		totalLabel.style.verticalAlign = "center";
		totalLabel.style.fontWeight = "bold";

		var matchesPanel = ShowMMR_ProfileTabCreatePanel(dayPanel, "Panel", "ShowMMRDayMatches" + i);
		matchesPanel.style.width = "100%";
		matchesPanel.style.height = isOpen ? "fit-children" : "0px";
		matchesPanel.style.flowChildren = "down";
		matchesPanel.visible = isOpen;
		for (var j = 0; j < day.matches.length; j++) {
			var match = day.matches[j];
			var clickable = typeof ShowMMR_ProfileTabCanOpenMatch === "function" &&
				ShowMMR_ProfileTabCanOpenMatch(match.match_id);
			var rowColor = j % 2 ? "#131920" : "#161C24";
			var row = ShowMMR_ProfileTabCreatePanel(matchesPanel,
				clickable ? "Button" : "Panel", "ShowMMRDayMatch" + i + "_" + j);
			row.style.width = "100%";
			row.style.height = "32px";
			row.style.flowChildren = "right";
			row.style.backgroundColor = rowColor;
			row.style.borderBottom = j < day.matches.length - 1 ? "1px solid #1C242E80" : "0px";
			row.style.overflow = "clip";
			row.style.transitionProperty = "background-color";
			row.style.transitionDuration = "0.1s";
			row.hittest = true;
			row.hittestchildren = false;
			var stripe = ShowMMR_ProfileTabCreatePanel(row, "Panel", "ShowMMRDayStripe" + i + "_" + j);
			stripe.style.width = "3px";
			stripe.style.height = "100%";
			stripe.style.marginRight = "8px";
			stripe.style.backgroundColor = match.result === "win" ? "#70BE50" :
				match.result === "loss" ? "#DC483A" : "#808B96";
			stripe.hittest = false;
			var columns = ShowMMR_ProfileTabCreatePanel(row, "Panel", "ShowMMRDayColumns" + i + "_" + j);
			columns.style.width = "fill-parent-flow(1)";
			columns.style.height = "100%";
			columns.style.flowChildren = "right";
			columns.hittest = false;
			ShowMMR_ProfileTabCreateLabel(columns, "ShowMMRDayTime" + i + "_" + j,
				match.time, "8%", "#AEB8C2");
			var heroGroup = ShowMMR_ProfileTabCreatePanel(columns, "Panel", "ShowMMRDayHeroGroup" + i + "_" + j);
			heroGroup.style.width = "32%";
			heroGroup.style.height = "100%";
			heroGroup.style.flowChildren = "right";
			heroGroup.hittest = false;
			ShowMMR_ProfileTabCreateDayHeroIcon(heroGroup, "ShowMMRDayHeroIcon" + i + "_" + j, match.heroIcon);
			ShowMMR_ProfileTabCreateLabel(heroGroup, "ShowMMRDayHero" + i + "_" + j,
				match.hero || strings.no_hero, "fill-parent-flow(1)", "#D7DCE1");
			var result = match.result === "win" ? strings.win : match.result === "loss" ? strings.loss : strings.no_result;
			var resultLabel = ShowMMR_ProfileTabCreateLabel(columns, "ShowMMRDayResult" + i + "_" + j,
				result, "21%", match.result === "win" ? "#70BE50" :
					match.result === "loss" ? "#DC483A" : "#808B96");
			resultLabel.style.textAlign = "left";
			ShowMMR_ProfileTabCreateLabel(columns, "ShowMMRDayChange" + i + "_" + j,
				ShowMMR_ProfileTabSigned(match.change), "18%",
				match.change > 0 ? "#70BE50" : match.change < 0 ? "#DC483A" : "#D7DCE1", "right");
			var mmrLabel = ShowMMR_ProfileTabCreateLabel(columns, "ShowMMRDayMMR" + i + "_" + j,
				ShowMMR_ProfileTabNumber(match.mmr), "21%", "#D7C38D", "right");
			mmrLabel.style.paddingRight = "8px";
			var openArrow = ShowMMR_ProfileTabCreateLabel(row, "ShowMMRDayOpenArrow" + i + "_" + j,
				clickable ? "↗" : "", "14px", "#D7DCE1", "center");
			openArrow.style.fontSize = "13px";
			openArrow.style.opacity = "0";
			openArrow.style.transitionProperty = "opacity";
			openArrow.style.transitionDuration = "0.1s";
			openArrow.style.marginLeft = "2px";
			openArrow.style.marginRight = "2px";
			openArrow.hittest = false;
			if (row.SetPanelEvent) {
				(function (target, epoch, matchId, background, canOpen, arrowLabel) {
					target.SetPanelEvent("onmouseover", function () {
						target.style.backgroundColor = canOpen ? "#2E3A48BF" : "#252D38BF";
						if (canOpen) {
							arrowLabel.style.opacity = "1";
							$.DispatchEvent("DOTAShowTextTooltip", target, strings.open_match);
						}
					});
					target.SetPanelEvent("onmouseout", function () {
						target.style.backgroundColor = background;
						if (canOpen) {
							arrowLabel.style.opacity = "0";
							$.DispatchEvent("DOTAHideTextTooltip", target);
						}
					});
					if (canOpen) {
						target.SetPanelEvent("onactivate", function () {
							ShowMMR_ProfileOpenMatch(epoch, matchId);
						});
					}
				})(row, match.epoch, match.match_id, rowColor, clickable, openArrow);
			}
		}
		if (header.SetPanelEvent) {
			(function (key, headerPanel, arrowLabel, contentPanel) {
				headerPanel.SetPanelEvent("onactivate", function () {
					dayStates[key] = !dayStates[key];
					contentPanel.visible = dayStates[key];
					contentPanel.style.height = dayStates[key] ? "fit-children" : "0px";
					arrowLabel.text = dayStates[key] ? "▼" : "▶";
				});
				headerPanel.SetPanelEvent("onmouseover", function () {
					headerPanel.style.backgroundColor = "#2A333F";
				});
				headerPanel.SetPanelEvent("onmouseout", function () {
					headerPanel.style.backgroundColor = "#1E252E";
				});
			})(day.key, header, arrow, matchesPanel);
		}
	}
};
