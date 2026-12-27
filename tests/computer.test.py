"""Browser integration tests for human/computer play and offline restoration."""
import os, threading
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(Path(__file__).resolve().parents[1]/'docs')))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('BALDA_CHROMIUM'),args=['--no-sandbox'])
 for width,height in [(768,1024),(1024,768),(390,844)]:
  ctx=b.new_context(viewport={'width':width,'height':height},has_touch=True,is_mobile=width<800,user_agent='Mozilla/5.0 (iPad; CPU OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1')
  page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(url);page.wait_for_function("!$('start').disabled")
  page.locator('#computer').check();assert page.locator('#p2').is_disabled()
  for option in ['#adjectives','#adverbs']:
   page.locator(option).check();assert page.locator('#computer').is_disabled() and not page.locator('#computer').is_checked()
   page.locator(option).uncheck();assert page.locator('#computer').is_enabled()
   page.locator('#computer').check()
  page.locator('[data-size="4"]').click();page.locator('#seed').fill('море');page.locator('#mode').select_option('none')
  page.evaluate("Math.random=()=>0.9")
  page.locator('#start').click()
  page.wait_for_function("g?.moves.length===1 && g.turn===0 && g.waiting")
  assert page.evaluate("g.moves[0].player===1 && g.moves[0].type==='word' && wordKnown(g.moves[0].word,g.yo,g)")
  page.locator('#turn-cover').click();page.locator('#hint').click()
  page.wait_for_function("E.hintCount(g,0)===1 && !searchJob")
  assert page.locator('#hint').is_enabled() and page.locator('#submit').is_enabled()
  page.locator('#hint').click();page.wait_for_function("E.hintCount(g,0)===2 && !searchJob")
  assert 'Подсказки: 2' in page.locator('#player0').inner_text()
  assert page.evaluate("!E.validate(g,pending,path) && wordKnown(E.word(g,pending,path),g.yo,g)")
  hint=page.evaluate("({pending,path})")
  page.wait_for_function("navigator.serviceWorker.controller && $('offline-main-status').textContent.includes('сохранены')",timeout=45000)
  page.evaluate("saveDraft()")
  ctx.set_offline(True);page.reload()
  page.wait_for_function("ready && g?.waiting && E.hintCount(g,0)===2")
  assert page.evaluate("({pending,path})")==hint
  page.locator('#turn-cover').click();assert page.locator('#hint').is_enabled()
  page.locator('#submit').click()
  page.wait_for_function("g.moves.length===3 && g.turn===0 && g.waiting",timeout=15000)
  assert page.evaluate("g.moves.every(m=>m.type==='word'&&wordKnown(m.word,g.yo,g))")
  assert page.evaluate("g.scores.reduce((a,b)=>a+b)===g.moves.reduce((a,m)=>a+m.points,0)")
  page.locator('#turn-cover').click()
  page.locator('#end-game').click();page.locator('#modal-yes').click()
  page.wait_for_function("g.status==='done' && store.history.some(x=>x.id===g.id)")
  assert page.locator('#result').is_visible()
  assert page.evaluate("E.hintCount(store.history.find(x=>x.id===g.id),0)===2")
  page.locator('#result-new').click();assert page.locator('#setup').is_visible()
  assert not errors,errors
  print(f'{width}x{height}: options, bot first, hint, offline reload, bot responds offline, scoring and saved result passed',flush=True)
  ctx.close()
 # A two-human game preserves independent hint allowances and cancellation.
 ctx=b.new_context(viewport={'width':768,'height':1024},has_touch=True,is_mobile=True,user_agent='iPad Mobile')
 page=ctx.new_page();page.goto(url);page.wait_for_function("ready")
 page.locator('[data-size="4"]').click();page.locator('#seed').fill('море');page.evaluate("Math.random=()=>0");page.locator('#mode').select_option('none');page.locator('#start').click();page.locator('#turn-cover').click()
 page.locator('#hint').click();page.wait_for_function("E.hintCount(g,0)===1");page.locator('#submit').click();page.locator('#turn-cover').click();assert page.locator('#hint').is_enabled()
 page.locator('#hint').click();page.wait_for_function("E.hintCount(g,1)===1")
 page.locator('#cancel').click();assert page.locator('#hint').is_enabled()
 print('Two human players: independent hint counters and cancellation passed',flush=True)
 ctx.close()
 # Slow and failed workers must not leave a stale move, consume a hint, or freeze a timed game.
 ctx=b.new_context(viewport={'width':768,'height':1024},has_touch=True,is_mobile=True,user_agent='iPad Mobile')
 page=ctx.new_page();page.goto(url);page.wait_for_function("ready")
 page.locator('[data-size="4"]').click();page.locator('#seed').fill('море');page.locator('#mode').select_option('none');page.evaluate("Math.random=()=>0");page.locator('#start').click();page.locator('#turn-cover').click()
 page.evaluate("""()=>{window.RealWorker=Worker;window.Worker=class{
   postMessage(){setTimeout(()=>this.onmessage({data:{move:null}}),1200)}
   terminate(){}
 }}""")
 page.locator('#hint').click();page.locator('#cancel').click()
 page.wait_for_timeout(1300);assert page.evaluate("!searchJob && !g.hints?.[0] && g.moves.length===0")
 page.locator('#hint').click();page.evaluate("view('history')");page.wait_for_timeout(1300)
 assert page.evaluate("g.waiting && !searchJob && !g.hints?.[0]")
 page.evaluate("view('play')");page.locator('#turn-cover').click()
 page.evaluate("""()=>{window.Worker=class{postMessage(){setTimeout(()=>this.onerror(),10)}terminate(){}}}""")
 page.locator('#hint').click();page.wait_for_function("!searchJob && $('message').textContent.includes('не удался')")
 assert page.locator('#hint').is_enabled()
 page.evaluate("()=>{window.Worker=window.RealWorker}")
 page.locator('#hint').click();page.wait_for_function("E.hintCount(g,0)===1")
 print('Delayed/cancelled worker and worker failure recovery passed',flush=True)
 ctx.close();b.close()

server.shutdown()
