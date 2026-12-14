"""python tests/web.py /Pfad/zum/privaten/rezepte-Ordner [--db rezepte.json]"""
import argparse,base64,hashlib,json,os,re
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
arg=argparse.ArgumentParser()
arg.add_argument("pdfs",type=Path)
arg.add_argument("--db",type=Path)
args=arg.parse_args()
def sha(data):
    return hashlib.sha256(data).hexdigest()
expected=json.loads((ROOT/'tests/pdf-checks.json').read_text())
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    def route(r):
        url=r.request.url.split('?')[0]
        if not url.startswith('http://localhost/'):return r.abort()
        f=ROOT/(url[17:] or 'index.html')
        if f.is_file() and ROOT in f.resolve().parents:return r.fulfill(path=f)
        r.abort()
    page.route("**/*",route)
    page.goto("http://localhost/")
    for path in args.pdfs.rglob('*.pdf'):
        data=path.read_bytes()
        digest=sha(data)
        if digest not in expected:continue
        parsed=page.evaluate("""async s=>{
          const file=new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))]);
          const result=await readPdf(file);
          return parseRecipeText(result.text);
        }""",base64.b64encode(data).decode())
        assert not any(re.search('kcal|Portionen|Quelle:|https://',l) for l in parsed['steps']+parsed['ingredients'])
        signature=sha(json.dumps(parsed,sort_keys=True,ensure_ascii=False).encode())
        assert expected.pop(digest)==signature,path.name
    assert not expected, f'{len(expected)} PDF-Dateien fehlen'
    print('25 PDF-Dateien mit PDF.js geprüft')
    page.evaluate("""async ()=>{
      await importRecipe({text:'Testbrot\\n2 Portionen | 20 Minuten\\nZutaten\\n100 g Mehl\\nZubereitung\\nBacken.\\nNährwerte je Portion\\n160 kcal | 5 g Eiweiß'});
      const op=JSON.parse(localStorage.getItem('rezepte.pending')).at(-1);
      if(op.patch.nutrition.port.kcal!==160 || op.patch.times.gesamt!==20) throw Error('Speicherung');
      await fillRecipe(op.id,{text:'Testbrot\\nZutaten\\n100 g Mehl\\nZubereitung\\nBacken.\\nNährwerte je Portion\\n170 kcal | 3 g Fett'});
      const n=view.recipes[op.id].nutrition.port;
      if(n.kcal!==160||n.f!==3) throw Error('Ergänzung');
      auth.refresh='test';auth.access='test';auth.exp=Date.now()+60000;
      let calls=0;let sent;
      const base={v:1,cats:[],recipes:{x:{id:'x',name:'A',steps:[],ingredients:[]}}};
      store.base=clone(base);store.rev='a';store.pending=[];
      commit({t:'setRecipe',id:'x',patch:{nutrition:{port:n}}},true);
      window.fetch=async (url,options)=>{
        if(url.endsWith('/download'))return new Response(JSON.stringify(base),{headers:{'Dropbox-API-Result':'{"rev":"b"}'}});
        if(!url.endsWith('/upload'))throw Error('Netzwerk');
        const arg=JSON.parse(options.headers['Dropbox-API-Arg']);
        if(!arg.strict_conflict || arg.mode.update!==(calls?'b':'a'))throw Error('Revision');
        if(!calls++){if(base.recipes.x.name==='A')base.recipes.x.name='B';return new Response('',{status:409})}
        sent=JSON.parse(await options.body.text());
        return new Response('{"rev":"c"}')
      };
      await sync();
      if(sent.recipes.x.name!=='B'||sent.recipes.x.nutrition.port.f!==3||store.pending.length)throw Error('Abgleich');
      store.rev='a';calls=0;base.recipes.x.name='C';
      commit({t:'setRecipe',id:'x',patch:{name:'D'}},true);
      await sync();
      if(store.status!=='err'||calls!==1||!store.pending.length)throw Error('Konflikt');
      clearTimeout(syncTimer);
    }""")
    print('Import, lokale Speicherung, Ergänzung, simulierte Dropbox-Konflikte OK')
    if args.db:
        doc=json.loads(args.db.read_text())
        page.evaluate("""d=>{store.base=d;store.pending=[];view=computeView();
          Object.values(d.recipes).forEach(r=>photoMem.set(r.photo,{url:'',exp:Infinity}))}""",doc)
        for rec in doc['recipes'].values():
            if not rec.get('pdf') or not (args.pdfs/rec['pdf'].split('/rezepte/')[-1]).exists():continue
            for suffix in ['','/bearbeiten']:
                out=page.evaluate("""([id,suffix])=>{location.hash='#/rezept/'+id+suffix;render();
                    return [document.body.scrollWidth,document.body.innerText,!!document.querySelector('[data-nut]')]}""",[rec['id'],suffix])
                assert out[0]<=390,(rec['name'],out[0])
                if any('b' in (rec.get('nutrition') or {}).get(k,{}) for k in ('port','g100')):
                    assert out[2] if suffix else 'Ballaststoffe' in out[1]
        print('Ansicht und Bearbeitungsformular geprüft')
    assert not errors,errors
