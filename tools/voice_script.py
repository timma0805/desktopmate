"""Build "Voice script.xlsx" from characters/*/lines.json.   python tools/voice_script.py"""
import json, os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); out = os.path.join(root, 'Voice script.xlsx')
CHARS = [('mikan', 'Cute', 'D98A2B', 'FFF4E8'), ('reika', 'Sexy', '8E2F48', 'FBEEF1'), ('sayo', 'Quiet', '4A5A8C', 'EEF1F9'), ('nemu', 'Sleepy genius', '3E8FB0', 'EAF6FA')]
CHARS = [c for c in CHARS if os.path.exists(os.path.join(root, 'characters', c[0], 'lines.json'))]
WHEN = {'greet': 'App starts, or you switch to her', 'morning': 'App starts, 05:00-11:59', 'afternoon': 'App starts, 12:00-17:59', 'evening': 'App starts, 18:00-22:59', 'late': 'App starts or idle, 23:00-04:59', 'click': 'You click her', 'pat': 'You stroke her head with the mouse', 'idle': 'She talks by herself now and then', 'walk': 'She starts walking', 'sit': 'She is sitting on a window', 'drag': 'You pick her up', 'droplow': 'You drop her from a low height', 'drophigh': 'You drop her from a high place', 'sleep': 'She falls asleep', 'wake': 'You wake her up', 'special': 'Double-click: her unique interaction', 'alarm': 'The timer you set has ended'}
HEAD = [('No.', 5), ('Audio file name', 17), ('When it plays', 33), ('Japanese (record this)', 62), ('English', 46), ('中文 (廣東話)', 44), ('Emotion', 18), ('Direction for the voice', 36), ('Animation', 13), ('Length guide (s)', 13), ('Status', 12), ('Notes', 24)]
F = 'Arial'; thin = Side(style='thin', color='D9D9D9'); box = Border(left=thin, right=thin, top=thin, bottom=thin)
wb = Workbook(); g = wb.active; g.title = 'Guide'; g.sheet_view.showGridLines = False
def put(ws, ref, v, **k): c = ws[ref]; c.value = v; c.font = Font(name=k.get('font', F), size=k.get('size', 10), bold=k.get('bold', False), color=k.get('color', '222222')); c.alignment = Alignment(wrap_text=True, vertical=k.get('v', 'top'), horizontal=k.get('h')); return c
sheets = []
for cid, kind, dark, light in CHARS:
    cfg = json.load(open(os.path.join(root, 'characters', cid, 'character.json'), encoding='utf8')); L = json.load(open(os.path.join(root, 'characters', cid, 'lines.json'), encoding='utf8'))
    name = cfg['name'].split(' ')[0].split('(')[0].title(); ws = wb.create_sheet(name); sheets.append((ws, name, kind, cfg, len(L), dark)); ws.sheet_view.showGridLines = False; ws.sheet_properties.tabColor = dark
    for i, (h, w) in enumerate(HEAD, 1):
        c = ws.cell(1, i, h); c.font = Font(name=F, size=10, bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor=dark); c.alignment = Alignment(wrap_text=True, vertical='center'); c.border = box; ws.column_dimensions[c.column_letter].width = w
    ws.row_dimensions[1].height = 30; prev, band = None, False
    for r, l in enumerate(L, 2):
        if l['event'] != prev: band = not band; prev = l['event']
        for i, v in enumerate([r - 1, l['id'] + '.mp3', WHEN[l['event']], l['ja'], l['en'], l['zh'], l['emotion'], l['direction'], l.get('motion') or '', round(max(1.2, len(l['ja']) * 0.15), 1), 'To do', ''], 1):
            c = ws.cell(r, i, v); c.font = Font(name='Yu Gothic' if i == 4 else 'Microsoft JhengHei' if i == 6 else F, size=11 if i == 4 else 10, bold=i == 2); c.alignment = Alignment(wrap_text=True, vertical='center', horizontal='center' if i in (1, 10, 11) else None); c.border = box
            if band: c.fill = PatternFill('solid', fgColor=light)
            if i == 10: c.number_format = '0.0'
        wide = max(sum(2 if ord(ch) > 255 else 1 for ch in l['ja']) / 54, len(l['en']) / 44, sum(2 if ord(ch) > 255 else 1 for ch in l['zh']) / 40, len(l['direction']) / 34); ws.row_dimensions[r].height = max(20, 15 * (int(wide) + 1) + 4)
    dv = DataValidation(type='list', formula1='"To do,Recorded,Redo,Final"', allow_blank=True); ws.add_data_validation(dv); dv.add(f'K2:K{len(L) + 1}')
    for v, col in (('Recorded', 'FFF2CC'), ('Final', 'C6E7CE'), ('Redo', 'F8CBAD')): ws.conditional_formatting.add(f'K2:K{len(L) + 1}', FormulaRule(formula=[f'$K2="{v}"'], fill=PatternFill('solid', bgColor=col)))
    ws.freeze_panes = 'E2'; ws.auto_filter.ref = f'A1:L{len(L) + 1}'; ws.page_setup.orientation = 'landscape'; ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 0; ws.sheet_properties.pageSetUpPr.fitToPage = True; ws.print_title_rows = '1:1'
for col, w in zip('ABCDEFGH', (13, 13, 12, 9, 11, 9, 46, 60)): g.column_dimensions[col].width = w
put(g, 'A1', 'Desktop Mate voice script', size=16, bold=True).alignment = Alignment(wrap_text=False); g.row_dimensions[1].height = 26
steps = ['Record or generate the "Japanese (record this)" column, one audio file per line.', 'Name each file exactly as in "Audio file name" (mp3, wav, ogg or m4a all work).', 'Put the files in the folder shown for that character below. The app picks them up when you next choose her or restart, and the mouth follows the sound.', 'You can add files a few at a time. A line without a file shows its subtitle and uses a Windows voice.', 'Only the Status and Notes columns are for you to fill in. "Length guide" is an estimate from the text length (0.15 s per character), not a limit.']
for i, t in enumerate(steps): put(g, f'A{3 + i}', i + 1, h='center'); g.merge_cells(f'B{3 + i}:H{3 + i}'); put(g, f'B{3 + i}', t); g.row_dimensions[3 + i].height = 18
for i, h in enumerate(['Character', 'Type', 'Age', 'Lines', 'Recorded', 'Final', 'Folder for the audio files', 'Voice direction'], 1):
    c = g.cell(9, i, h); c.font = Font(name=F, size=10, bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='444444'); c.border = box; c.alignment = Alignment(vertical='center')
for r, (ws, name, kind, cfg, n, dark) in enumerate(sheets, 10):
    vals = [name, kind, int(cfg['profile']['age']), f"=COUNTA('{name}'!B2:B{n + 1})", f"=COUNTIF('{name}'!K2:K{n + 1},\"Recorded\")+COUNTIF('{name}'!K2:K{n + 1},\"Final\")", f"=COUNTIF('{name}'!K2:K{n + 1},\"Final\")", f'characters\\{cfg["model"]}\\sounds\\', cfg['profile']['voiceDirection']]
    for i, v in enumerate(vals, 1): c = g.cell(r, i, v); c.font = Font(name=F, size=10, bold=i == 1, color=dark if i == 1 else '222222'); c.alignment = Alignment(wrap_text=True, vertical='center', horizontal='center' if i in (3, 4, 5, 6) else None); c.border = box
    g.row_dimensions[r].height = 15 * (len(cfg['profile']['voiceDirection']) // 56 + 1) + 8
wb.save(out); print('saved', out, [(s[1], s[4]) for s in sheets])
