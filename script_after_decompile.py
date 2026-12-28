"""Add native settings and the profile MMR tab without replacing Valve's layout."""
import json
from pathlib import Path

import conditions
import defusedxml.ElementTree as ET
import xml.etree.ElementTree as XML
from core import base

# Dota language names that share a translation.
ALIASES = {'latam': 'spanish', 'portuguese': 'brazilian'}


def language():
    """Minify's Dota output language; English when unknown."""
    try:
        from core import config
        return str(config.get('output_locale') or 'english').lower()
    except Exception:
        return 'english'


def localize(section, strings):
    """Translate tagged static labels and hand dynamic strings to show_mmr_settings.js."""
    for element in section.iter():
        key = element.attrib.pop('showmmr_key', None)
        if key and key in strings:
            element.set('text', strings[key])
    if strings:
        section.set('showmmr_strings', json.dumps(strings, ensure_ascii=False))


def main():
    if not conditions.workshop_installed:
        return
    here = Path(__file__).parent
    resources = here / 'resources'
    translations = json.loads((resources / 'strings.json').read_text(encoding='utf-8'))
    lang = language()
    strings = translations.get(ALIASES.get(lang, lang), {})

    settings_path = Path(base.build_dir) / 'panorama/layout/popups/popup_settings_reborn.xml'
    settings_tree = ET.parse(settings_path)
    settings_root = settings_tree.getroot()
    body = settings_root.find('.//PopupSettingsRebornSettingsBody')
    if body is None:
        raise ValueError('Show MMR: native settings body not found')
    for parent in body.iter():
        for child in list(parent):
            if child.get('id') == 'ShowMMRSettingsSection':
                parent.remove(child)
    scripts = settings_root.find('scripts')
    if scripts is None:
        scripts = ET.fromstring('<scripts />')
        settings_root.insert(0, scripts)
    for include in list(scripts):
        if include.get('src') == 's2r://panorama/scripts/show_mmr_settings.vjs_c':
            scripts.remove(include)
    scripts.append(ET.fromstring('<include src="s2r://panorama/scripts/show_mmr_settings.vjs_c" />'))
    section = ET.parse(resources / 'menu.xml').getroot()
    localize(section, strings)
    body.append(section)
    settings_tree.write(settings_path, encoding='utf-8')

    profile_path = Path(base.build_dir) / 'panorama/layout/dashboard_page_profile_hero_stats.xml'
    profile_tree = ET.parse(profile_path)
    profile_root = profile_tree.getroot()
    profile_page = profile_root if profile_root.tag == 'DOTAProfileHeroStatsPage' else \
        profile_root.find('.//DOTAProfileHeroStatsPage')
    if profile_page is None:
        raise ValueError('Show MMR: profile page root not found')
    tab_container = None
    for parent in profile_root.iter():
        for child in list(parent):
            if child.get('id') == 'MatchHistoryTabButton':
                tab_container = parent
            if child.get('id') in ('ShowMMR100Summary', 'ShowMMRTabContent', 'ShowMMRTabButton'):
                parent.remove(child)
    if tab_container is None:
        raise ValueError('Show MMR: profile tab group not found')
    tab_style = tab_container.get('style', '').strip()
    tab_declarations = [declaration.strip() for declaration in tab_style.split(';')
                        if declaration.strip() and not declaration.strip().startswith('margin-left:')]
    tab_declarations.append('margin-left: 40px')
    tab_container.set('style', '; '.join(tab_declarations) + ';')
    stats_contents = profile_root.find(".//*[@id='StatsContents']")
    if stats_contents is None:
        raise ValueError('Show MMR: profile stats content not found')

    tab_button = ET.fromstring(
        '<TabButton id="ShowMMRTabButton" class="TabItem SelfOnly" group="stats_tabs" '
        'onactivate="ShowMMR_ProfileOpenTab()"><Label text="MMR" /></TabButton>'
    )
    tab_button.find('Label').set('text', strings.get('profile_tab', 'MMR'))
    tab_container.append(tab_button)

    def label(parent, element_id, key, fallback, style):
        return XML.SubElement(parent, 'Label', {
            'id': element_id,
            'text': strings.get(key, fallback),
            'style': style,
        })

    panel = ET.fromstring(
        '<Panel id="ShowMMRTabContent" visible="false" hittest="true" '
        'style="position: 0px 0px 0px; width: 100%; height: 100%; padding: 18px; '
        'background-color: transparent; font-family: Radiance; flow-children: down; z-index: 10;">'
        '<Panel id="ShowMMRCards" style="width: 100%; height: 88px; flow-children: right;" />'
        '<Panel id="ShowMMRTrendCard" style="width: 100%; height: 204px; margin-top: 12px; '
        'background-color: #11151B; flow-children: down;">'
        '<Panel style="width: 100%; height: 34px; background-color: #1A2028;">'
        '<Label id="ShowMMRTrendTitle" style="width: 100%; margin-left: 14px; vertical-align: center; '
        'font-size: 13px; font-weight: semi-bold; letter-spacing: 1.6px; color: #96A4B4;" />'
        '</Panel>'
        '<Panel style="width: 100%; height: fill-parent-flow(1); padding: 0px 12px 8px 12px;">'
        '<Panel id="ShowMMRTrendPlot" style="width: 100%; height: 100%; overflow: clip;">'
        '<Panel id="ShowMMRTrendFill" hittest="false" style="width: 100%; height: 100%;" />'
        '<Panel id="ShowMMRTrendDash" hittest="false" style="width: 100%; height: 100%;" />'
        '</Panel></Panel></Panel>'
        '<Panel id="ShowMMRLower" style="width: 100%; height: fill-parent-flow(1); margin-top: 12px; '
        'flow-children: right;">'
        '<Panel id="ShowMMRDailyCard" style="width: fill-parent-flow(1); height: 100%; '
        'background-color: #11151B; flow-children: down;">'
        '<Panel style="width: 100%; height: 34px; background-color: #1A2028;">'
        '<Label id="ShowMMRDailyTitle" style="width: 100%; margin-left: 14px; vertical-align: center; '
        'font-size: 13px; font-weight: semi-bold; letter-spacing: 1.6px; color: #96A4B4;" />'
        '</Panel>'
        '<Panel style="width: 100%; height: fill-parent-flow(1); padding: 0px 12px 12px 12px; flow-children: down;">'
        '<Panel id="ShowMMRDailyColumns" style="width: 100%; height: 20px; margin-top: 4px; '
        'flow-children: right;">'
        '<Panel style="width: fill-parent-flow(1); height: 100%; margin-left: 11px; margin-right: 18px; '
        'flow-children: right;">'
        '<Label id="ShowMMRColumnTime" style="width: 8%; font-size: 12px; color: #8C98A6; '
        'vertical-align: center; text-overflow: shrink;" />'
        '<Label id="ShowMMRColumnHero" style="width: 32%; font-size: 12px; color: #8C98A6; '
        'vertical-align: center; text-overflow: shrink;" />'
        '<Label id="ShowMMRColumnResult" style="width: 21%; font-size: 12px; color: #8C98A6; '
        'vertical-align: center; text-overflow: shrink;" />'
        '<Label id="ShowMMRColumnChange" style="width: 18%; font-size: 12px; color: #8C98A6; '
        'vertical-align: center; text-overflow: shrink; text-align: right;" />'
        '<Label id="ShowMMRColumnRating" style="width: 21%; font-size: 12px; color: #8C98A6; '
        'vertical-align: center; text-overflow: shrink; text-align: right; padding-right: 8px;" />'
        '</Panel></Panel>'
        '<Panel id="ShowMMRDailyScroll" style="width: 100%; height: fill-parent-flow(1); margin-top: 4px; '
        'flow-children: down; overflow: squish scroll;" />'
        '</Panel></Panel>'
        '<Panel id="ShowMMRSide" style="width: 29%; height: 100%; margin-left: 2%; flow-children: down;">'
        '<Panel id="ShowMMRStreakCard" style="width: 100%; height: fit-children; '
        'background-color: #11151B; flow-children: down;">'
        '<Panel style="width: 100%; height: 34px; background-color: #1A2028;">'
        '<Label id="ShowMMRStreakTitle" style="width: 100%; margin-left: 14px; vertical-align: center; '
        'font-size: 13px; font-weight: semi-bold; letter-spacing: 1.6px; color: #96A4B4;" />'
        '</Panel>'
        '<Panel style="width: 100%; height: fit-children; padding: 2px 8px 4px 8px; flow-children: down;">'
        '<Panel style="width: 100%; height: 22px; flow-children: right; padding: 0px 5px; background-color: #181E26;">'
        '<Label id="ShowMMRCurrentStreakTitle" style="width: 62%; font-size: 14px; color: #AEB8C2; vertical-align: center;" />'
        '<Label id="ShowMMRCurrentStreak" style="width: 38%; font-size: 14px; color: #D7DCE1; text-align: right; vertical-align: center;" />'
        '</Panel>'
        '<Panel style="width: 100%; height: 22px; flow-children: right; padding: 0px 5px;">'
        '<Label id="ShowMMRBestWinsTitle" style="width: 62%; font-size: 14px; color: #AEB8C2; vertical-align: center;" />'
        '<Label id="ShowMMRBestWins" style="width: 38%; font-size: 14px; color: #70BE50; text-align: right; vertical-align: center;" />'
        '</Panel>'
        '<Panel style="width: 100%; height: 22px; flow-children: right; padding: 0px 5px; background-color: #181E26;">'
        '<Label id="ShowMMRWorstLossesTitle" style="width: 62%; font-size: 14px; color: #AEB8C2; vertical-align: center;" />'
        '<Label id="ShowMMRWorstLosses" style="width: 38%; font-size: 14px; color: #DC483A; text-align: right; vertical-align: center;" />'
        '</Panel>'
        '<Panel style="width: 100%; height: 22px; flow-children: right; padding: 0px 5px;">'
        '<Label id="ShowMMRMaximumTitle" style="width: 62%; font-size: 14px; color: #AEB8C2; vertical-align: center;" />'
        '<Label id="ShowMMRMaximum" style="width: 38%; font-size: 14px; color: #D7C38D; text-align: right; vertical-align: center;" />'
        '</Panel>'
        '<Panel style="width: 100%; height: 22px; flow-children: right; padding: 0px 5px; background-color: #181E26;">'
        '<Label id="ShowMMRMinimumTitle" style="width: 62%; font-size: 14px; color: #AEB8C2; vertical-align: center;" />'
        '<Label id="ShowMMRMinimum" style="width: 38%; font-size: 14px; color: #AEB8C2; text-align: right; vertical-align: center;" />'
        '</Panel></Panel></Panel>'
        '<Panel id="ShowMMRHeroCard" style="width: 100%; height: fill-parent-flow(1); margin-top: 6px; '
        'background-color: #11151B; flow-children: down;">'
        '<Panel style="width: 100%; height: 34px; background-color: #1A2028; flow-children: right;">'
        '<Label id="ShowMMRHeroTitle" style="width: fill-parent-flow(1); margin-left: 14px; vertical-align: center; '
        'font-size: 13px; font-weight: semi-bold; letter-spacing: 1.6px; color: #96A4B4;" />'
        '<Label id="ShowMMRHeroCoverage" style="width: fit-children; margin-right: 12px; vertical-align: center; '
        'font-size: 12px; color: #808B96;" />'
        '</Panel>'
        '<Panel style="width: 100%; height: fit-children; padding: 0px 8px 2px 8px; flow-children: down;">'
        '<Panel id="ShowMMRHeroScroll" style="width: 100%; height: 104px; margin-top: 2px; flow-children: down; '
        'overflow: clip;" />'
        '</Panel></Panel></Panel></Panel></Panel>'
    )

    cards = panel.find(".//*[@id='ShowMMRCards']")
    card_specs = (
        ('ShowMMRNet', 'ShowMMRNetTitle', 'net_title', 'TOTAL FOR 100 MATCHES'),
        ('ShowMMRGained', 'ShowMMRGainedTitle', 'gained_title', 'GAINED'),
        ('ShowMMRLost', 'ShowMMRLostTitle', 'lost_title', 'LOST'),
        ('ShowMMRRecord', 'ShowMMRRecordTitle', 'record_title', 'WINS / LOSSES'),
        ('ShowMMRToday', 'ShowMMRTodayTitle', 'today_title', 'TODAY'),
    )
    for index, (value_id, title_id, key, fallback) in enumerate(card_specs):
        card = XML.SubElement(cards, 'Panel', {
            'id': 'ShowMMRCard{}'.format(index),
            'style': 'width: 19.5%; height: 100%; margin-right: 0.5%; padding: 10px 12px 9px 12px; '
                     'background-color: #11151B; flow-children: down;',
        })
        label(card, title_id, key, fallback,
              'width: 100%; height: 17px; font-size: 13.2px; letter-spacing: 0.6px; color: #8C98A6; '
              'text-align: center; text-overflow: shrink;')
        XML.SubElement(card, 'Label', {
            'id': value_id,
            'text': '—',
            'style': 'width: 100%; height: fill-parent-flow(1); padding-top: 4px; font-size: 24px; '
                     'font-weight: bold; color: #D7DCE1; vertical-align: center; text-align: center;',
        })

    for element_id, key, fallback in (
        ('ShowMMRTrendTitle', 'chart_title', 'MMR OVER 100 MATCHES'),
        ('ShowMMRDailyTitle', 'daily_title', 'BY DAY'),
        ('ShowMMRColumnTime', 'column_time', 'TIME'),
        ('ShowMMRColumnHero', 'column_hero', 'HERO'),
        ('ShowMMRColumnResult', 'column_result', 'RESULT'),
        ('ShowMMRColumnChange', 'column_change', 'MMR ±'),
        ('ShowMMRColumnRating', 'column_rating', 'RATING'),
        ('ShowMMRHeroTitle', 'heroes_title', 'MMR BY HERO'),
        ('ShowMMRStreakTitle', 'streaks_title', 'STREAKS AND RECORDS'),
        ('ShowMMRCurrentStreakTitle', 'current_streak_title', 'Current streak'),
        ('ShowMMRBestWinsTitle', 'best_wins_title', 'Best win streak'),
        ('ShowMMRWorstLossesTitle', 'worst_losses_title', 'Worst loss streak'),
        ('ShowMMRMaximumTitle', 'max_mmr_title', 'Maximum MMR'),
        ('ShowMMRMinimumTitle', 'min_mmr_title', 'Minimum MMR'),
    ):
        element = panel.find(".//*[@id='{}']".format(element_id))
        element.set('text', strings.get(key, fallback))

    panel.set('showmmr_strings', json.dumps({
        key: strings.get(key, fallback) for key, fallback in (
            ('today_date', 'Today, {0}'), ('matches', '{0} matches'), ('matches_count', 'Matches: {0}'),
            ('trend_start', 'Start'),
            ('hero_matches_one', '{0} match'), ('hero_matches_few', '{0} matches'),
            ('hero_matches_many', '{0} matches'), ('heroes_coverage', '{0} of {1}'),
            ('open_match', 'Open match'), ('win', 'Win'),
            ('loss', 'Loss'), ('no_result', '—'), ('no_hero', '—'),
            ('no_matches', 'No recorded matches'),
            ('empty_hint', 'Play a ranked match to see your stats'),
            ('current_wins_one', '{0} win'), ('current_wins_few', '{0} wins'),
            ('current_wins_many', '{0} wins'), ('current_losses_one', '{0} loss'),
            ('current_losses_few', '{0} losses'), ('current_losses_many', '{0} losses'),
            ('no_streak', 'None'),
        )
    }, ensure_ascii=False))

    plot = panel.find(".//*[@id='ShowMMRTrendPlot']")
    # Every segment is declared before every point so that the points are drawn on top.
    for index in range(100):
        XML.SubElement(plot, 'Panel', {
            'id': 'ShowMMRTrendLine{}'.format(index),
            'visible': 'false',
            'style': 'position: 0px 0px 0px; width: 0px; height: 3px; '
                     'transform-origin: 50% 50%; background-color: #D8BE7C;',
        })
    for index in range(101):
        XML.SubElement(plot, 'Panel', {
            'id': 'ShowMMRTrendPoint{}'.format(index),
            'visible': 'false',
            'style': 'position: 0px 0px 0px; width: 8px; height: 8px; '
                     'border-radius: 4px; background-color: #D8BE7C;',
        })
    for label_id, align, color in (
        ('ShowMMRTrendStartLabel', 'left', '#AAB2BE'),
        ('ShowMMRTrendCurrentLabel', 'right', '#D8BE7C'),
    ):
        XML.SubElement(plot, 'Label', {
            'id': label_id,
            'visible': 'false',
            'hittest': 'false',
            'style': 'position: 0px 0px 0px; width: 80px; height: 18px; font-size: 14px; '
                     'font-weight: semi-bold; color: {}; text-align: {};'.format(color, align),
        })
    stats_contents.append(panel)
    profile_tree.write(profile_path, encoding='utf-8')
