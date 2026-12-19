"""Regenerate Balda wordlists from OpenCorpora."""
import json, re
from pathlib import Path
import pymorphy3

m = pymorphy3.MorphAnalyzer()
lists = {'NOUN': set(), 'ADJF': set(), 'ADVB': set()}
bad = {'Name','Surn','Patr','Geox','Orgn','Trad','Abbr','Erro','Dist','Init'}
for p in m.iter_known_word_parses():
    tag = p.tag
    if tag.POS not in lists or bad & tag.grammemes:
        continue
    if tag.POS == 'NOUN':
        if p.word != p.normal_form or not ('nomn' in tag.grammemes and ('sing' in tag.grammemes or 'Pltm' in tag.grammemes or p.word == 'качели')):
            continue
    elif tag.POS == 'ADJF':
        if not {'nomn','sing'} <= tag.grammemes or not {'masc','femn','neut'} & tag.grammemes:
            continue
    elif p.word != p.normal_form:
        continue
    if re.fullmatch('[а-яё]{2,36}', p.word):
        lists[tag.POS].add(p.word)
root = Path(__file__).resolve().parents[1] / 'docs' / 'dictionaries'
for pos, filename, var in [('NOUN','dictionary.js','BALDA_WORDS'),('ADJF','adjectives.js','BALDA_ADJECTIVES'),('ADVB','adverbs.js','BALDA_ADVERBS')]:
    words = sorted(lists[pos])
    (root / filename).write_text('window.'+var+'='+json.dumps(words,ensure_ascii=False,separators=(',',':'))+';\n', encoding='utf-8')
    print(pos, len(words))
