"""Aufruf mit einer lokalen PDF-Datei mit mindestens zwei Seiten und optional weiteren PDFs."""
from pathlib import Path
import os,json,sys
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
 p=b.new_page(viewport={'width':390,'height':844},has_touch=True)
 errors=[]; downloads=[]; fail=False
 p.on('pageerror',lambda e: errors.append(str(e)))
 def route(r):
  url=r.request.url
  if url=='https://content.dropboxapi.com/2/files/download':
   path=json.loads(r.request.headers['dropbox-api-arg'])['path']
   downloads.append(path)
   if fail:return r.fulfill(status=409,body='{}')
   return r.fulfill(path=src,content_type='application/pdf')
  if not url.startswith('http://localhost/'):return r.abort()
  f=ROOT/(url[17:].split('?')[0] or 'index.html')
  if ROOT in f.resolve().parents and f.is_file():return r.fulfill(path=f)
  r.abort()
 p.route('**/*',route)
 p.goto('http://localhost/')
 p.set_default_timeout(6500)
 def act(name):p.locator('[data-act=pdf'+name+']').tap()
 def ready():
  p.wait_for_selector('.pdf-sheet[aria-busy=false] canvas')
  assert p.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
 def select(note):
  p.evaluate("""note=>{
    auth.refresh='test';auth.access='test';auth.exp=Date.now()+60000;
    const path='/rezepte/test/Öl & Kräuter.pdf';
    photoMem.set(path,{url:'https://example.invalid/original',exp:Infinity});
    view.recipes.test={id:'test',name:'Testdokument',kind:note?'notiz':'',pdf:path,steps:[],ingredients:[]};
    location.hash='#/rezept/test';render();
  }""",note)
 src=Path(sys.argv[1]).resolve()
 select(True)
 assert len(downloads)==0
 act('Toggle');ready()
 assert len(downloads)==1 and downloads[0].endswith('Öl & Kräuter.pdf')
 assert p.locator('.pdf-external').get_attribute('href')=='https://example.invalid/original'
 assert p.locator('[data-act=pdfPrev]').is_disabled()
 if os.getenv('PREVIEW'):p.screenshot(path='/tmp/doc67.png')
 act('Next');ready()
 assert p.evaluate('docPreview.page')==2
 act('Plus');ready()
 assert p.evaluate("document.querySelector('.pdf-sheet').scrollWidth>document.querySelector('.pdf-sheet').clientWidth")
 p.evaluate("document.querySelector('.pdf-sheet').scrollTo(80,50);render()")
 ready()
 assert p.evaluate('[docPreview.page,docPreview.zoom]')==[2,150] and len(downloads)==1
 assert p.evaluate("document.querySelector('.pdf-sheet').scrollLeft")==80
 assert p.evaluate("document.querySelector('.pdf-sheet').scrollTop")==50
 act('Fit');ready();act('Prev');ready()
 assert p.evaluate('[docPreview.page,docPreview.zoom]')==[1,100]
 act('Toggle')
 assert p.locator('.pdf-sheet').count()==0
 fail=True;act('Toggle');p.wait_for_selector('[data-act=pdfRetry]')
 fail=False;act('Retry');ready()
 p.evaluate("location.hash='#/';render()")
 assert p.evaluate('docPreview===null')
 select(False)
 for arg in sys.argv[1:]:
  src=Path(arg).resolve()
  act('Toggle');ready()
  assert p.evaluate("document.querySelector('.pdf-sheet canvas').width>=1000")
  act('Toggle')
 assert not errors,errors
 assert p.evaluate('store.pending.length')==0
 print(len(sys.argv)-1,'PDFs. Einblenden, Seiten, Zoom, Aktualisierung, Schließen, Fehler, Neuversuch, Navigation und Schreibschutz OK')
