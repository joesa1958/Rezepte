const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(__dirname + '/../app.js','utf8');
const parse = Function(source.slice(source.indexOf('const QS_RE'),source.indexOf('/* PDF lesen'))+';return parseRecipeText')();
const a = parse(`WOHNMOBIL / CAMPERKÜCHE
Suppe
2 Portionen | 30 Minuten | 1 Topf
Zutaten
1 Stück Porree
200 ml Wasser
Zubereitung
1. Erst den Porree mit
Wasser kochen. Dann
salzen.
2. Servieren.
Nährwerte pro Portion
120 kcal | Eiweiß 3,5 g | 2 g Fett | 19 g Kohlenhydrate | 6 g Ballaststoffe
Quelle: https://example.org/a
Tipp: Heiß servieren.`);
assert.equal(a.name,'Suppe');
assert.equal(a.serves,2);
assert.deepEqual(a.times,{gesamt:30});
assert.deepEqual(a.ingredients,['1 Stück Porree','200 ml Wasser']);
assert.deepEqual(a.steps,['Erst den Porree mit Wasser kochen. Dann salzen.','Servieren.']);
assert.deepEqual(a.nutrition.port,{kcal:120,e:3.5,f:2,kh:19,b:6});
assert.deepEqual(a.links,['https://example.org/a']);
assert.match(a.notes,/Tipp/);
const b = parse(`Salat
Portionen:
1
Arbeitszeit: 15 Min.
Garzeit: 1 Std. 10 Min.
Zutaten
50 g
Gurke
Zubereitung:
Schritt 1: Waschen.
5 ml Öl
Schritt 2: Mischen.
Nährwerte je 100 g je Portion
Energie 50 kcal 100 kcal
Fett 2,5 g 5 g
Ballaststoffe 1 g 2 g`);
assert.deepEqual(b.times,{arbeit:15,garen:70});
assert.equal(b.serves,1);
assert.deepEqual(b.nutrition,{g100:{kcal:50,f:2.5,b:1},port:{kcal:100,f:5,b:2}});
assert.deepEqual(b.ingredients,['50 g Gurke','5 ml Öl']);
assert.deepEqual(b.steps,['Waschen.','Mischen.']);
const c=parse('Brei\n2–4 Portionen | 10–20 Minuten\nZutaten\n1 Apfel\nZubereitung\nReiben.\nNährwerte\n120 kcal');
assert.ok(!c.serves && !c.times && !c.nutrition);
assert.equal(parse('Heilfasten mit Leinsamenschleim\nErster Fastentag\nZutaten\nWasser').kind,'notiz');
assert.equal(parse('Brei\n1 Portion | 5 Minuten Kochzeit').times.garen,5);
assert.deepEqual(parse('Test\nNährwerte pro 100 g\n110 kcal\nNährwerte pro Portion\n220 kcal').nutrition,{g100:{kcal:110},port:{kcal:220}});
console.log('Importvarianten OK');
