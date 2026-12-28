"""Run with Python + defusedxml. Tests the actual Minify settings hook in a temp folder."""
import importlib.util
import json
from pathlib import Path
import re
import sys
import tempfile
from types import ModuleType, SimpleNamespace
import xml.etree.ElementTree as ET

mod = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as temporary:
    core = ModuleType('core')
    core.base = SimpleNamespace(build_dir=temporary)
    sys.modules['core'] = core
    sys.modules['conditions'] = SimpleNamespace(workshop_installed=True)
    target = Path(temporary) / 'panorama/layout/popups/popup_settings_reborn.xml'
    target.parent.mkdir(parents=True)
    target.write_text(
        '<root><scripts><include src="s2r://panorama/scripts/show_mmr_settings.vjs_c" />'
        '</scripts><PopupSettingsRebornSettingsBody><Panel id="AutoAcceptSection" />'
        '<Panel id="ShowMMRSettingsSection"><ToggleButton id="ShowMMRNet100" /></Panel>'
        '</PopupSettingsRebornSettingsBody></root>'
    )
    profile = Path(temporary) / 'panorama/layout/dashboard_page_profile_hero_stats.xml'
    profile.parent.mkdir(parents=True, exist_ok=True)
    profile.write_text(
        '<root><DOTAProfileHeroStatsPage><Panel id="MMRContainer" />'
        '<Panel class="TabGroupContainer"><TabButton id="MatchHistoryTabButton" />'
        '<TabButton id="HeroStatsTabButton" /><TabButton id="TeammatesTabButton" /></Panel>'
        '<Panel id="StatsContents"><Panel id="RecentGamesTable" /></Panel>'
        '</DOTAProfileHeroStatsPage></root>'
    )
    spec = importlib.util.spec_from_file_location('settings_hook', mod / 'script_after_decompile.py')
    hook = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(hook)
    hook.main()
    hook.main()
    root = ET.parse(target).getroot()
    assert len(root.findall('.//*[@id="ShowMMRSettingsSection"]')) == 1
    assert root.find('.//*[@id="AutoAcceptSection"]') is not None
    assert len(root.findall('scripts/include')) == 1
    assert root.find('.//*[@id="ShowMMRShow"]') is not None
    assert root.find('.//*[@id="ShowMMRResetStats"]') is not None
    assert root.find('.//*[@id="ShowMMRResetStatsLabel"]').get('text') == 'Reset statistics'
    assert root.find('.//*[@id="ShowMMRNet100"]') is None
    section = root.find('.//*[@id="ShowMMRSettingsSection"]')
    assert 'showmmr_strings' not in section.attrib and not any('showmmr_key' in e.attrib for e in section.iter())
    profile_root = ET.parse(profile).getroot()
    profile_page = profile_root.find('.//DOTAProfileHeroStatsPage')
    assert profile_page.find('.//*[@id="ShowMMR100Summary"]') is None
    assert len(profile_page.findall('.//*[@id="ShowMMRTabButton"]')) == 1
    assert len(profile_page.findall('.//*[@id="ShowMMRTabContent"]')) == 1
    button = profile_page.find('.//*[@id="ShowMMRTabButton"]')
    assert button.get('group') == 'stats_tabs'
    assert button.get('onactivate') == 'ShowMMR_ProfileOpenTab()'
    assert button.find('Label').get('text') == 'MMR'
    tab_group = profile_page.find(".//*[@id='ShowMMRTabButton']/..")
    assert tab_group is not None
    assert tab_group.get('style').count('margin-left: 40px') == 1
    assert {node.get('id') for node in tab_group.findall('TabButton')} == {
        'MatchHistoryTabButton', 'HeroStatsTabButton', 'TeammatesTabButton', 'ShowMMRTabButton'
    }
    panel = profile_page.find('.//*[@id="ShowMMRTabContent"]')
    assert panel.get('visible') == 'false'
    assert 'background-color: transparent' in panel.get('style')
    assert 'font-family: Radiance' in panel.get('style')
    assert len(panel.findall(".//*[@id='ShowMMRCard0']")) == 1
    assert len(panel.findall(".//*[@id='ShowMMRCard4']")) == 1
    assert panel.find(".//*[@id='ShowMMRNet']") is not None
    assert panel.find(".//*[@id='ShowMMRGained']") is not None
    assert panel.find(".//*[@id='ShowMMRLost']") is not None
    assert panel.find(".//*[@id='ShowMMRRecord']") is not None
    assert panel.find(".//*[@id='ShowMMRToday']") is not None
    assert panel.find(".//*[@id='ShowMMRTrendPlot']").find(".//*[@id='ShowMMRTrendPoint99']") is not None
    assert panel.find(".//*[@id='ShowMMRTrendPlot']").find(".//*[@id='ShowMMRTrendPoint100']") is not None
    assert panel.find(".//*[@id='ShowMMRTrendPlot']").find(".//*[@id='ShowMMRTrendLine99']") is not None
    assert panel.find(".//*[@id='ShowMMRTrendPlot']").find(".//*[@id='ShowMMRTrendEndValue']") is None
    card_title_style = panel.find(".//*[@id='ShowMMRNetTitle']").get('style')
    assert 'font-size: 13.2px' in card_title_style
    assert 'letter-spacing: 0.6px' in card_title_style
    assert '#8C98A6' in card_title_style
    assert 'height: 17px' in card_title_style
    card_value_style = panel.find(".//*[@id='ShowMMRNet']").get('style')
    assert 'font-size: 24px' in card_value_style
    assert 'font-weight: bold' in card_value_style
    assert 'padding-top: 4px' in card_value_style
    card_style = panel.find(".//*[@id='ShowMMRCard0']").get('style')
    assert 'padding: 10px 12px 9px 12px' in card_style
    assert 'background-color: #11151B' in card_style
    assert 'border' not in card_style
    for title_id in ('ShowMMRTrendTitle', 'ShowMMRDailyTitle', 'ShowMMRStreakTitle'):
        title_style = panel.find(".//*[@id='{}']".format(title_id)).get('style')
        assert 'font-size: 13px' in title_style
        assert 'letter-spacing: 1.6px' in title_style
        assert '#96A4B4' in title_style
    assert 'background-color: #181E26' in panel.find(
        ".//*[@id='ShowMMRCurrentStreakTitle']/..").get('style')
    assert panel.find(".//*[@id='ShowMMRTrendLegend']") is None
    assert panel.find(".//*[@id='ShowMMRTrendAxis']") is None
    plot_ids = [child.get('id') for child in panel.find(".//*[@id='ShowMMRTrendPlot']")]
    assert plot_ids[:2] == ['ShowMMRTrendFill', 'ShowMMRTrendDash']
    assert plot_ids.index('ShowMMRTrendLine99') < plot_ids.index('ShowMMRTrendPoint0')
    assert 'height: 3px' in panel.find(".//*[@id='ShowMMRTrendLine0']").get('style')
    for column, text in (('Time', 'TIME'), ('Hero', 'HERO'), ('Result', 'RESULT'),
                         ('Change', 'MMR ±'), ('Rating', 'RATING')):
        assert panel.find(".//*[@id='ShowMMRColumn{}']".format(column)).get('text') == text
    assert panel.find(".//*[@id='ShowMMRHeroTitle']").get('text') == 'MMR BY HERO'
    hero_scroll_style = panel.find(".//*[@id='ShowMMRHeroScroll']").get('style')
    assert 'overflow: clip' in hero_scroll_style
    assert 'height: 104px' in hero_scroll_style
    assert 'margin-top: 2px' in hero_scroll_style
    assert 'margin-top: 6px' in panel.find(".//*[@id='ShowMMRHeroCard']").get('style')
    side = panel.find(".//*[@id='ShowMMRSide']")
    assert [child.get('id') for child in side] == ['ShowMMRStreakCard', 'ShowMMRHeroCard']
    assert 'height: fill-parent-flow(1)' in side[1].get('style'), 'the right column ends level with the day list'
    assert panel.find(".//*[@id='ShowMMRTrendStartLabel']").get('visible') == 'false'
    assert panel.find(".//*[@id='ShowMMRTrendCurrentLabel']").get('visible') == 'false'
    assert 'text-align: left' in panel.find(".//*[@id='ShowMMRTrendStartLabel']").get('style')
    assert 'text-align: right' in panel.find(".//*[@id='ShowMMRTrendCurrentLabel']").get('style')
    assert '#D8BE7C' in panel.find(".//*[@id='ShowMMRTrendCurrentLabel']").get('style')
    assert panel.find(".//*[@id='ShowMMRTrendMinTitle']") is None
    assert panel.find(".//*[@id='ShowMMRTrendMin']") is None
    assert panel.find(".//*[@id='ShowMMRTrendMax']") is None
    assert panel.find(".//*[@id='ShowMMRTrendCurrent']") is None
    lower_style = panel.find(".//*[@id='ShowMMRLower']").get('style')
    daily_style = panel.find(".//*[@id='ShowMMRDailyCard']").get('style')
    streak_style = panel.find(".//*[@id='ShowMMRStreakCard']").get('style')
    assert 'height: fill-parent-flow(1)' in lower_style
    assert 'width: fill-parent-flow(1)' in daily_style and 'height: 100%' in daily_style
    assert 'height: fit-children' in streak_style
    daily_scroll_style = panel.find(".//*[@id='ShowMMRDailyScroll']").get('style')
    assert 'height: fill-parent-flow(1)' in daily_scroll_style
    assert 'overflow: squish scroll' in daily_scroll_style
    assert panel.find(".//*[@id='ShowMMRCurrentStreak']") is not None
    assert 'text-align: right' in panel.find(".//*[@id='ShowMMRCurrentStreak']").get('style')
    assert 'text-align: center' in panel.find(".//*[@id='ShowMMRNetTitle']").get('style')
    assert 'text-align: center' in panel.find(".//*[@id='ShowMMRNet']").get('style')
    assert profile_page.find('.//*[@id="MMRContainer"]//*[@id="ShowMMRTabContent"]') is None
    default_strings = json.loads(panel.get('showmmr_strings'))
    assert default_strings['today_date'] == 'Today, {0}'
    assert default_strings['trend_start'] == 'Start'
    assert default_strings['empty_hint'] == 'Play a ranked match to see your stats'
    assert len(profile_root.findall('.//*[@id="ShowMMRTabButton"]')) == 1

    # Translations follow Minify's output language (latam shares Spanish).
    core.config = SimpleNamespace(get=lambda key: 'latam' if key == 'output_locale' else None)
    target.write_text('<root><PopupSettingsRebornSettingsBody /></root>')
    profile.write_text(
        '<root><DOTAProfileHeroStatsPage><Panel class="TabGroupContainer">'
        '<TabButton id="MatchHistoryTabButton" /><TabButton id="HeroStatsTabButton" />'
        '<TabButton id="TeammatesTabButton" /></Panel>'
        '<Panel id="StatsContents"><Panel id="RecentGamesTable" /></Panel>'
        '</DOTAProfileHeroStatsPage></root>'
    )
    hook.main()
    section = ET.parse(target).getroot().find('.//*[@id="ShowMMRSettingsSection"]')
    assert section.find('.//*[@id="ShowMMRAuto"]').get('text').startswith('Registrar resultados')
    assert section.find('.//*[@id="ShowMMRResetStatsLabel"]').get('text') == 'Restablecer estadísticas'
    assert json.loads(section.get('showmmr_strings'))['reset_stats_confirm'] == 'Confirmar restablecimiento'
    assert section.find('.//*[@id="ShowMMRNet100"]') is None
    assert json.loads(section.get('showmmr_strings'))['idle'] == 'inactivo'
    profile_page = ET.parse(profile).getroot().find('.//DOTAProfileHeroStatsPage')
    assert profile_page.find('.//*[@id="ShowMMRTabButton"]/Label').get('text') == 'MMR'
    panel = profile_page.find('.//*[@id="ShowMMRTabContent"]')
    assert panel.find('.//*[@id="ShowMMRTrendTitle"]').get('text') == 'MMR DE LAS ÚLTIMAS 100 PARTIDAS'
    assert panel.find('.//*[@id="ShowMMRDailyTitle"]').get('text') == 'POR DÍA'
    profile_strings = json.loads(panel.get('showmmr_strings'))
    assert profile_strings['current_wins_one'] == '{0} victoria'
    assert profile_strings['open_match'] == 'Abrir partida'
    assert profile_strings['trend_start'] == 'Inicio'
    assert panel.find('.//*[@id="ShowMMRColumnHero"]').get('text') == 'HÉROE'
    assert panel.find('.//*[@id="ShowMMRHeroTitle"]').get('text') == 'MMR POR HÉROE'
    assert profile_strings['hero_matches_one'] == '{0} partida'
    assert profile_strings['empty_hint'] == 'Juega una partida clasificatoria para ver tus estadísticas'

    # Other Minify output languages translate the MMR tab and settings as well.
    empty_settings = '<root><PopupSettingsRebornSettingsBody /></root>'
    empty_profile = (
        '<root><DOTAProfileHeroStatsPage><Panel class="TabGroupContainer">'
        '<TabButton id="MatchHistoryTabButton" /><TabButton id="HeroStatsTabButton" />'
        '<TabButton id="TeammatesTabButton" /></Panel>'
        '<Panel id="StatsContents"><Panel id="RecentGamesTable" /></Panel>'
        '</DOTAProfileHeroStatsPage></root>'
    )
    for code, expected in (
        ('german', ('MMR ÜBER 100 SPIELE', 'NACH TAG', 'HELD', 'MMR NACH HELD',
                    'MMR in Spielergebnissen anzeigen')),
        ('japanese', ('直近100試合のMMR', '日別', 'ヒーロー', 'ヒーロー別MMR',
                      '試合結果にMMRを表示')),
        ('koreana', ('최근 100경기 MMR', '날짜별', '영웅', '영웅별 MMR',
                     '경기 결과에 MMR 표시')),
        ('tchinese', ('最近 100 場 MMR', '按日期', '英雄', '各英雄 MMR',
                      '在對戰結果中顯示 MMR')),
        ('thai', ('MMR ใน 100 แมตช์ล่าสุด', 'ตามวัน', 'ฮีโร่', 'MMR ตามฮีโร่',
                  'แสดง MMR ในผลการแข่งขัน')),
        ('vietnamese', ('MMR TRONG 100 TRẬN', 'THEO NGÀY', 'ANH HÙNG', 'MMR THEO ANH HÙNG',
                        'Hiển thị MMR trong kết quả trận đấu')),
        ('ukrainian', ('MMR ЗА 100 МАТЧІВ', 'ПО ДНЯХ', 'ГЕРОЙ', 'MMR ЗА ГЕРОЯМИ',
                       'Показувати MMR у результатах матчів')),
    ):
        core.config = SimpleNamespace(get=lambda key, code=code: code if key == 'output_locale' else None)
        target.write_text(empty_settings, encoding='utf-8')
        profile.write_text(empty_profile, encoding='utf-8')
        hook.main()
        section = ET.parse(target).getroot().find('.//*[@id="ShowMMRSettingsSection"]')
        assert section.find('.//*[@id="ShowMMRShow"]').get('text') == expected[4], code
        profile_page = ET.parse(profile).getroot().find('.//DOTAProfileHeroStatsPage')
        panel = profile_page.find('.//*[@id="ShowMMRTabContent"]')
        assert panel.find('.//*[@id="ShowMMRTrendTitle"]').get('text') == expected[0], code
        assert panel.find('.//*[@id="ShowMMRDailyTitle"]').get('text') == expected[1], code
        assert panel.find('.//*[@id="ShowMMRColumnHero"]').get('text') == expected[2], code
        assert panel.find('.//*[@id="ShowMMRHeroTitle"]').get('text') == expected[3], code

profile_manifest = json.loads((mod / 'xml.json').read_text(encoding='utf-8'))
profile_scripts = {
    entry.get('src') for entry in
    profile_manifest['panorama/layout/dashboard_page_profile_hero_stats.xml']
    if entry.get('action') == 'add_script'
}
assert 's2r://panorama/scripts/show_mmr_profile_nav.vjs_c' in profile_scripts
assert 's2r://panorama/scripts/show_mmr_profile_days.vjs_c' in profile_scripts
assert 's2r://panorama/scripts/show_mmr_profile_tab.vjs_c' in profile_scripts

# Every language covers every tagged label and every settings string, with the same placeholders.
strings = json.loads((mod / 'resources/strings.json').read_text(encoding='utf-8'))
script = (mod / 'files_uncompiled/panorama/scripts/show_mmr_settings.js').read_text(encoding='utf-8')
english = dict(re.findall(r'(\w+): "([^"]*)"', script.split('var ShowMMR_SettingsStrings = {')[1].split('\n};')[0]))
english.update(dict.fromkeys(re.findall(r'showmmr_key="(\w+)"', (mod / 'resources/menu.xml').read_text()), ''))
english.update({
    'profile_tab': 'MMR',
    'net_title': 'TOTAL FOR 100 MATCHES',
    'gained_title': 'GAINED',
    'lost_title': 'LOST',
    'record_title': 'WINS / LOSSES',
    'today_title': 'TODAY',
    'chart_title': 'MMR OVER 100 MATCHES',
    'minimum': 'Min',
    'maximum': 'Max',
    'current': 'Current',
    'daily_title': 'BY DAY',
    'column_time': 'TIME', 'column_hero': 'HERO', 'column_result': 'RESULT',
    'column_change': 'MMR ±', 'column_rating': 'RATING', 'heroes_title': 'MMR BY HERO',
    'hero_matches_one': '{0} match', 'hero_matches_few': '{0} matches',
    'hero_matches_many': '{0} matches', 'heroes_coverage': '{0} of {1}',
    'streaks_title': 'STREAKS AND RECORDS',
    'current_streak_title': 'Current streak',
    'best_wins_title': 'Best win streak',
    'worst_losses_title': 'Worst loss streak',
    'max_mmr_title': 'Maximum MMR',
    'min_mmr_title': 'Minimum MMR',
    'today_date': 'Today, {0}',
    'matches': '{0} matches',
    'matches_count': 'Matches: {0}',
    'trend_older': 'Older',
    'trend_newer': 'Newer',
    'trend_start': 'Start',
    'win': 'Win',
    'loss': 'Loss',
    'no_result': '—',
    'no_hero': '—',
    'no_matches': 'No recorded matches',
    'empty_hint': 'Play a ranked match to see your stats',
    'open_match': 'Open match',
    'current_wins_one': '{0} win',
    'current_wins_few': '{0} wins',
    'current_wins_many': '{0} wins',
    'current_losses_one': '{0} loss',
    'current_losses_few': '{0} losses',
    'current_losses_many': '{0} losses',
    'no_streak': 'None',
})
dota_languages = {
    'brazilian', 'bulgarian', 'czech', 'danish', 'dutch', 'english', 'finnish', 'french',
    'german', 'greek', 'hungarian', 'italian', 'japanese', 'koreana', 'latam', 'norwegian',
    'polish', 'portuguese', 'romanian', 'russian', 'schinese', 'spanish', 'swedish',
    'tchinese', 'thai', 'turkish', 'ukrainian', 'vietnamese',
}
# English uses the script fallbacks; latam and portuguese share Spanish and Brazilian.
assert set(strings) == dota_languages - {'english', 'latam', 'portuguese'}, set(strings) ^ dota_languages
for lang, table in strings.items():
    assert set(table) == set(english), (lang, set(table) ^ set(english))
    for key, text in table.items():
        assert text.strip(), (lang, key)
        assert sorted(re.findall(r'\{\d\}', text)) == sorted(re.findall(r'\{\d\}', english[key])), (lang, key)
print('Settings injection checks passed; existing mod section preserved; translations complete')
