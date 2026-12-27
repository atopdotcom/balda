"""Verify upgrading the original release preserves existing games and works offline.
Set BALDA_BASELINE_DOCS to the extracted original docs directory.
"""
import os, threading
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(os.environ['BALDA_BASELINE_DOCS']).resolve()
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw): super().__init__(*a,directory=str(root),**kw)
 def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('BALDA_CHROMIUM'),args=['--no-sandbox'])
 ctx=b.new_context(viewport={'width':1024,'height':768},user_agent='iPad Mobile',has_touch=True)
 page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(f'http://127.0.0.1:{server.server_port}/')
 page.wait_for_function("ready && navigator.serviceWorker.controller && $('offline-main-status').textContent.includes('сохранены')")
 old=page.evaluate("BALDA_OFFLINE.version")
 page.locator('[data-size="4"]').click();page.locator('#seed').fill('море');page.locator('#mode').select_option('none');page.evaluate("Math.random=()=>0");page.locator('#start').click();page.locator('#turn-cover').click()
 # Save an existing move through the old app.
 page.evaluate("pending={index:1,letter:'Р'};path=[1,5,4];$('submit').click()")
 record=page.evaluate("({id:g.id,board:g.board,scores:g.scores,moves:g.moves})")
 root=Path(__file__).resolve().parents[1]/'docs'
 page.reload();page.wait_for_function("ready && BALDA_OFFLINE.version!=="+repr(old))
 page.wait_for_function("navigator.serviceWorker.controller && $('offline-main-status').textContent.includes('сохранены')")
 assert page.evaluate("({id:g.id,board:g.board,scores:g.scores,moves:g.moves})")==record
 ctx.set_offline(True);page.reload()
 page.wait_for_function("ready && BALDA_OFFLINE.version!=="+repr(old))
 assert page.evaluate("({id:g.id,board:g.board,scores:g.scores,moves:g.moves})")==record
 page.locator('#turn-cover').click();page.locator('#hint').click();page.wait_for_function("E.hintCount(g,g.turn)===1")
 assert not errors,errors
 print('Original release -> new release -> offline reload: board, scores, history and new hint preserved',flush=True)
 b.close()
server.shutdown()
