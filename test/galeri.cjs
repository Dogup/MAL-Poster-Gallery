// Node.js + playwright-core ve CHROME_PATH ile Chrome for Testing çalıştırır.
// Ağ yanıtları yapaydır. Her koşuda ayrı bir geçici tarayıcı profili kullanılır.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const ext=require('node:path').resolve(__dirname,'..');
const base='https://myanimelist.net/animelist/test_user';
const row=i=>({
  anime_id:i, anime_title:'Yapım '+i, anime_title_eng:'Story '+i, anime_media_type_string:i%2?'TV':'Movie',
  status:i%2?2:6, anime_num_episodes:12,num_watched_episodes:i%2?12:0, anime_score_val:8.3,score:0,
  anime_season:{year:2020},genres:[{name:'Fantasy'}]
});
const first=Array.from({length:300},(_,i)=>row(i+1));
const markup=rows=>'<body data-owner-name="test_user" data-work="anime"><table class="list-table" data-items="'+
  JSON.stringify(rows).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')+'"></table></body>';
async function run(){
  const browser=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,
    channel:'chromium',headless:true,hasTouch:true,viewport:{width:1280,height:800},
    args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
  try {
    const p=await browser.newPage(),errors=[],calls=[];
    p.setDefaultTimeout(4000);
    p.on('pageerror',e=>errors.push(e.message));
    let html=markup(first), api=offset=>({json:offset===0?first:[row(301)]});
    await p.route('**/*',r=>{
      const u=new URL(r.request().url());
      if (u.pathname.endsWith('/load.json')) {
        const offset=Number(u.searchParams.get('offset'));
        calls.push(offset);
        return r.fulfill(api(offset));
      }
      if(r.request().resourceType()==='document') return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
      return r.abort();
    });
    const loc=s=>p.locator(s), click=s=>loc(s).click();
    const count=n=>loc('.count').filter({hasText:n+' anime'}).waitFor({state:'attached'});
    await p.goto(base); await count(301); assert.deepEqual(calls,[300]);
    await loc('.poster').first().focus();
    await p.keyboard.press('Tab');
    assert.equal(await loc('.active h2').textContent(),'Yapım 2');
    await click('#mode');
    await loc('.slide[data-distance="0"]').focus();
    await p.keyboard.press('ArrowRight');
    assert.equal(await loc('.slide:focus').getAttribute('data-distance'),'0');
    await click('#mode');
    await p.keyboard.press('/');
    await loc('.search input').fill('Story 301');
    assert.equal(await loc('.poster').count(),1);
    assert.equal(await loc('.poster').getAttribute('href'),'https://myanimelist.net/anime/301');
    await p.keyboard.press('Escape');
    await click('#options');
    await loc('#type').selectOption('Movie');
    await loc('#genre').selectOption('Fantasy');
    await loc('#sort').selectOption('name');
    await click('#large'); await click('#options');
    assert.equal(await loc('.poster h2').first().textContent(),'Yapım 2');
    await p.getByText('Completed',{exact:true}).first().click();
    assert(await loc('.empty').isVisible());
    await click('.empty button');
    await click('#mal'); assert.equal(await p.evaluate(()=>document.body.inert),false);
    await click('#resume'); assert.equal(await p.evaluate(()=>document.body.inert),true);
    await p.evaluate(()=>{const d=document.createElement('dialog');document.body.append(d);d.showModal();});
    await loc('#app').waitFor({state:'hidden'}); await p.evaluate(()=>document.querySelector('dialog').close());
    await loc('#app').waitFor();
    console.log('OK · gezinme, arama, tür, format, boş sonuç, MAL, modal');
    calls.length=0;html=markup([row(2)]);
    await p.goto(base+'?status=6&order=1');await count(301);
    assert.deepEqual(calls,[0,300]);
    assert.equal(await loc('.tab[aria-pressed=true]').textContent(),'Plan to watch');
    assert.equal(await loc('.poster h2').first().textContent(),'Yapım 2');
    await p.setViewportSize({width:360,height:740});
    await loc('.poster').first().tap();
    assert.equal(await loc('.active h2').textContent(),'Yapım 2');
    assert.equal(p.url(),base+'?status=6&order=1');
    assert(await loc('#scroll').evaluate(el=>el.scrollWidth<=el.clientWidth));
    html=markup(first);api=()=>({status:503,body:'unavailable'});
    await p.goto(base);await loc('#retry').waitFor();
    api=()=>({json:first});await click('#retry');await loc('#retry').waitFor();
    api=()=>({json:[row(301)]});await click('#retry');await count(301);
    html=markup([row(2)]);api=()=>({status:503,body:'unavailable'});
    await p.goto(base+'?status=6');await loc('#retry').waitFor();
    assert.equal(await loc('.poster h2').textContent(),'Yapım 2');
    api=()=>({json:[row(1),row(2)]});await click('#retry');await count(2);
    assert.equal(await loc('.poster').count(),1);
    assert.equal(calls.at(-1),0);
    console.log('OK · durum URL, dokunma, ağ hatası, tekrarlanan sayfa, yeniden deneme');
    html='<div id="list_surround"></div>';api=()=>({json:[row(3)]});
    await p.goto(base);await count(1);
    html=markup([{...row(4),anime_title:'<b>Uzun ad</b>',anime_image_path:'https://cdn.myanimelist.net.example/images/anime/1/1.jpg'}]);
    await p.goto(base);await count(1);
    assert.equal(await loc('.poster h2').textContent(),'<b>Uzun ad</b>');
    assert.equal(await loc('.art').getAttribute('src'),null);
    html=markup([null,row(3)]);
    await p.goto(base);await count(1);assert(await loc('.note').isVisible());
    assert.equal(await loc('#anime-sahne').getAttribute('lang'),'en');
    await click('#options');
    await Promise.all([p.waitForEvent('framenavigated'),loc('#language').selectOption('tr')]);
    await count(1);assert.equal(await loc('.tab[aria-pressed=true]').textContent(),'Tümü');
    await click('#options');
    await Promise.all([p.waitForEvent('framenavigated'),loc('#language').selectOption('en')]);
    await count(1);assert.equal(await loc('.tab[aria-pressed=true]').textContent(),'All');
    html=markup([]);await p.goto(base);await count(0);assert(await loc('.empty').isVisible());
    html='<div>Private</div>';await p.goto(base);assert.equal(await loc('#anime-sahne').count(),0);
    await p.goto(base.replace('/animelist/','/mangalist/'));assert.equal(await loc('#anime-sahne').count(),0);
    assert.deepEqual(errors,[]);
    console.log('OK · klasik şablon, güvenli metin, CDN, boş ve özel liste, kapsam');
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
