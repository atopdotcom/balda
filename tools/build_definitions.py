"""Create the full Russian Wiktionary word/definition dictionary, without game filtering.
Usage: python tools/build_definitions.py raw-wiktextract-data.jsonl.gz
Source and data license: docs/dictionaries/definitions/LICENSE.txt.
"""
import collections, gzip, json, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]/'docs'/'dictionaries'/'definitions'
SHARDS=64
def normalize(word):
    return word.strip().lower().replace('\u0301','').replace('\u0300','')
def fold(word):
    return normalize(word).replace('ё','е')
def shard(word):
    h=2166136261
    for c in fold(word):
        h=((h^ord(c))*16777619)&0xffffffff
    return h%SHARDS
entries=[collections.defaultdict(dict) for _ in range(SHARDS)]
articles=collections.Counter()
def add(key, lemma, pos, meanings):
    if not key:return
    bucket=entries[shard(key)][key].setdefault((lemma,pos),[])
    bucket.extend(m for m in meanings if m not in bucket)
with gzip.open(sys.argv[1],'rt',encoding='utf8') as stream:
    for line in stream:
        x=json.loads(line)
        if x.get('lang_code')!='ru':continue
        lemma=x.get('word','');key=normalize(lemma);pos=x.get('pos','unknown')
        if not key:continue
        articles[pos]+=1
        meanings=[]
        for sense in x.get('senses',[]):
            for gloss in sense.get('glosses',[]):
                gloss=' '.join(gloss.split())
                if gloss and gloss not in meanings:meanings.append(gloss)
            if not sense.get('glosses'):
                for form in sense.get('form_of',[]):
                    if form.get('word'):
                        gloss='Форма слова '+form['word']
                        if gloss not in meanings:meanings.append(gloss)
        add(key,lemma,pos,meanings)
        # Add aliases needed to find adjective definitions via their singular genders.
        # All actual Wiktionary article words, including other inflections, remain above.
        if pos=='adj':
            for form in x.get('forms',[]):
                tags=set(form.get('tags',[]))
                if {'singular','nominative'}<=tags and tags&{'masculine','feminine','neuter'}:
                    add(normalize(form['form']),lemma,pos,meanings)
ROOT.mkdir(parents=True,exist_ok=True)
count=defined=0;files=[]
for i,bucket in enumerate(entries):
    data={key:[[lemma,pos,*meanings] for (lemma,pos),meanings in groups.items()] for key,groups in sorted(bucket.items())}
    count+=len(data);defined+=sum(any(len(g)>2 for g in groups) for groups in data.values())
    name=f'{i:02d}.json.gz';files.append(name)
    (ROOT/name).write_bytes(gzip.compress(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode(),compresslevel=6,mtime=0))
manifest={'formatVersion':1,'language':'ru','source':'Russian Wiktionary','snapshot':'2026-12-02','license':'CC BY-SA 4.0','shardCount':SHARDS,'entries':count,'entriesWithDefinitions':defined,'sourceArticles':sum(articles.values()),'partsOfSpeech':dict(sorted(articles.items())),'files':files}
(ROOT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(json.dumps(manifest,ensure_ascii=False));print('compressed bytes',sum((ROOT/name).stat().st_size for name in files))
