"""Mit Python und Playwright ausführen. Optional eine lokale Rezeptdatei angeben."""
from pathlib import Path
import os,json,sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
 p=b.new_page(viewport={'width':390,'height':844})
 p.route('**/*',lambda r:r.fulfill(body='<meta charset=utf-8><div id="app"></div><div id="toast"></div><script src="/ki.js"></script><script src="/varianten.js"></script><script src="/app.js"></script>',content_type='text/html') if r.request.url=='http://localhost/' else r.fulfill(path=root/r.request.url.split('/')[-1]) if r.request.url in ('http://localhost/app.js','http://localhost/ki.js','http://localhost/varianten.js') else r.abort())
 p.goto('http://localhost/')
 result=p.evaluate("""doc=>{
   const cases=[
    ['Tomaten und Brühe hinzufügen und 15–20 Minuten köcheln, bis die Linsen weich sind. Bohnen und Mais unterrühren und erhitzen.', '15–20 Min.'],
    ['Bei mittlerer Hitze aufkochen.', ''],
    ['Auf dem Herd 10 Minuten köcheln lassen.', '10 Min.'],
    ['5–7 Minuten bei schwacher Hitze schmoren.', '5–7 Min.'],
    ['Auf dem Kochfeld bei 120 °C 4 Minuten braten.', '4 Min.'],
    ['Auf dem Herd auf Stufe 3 erhitzen.', ''],
    ['30 Sekunden bei hoher Hitze anbraten.', '30 Sek.'],
    ['Im Backofen bei 180 °C 25 Minuten backen.', 'Backofen'],
    ['In der Pfanne 3 Minuten weiterbraten.', '3 Min.'],
    ['10 Sek./37 °C/Stufe 2', 'Thermomix'],
    ['3 Min./Varoma/Stufe 1', 'Thermomix'],
    ['Auf dem Herd 1½–2 Stunden garen. Oder im Ofen bei 160 °C.', 'Backofen'],
    ['Im Holzbackofen 210 °C oder im Steinbackofen 200 °C backen.', 'Steinbackofen']
   ];
   const steps=cases.map(x=>x[0]);
   view.recipes.probe={id:'probe',name:'Probe',ingredients:[],steps};
   const dom=document.createElement('div');
   dom.innerHTML=vRecipe('probe');
   const lines=[...dom.querySelectorAll('.steplist li')];
   const run=runOf('probe');run.tab='s';
   cases.forEach(([text,expected],i)=>{
     run.cur.s=i;dom.innerHTML=vCook('probe');
     for(const el of [lines[i],dom.querySelector('.kcard')]){
       const hint=el.querySelector('.gar')?.textContent || '';
       if(!el.textContent.includes(text)||hint.includes('Herd')||(!expected && hint)||!hint.includes(expected)) throw Error(text+' / '+hint);
       if(i<9 && i!==7 && el.querySelector('.gardev'))throw Error(text);
     }
   });
   let n=0;
   for(const r of Object.values(doc.recipes)){
     const list=garList(r.steps);
     r.steps.forEach((s,i)=>{if(stepMarks(list[i],s).includes('Herd'))throw Error('Unerwartetes Gerätesymbol');n++});
   }
   return [cases.length,n,store.pending.length];
 }""",json.load(open(sys.argv[1])) if len(sys.argv)>1 else {'recipes':{}})
 assert result[2]==0
 print(result[0],'Fälle in beiden Ansichten,',result[1],'gespeicherte Schritte, keine Schreiboperationen')
