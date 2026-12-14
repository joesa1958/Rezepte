"""Mit Python und Playwright im Browser prüfen. Keine echten Kontodaten nötig."""
from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
 p=b.new_page(viewport={'width':390,'height':844})
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('console',lambda msg:errors.append(msg.text) if 'attribute d:' in msg.text else None)
 def route(r):
  if not r.request.url.startswith('http://localhost/'):return r.abort()
  f=ROOT/(r.request.url[17:].split('?')[0] or 'index.html')
  if ROOT in f.resolve().parents and f.is_file():return r.fulfill(path=f)
  r.abort()
 p.route('**/*',route)
 p.goto('http://localhost/')
 p.evaluate("""()=>{
 auth.refresh='test';scheduleSync=()=>{};
 store.base={v:1,recipes:{},cats:[{id:'a',name:'WoMo Camperküche',color:'rosa'},{id:'b',name:'Schonkost & Aufbaukost',color:'grau',icon:'brot'},{id:'c',name:'Brot',icon:'brot',color:'gelb'}]};
 view=computeView();render();
 }""")
 assert p.evaluate('view.cats.map(symName)')==['wohnmobil','schonkost','brot']
 assert p.evaluate('Object.keys(KAT_SYMBOLE).length')==60
 assert p.evaluate('new Set(SYMBOL_GRUPPEN.flatMap(x=>x[1])).size')==60
 assert p.evaluate("store.pending.length")==0
 if os.getenv('PREVIEW'):p.screenshot(path='/tmp/home66.png')
 p.locator('[aria-label="Kategorien bearbeiten"]').click()
 p.locator('[data-act=catPick][data-c=a]').click()
 assert p.locator('.pickicon.on').get_attribute('data-i')=='wohnmobil'
 for i in range(6):
  p.locator(f'[data-act=catGroup][data-i="{i}"]').click()
  assert p.locator('.pickicon').count()==10
  assert p.evaluate("[...document.querySelectorAll('.pickicon svg')].every(e=>e.getBBox().width>0 && e.getBBox().height>0)")
  if os.getenv('PREVIEW'):p.locator('.catpicker').screenshot(path=f'/tmp/gr{i}.png')
 for width in [320,375,390,430]:
  p.set_viewport_size({'width':width,'height':844})
  assert p.evaluate('document.documentElement.scrollWidth')<=width
  assert p.evaluate("[...document.querySelectorAll('.pickicon')].every(e=>e.clientWidth>=44)")
 p.locator('[data-i=brezel]').click()
 p.locator('.pickcolors button').first.click()
 assert p.evaluate("cat('a').icon")== 'brezel'
 p.locator('[data-act=catPick][data-c=b]').click()
 assert p.locator('.pickicon.on').get_attribute('data-i')=='schonkost'
 p.get_by_role('button',name='Backen',exact=True).click()
 p.locator('[data-i=brot]').click()
 assert p.evaluate("symName(cat('b'))")=='brot'
 assert p.evaluate("JSON.parse(localStorage.getItem('rezepte.pending')).at(-1).patch.icon")=='brot'
 p.locator('.pickhead button').click()
 assert p.locator('.catpicker').count()==0
 p.evaluate("auth.refresh=null")
 p.reload()
 assert p.evaluate("view.cats.map(symName)")==['brezel','brot','brot']
 assert not errors,errors
 print('60 Symbole, 6 Gruppen, 4 Breiten, Auswahl, Farbe, Speicherung und Neuladen OK')
