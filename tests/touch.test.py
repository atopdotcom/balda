"""Run with Python Playwright and Chromium installed (BALDA_CHROMIUM is optional)."""
import os
import threading
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright

class QuietHandler(SimpleHTTPRequestHandler):
 def log_message(self, *args):
  pass

server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(Path(__file__).resolve().parents[1] / 'docs')))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/' 
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('BALDA_CHROMIUM'),args=['--no-sandbox'])
 for width,height in [(768,1024),(1024,768),(390,844),(1280,720)]:
  ctx=b.new_context(viewport={'width':width,'height':height},has_touch=True,is_mobile=width<800,user_agent='Mozilla/5.0 (iPad; CPU OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1')
  page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(url);page.wait_for_function("!document.querySelector('#start').disabled")
  page.locator('[data-size="4"]').click();page.locator('#seed').fill('море');page.locator('#mode').select_option('none');page.locator('#start').click();page.locator('#turn-cover').click()
  cdp=ctx.new_cdp_session(page)
  def state(): return page.evaluate("({pending,path,waiting:g.waiting,moves:g.moves.map(m=>m.word),board:g.board.slice(),keys:!$('keyboard').classList.contains('hidden')})")
  def cell(i): return page.locator(f'#board [data-i="{i}"]')
  def coords(loc):
   r=loc.bounding_box();return {'x':round(r['x']+r['width']/2),'y':round(r['y']+r['height']/2)}
  def swipe(indices, dwell=0, cancel=False):
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[coords(cell(indices[0]))]})
   if dwell:page.wait_for_timeout(dwell)
   assert not state()['keys'],state()
   for i in indices[1:]:
    cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[coords(cell(i))]})
    assert not state()['keys'],state()
   cdp.send('Input.dispatchTouchEvent',{'type':'touchCancel' if cancel else 'touchEnd','touchPoints':[]})
  def letter(l): 
   loc=page.locator(f'#keyboard [data-letter="{l}"]');pt=coords(loc);page.touchscreen.tap(pt['x'],pt['y'])
  def fresh(): page.evaluate("g=E.make({...g,mode:'none'},'море');reset();E.start(g);renderGame();saveDraft()")
  swipe([1],400);assert state()['keys'],state()
  # keyboard remains completely within viewport
  rect=page.locator('#keyboard').bounding_box();key=page.locator('[data-letter="А"]').bounding_box()
  assert rect['x']>=-1 and rect['x']+rect['width']<=width+1 and rect['y']>=-1 and rect['y']+rect['height']<=height+1,(width,height,rect,key)
  letter('Р');assert state()['pending']=={'index':1,'letter':'Р'} and not state()['moves'] and not state()['keys'],state()
  # tapping the new letter erases; another tap opens keyboard.
  swipe([1]);assert state()['pending'] is None and not state()['keys'],state()
  swipe([1]);letter('Р')
  swipe([1,5,4]);assert state()['moves']==['РОМ'] and state()['waiting'],state()
  fresh();swipe([1]);letter('Р');swipe([4,5,1]);assert state()['moves']==['МОР'],state()
  fresh();swipe([1,5,4]);assert state()['keys'] and state()['path']==[1,5,4],state();letter('Р');assert state()['moves']==['РОМ'],state()
  fresh();swipe([1,5],cancel=True);assert not state()['keys'] and not state()['path'] and state()['pending'] is None,state()
  swipe([15]);assert not state()['keys'] and not state()['pending'],state()
  fresh();swipe([4,5,1]);assert state()['keys'] and state()['path']==[4,5,1],state();letter('Р');assert state()['moves']==['МОР'],state()
  fresh();swipe([1]);letter('Р');swipe([4,5,6]);assert state()['pending']=={'index':1,'letter':'Р'} and not state()['moves'] and not state()['path'],state()
  swipe([1,5],cancel=True);assert state()['pending']=={'index':1,'letter':'Р'} and not state()['moves'] and not state()['path'],state()
  swipe([1,5,1]);assert state()['pending']=={'index':1,'letter':'Р'} and not state()['moves'],state()
  swipe([2]);letter('Щ');assert state()['pending']=={'index':2,'letter':'Щ'},state()
  swipe([4,5,2]);assert page.locator('#bad-word').inner_text()=='МОЩ' and page.locator('#invalid-word').is_visible(),state()
  page.wait_for_timeout(650);assert not page.locator('#invalid-word').is_visible() and not state()['moves'],state()
  assert not errors,errors
  print(f'{width}x{height}: touch placement, erase, both trace directions, trace-first, cancel, invalid word; key {key["width"]:.0f}px; pass',flush=True)
  ctx.close()
 b.close()

server.shutdown()
