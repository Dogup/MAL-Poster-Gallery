// Offline Brave/Chromium checks. No MAL account, history or network is used.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const ext=path.resolve(__dirname,'..'),mal='https://myanimelist.net';
const item=(id,status,score,watched,tag='Adventure')=>({
  anime_id:id,anime_title:'Title '+id,status,score,num_watched_episodes:watched,anime_num_episodes:12,
  anime_image_path:'https://cdn.myanimelist.net/images/anime/1/'+id+'.jpg',
  anime_score_val:8,anime_media_type_string:'TV',genres:[{name:'Fantasy'},{name:tag}]
});
const list=[item(11,2,10,12),item(12,4,2,1,'Horror'),item(13,1,8,5),item(14,6,0,0),item(15,4,1,0)];
const card=(id,tag='Adventure',genre='Fantasy',title='Match '+id+' TV')=>
  '<div class="seasonal-anime"><h2><a href="/anime/'+id+'/Show">'+title+'</a></h2>'+
  '<span class="js-score">8.2</span><span class="genre">'+tag+'</span><span class="genre">'+genre+'</span></div>';
const catalog='<div id="content">'+[11,12,13,14,15].map(i=>card(i)).join('')+card(101,'Horror')+card(102)+
  card(103,'School','Romance')+card(104,'Action','Fantasy','Orbit 2nd Season')+card(102)+'</div>';
const home='<div id="myanimelist" style="background:red;height:100vh"><div id="content"><div class="widget-container"><div class="widget seasonal"><ul><li class="btn-anime"><a href="/anime/10/Moon">Moon</a></li></ul></div></div></div></div>';
const header='<div id="headerSmall"><div class="header-profile"><a class="header-profile-link" href="/profile/Reader">Reader</a></div></div>';
(async()=>{
 const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,
   args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try{
  const p=await ctx.newPage(),q=s=>p.locator(s),click=s=>q(s).first().click();
  const errors=[],reads=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5500);
  let guest=false,interrupted=false;
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!==mal)return r.abort();
    if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:(guest?'':header)+home});
    if(u.pathname==='/animelist/Reader/load.json')return r.fulfill({json:list});
    if(u.pathname.startsWith('/anime/genre/')){
      reads.push(u.pathname+u.search);
      const n=Number(u.searchParams.get('page'))||1;
      if(u.pathname.endsWith('/Fantasy')){
        if(n===2&&!interrupted){interrupted=true;return r.fulfill({status:503,body:''});}
        const pager='<div class="pagination"><a class="current" href="?page='+n+'">Current</a>'+
          (n===1?'<a href="?page=2">Next</a>':'')+'<a href="https://example.org/?page=8">Ignore</a></div>';
        const extra=n===2?card(105,'Horror')+card(102):card(106).replace('8.2','9.8')+card(107,'Horror');
        const total='<div class="js-btn-sort-order selected"><input name="genre[]"><p>Fantasy (250)</p></div>';
        const source=n===1?catalog:'<div id="content">'+extra+'</div>';
        return r.fulfill({contentType:'text/html',body:source.replace('id="content">','id="content">'+total+pager)});
      }
      return r.fulfill({contentType:'text/html',body:'<h1>Unknown</h1>'});
    }
    return r.abort();
  });
  await p.addInitScript(()=>{
    localStorage.setItem('mpg.intro','random');
    const frames=window.beforeIntro=[];
    function tick(){
      const root=document.getElementById('anime-sahne')?.shadowRoot;
      const cover=root?.querySelector('.intro-screen');
      if(cover){
        frames.push(getComputedStyle(cover).opacity==='1'?'intro':'leak');
        if(!cover.hasAttribute('data-preparing'))return;
      }else if(document.getElementById('mpg-starting')||root?.querySelector('.intro-wait,.intro-hold'))frames.push('loading');
      else if(document.getElementById('myanimelist'))frames.push('leak');
      if(frames.length<450)requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
  await p.goto(mal+'/');await q('.intro-screen:not([data-preparing])').waitFor();
  await p.waitForTimeout(90);
  const frames=await p.evaluate(()=>beforeIntro);
  assert(frames.includes('intro')&&!frames.includes('leak'));
  await p.keyboard.press('Escape');
  await click('#customize');await click('.sky-picker summary');
  await click('[data-air-choice="silk"]');await click('[data-air-choice="stars"]');
  assert(await q('.sky-picker[open]').count());
  await click('.portal-prefs .section-head h2');assert.equal(await q('.sky-picker[open]').count(),0);
  await click('.sky-picker summary');await click('#prefs-close');await click('#customize');
  assert.equal(await q('.sky-picker[open]').count(),0);await click('#prefs-close');
  console.log('OK · opaque opening and motion picker dismissal');
  const select=q('#pick-genre'),ids=()=>q('.genre-results .shelf-link').evaluateAll(es=>es.map(e=>+e.pathname.split('/')[2]));
  await q('.genre-head .profile-tabs').waitFor();
  assert.deepEqual(reads,[]);
  await select.selectOption('Fantasy');
  await q('.genre-results a[href$="/anime/102"]').waitFor();
  await click('.genre-pause');await p.waitForTimeout(1100);assert.equal(reads.length,1);
  await click('.genre-pause');await q('.genre-retry').waitFor();
  const out=await ids();assert.deepEqual(out.slice().sort((a,b)=>a-b),[14,101,102]);
  assert(out.indexOf(102)<out.indexOf(101));
  await click('.genre-retry');await q('.genre-pause').waitFor();
  await q('.genre-pause').waitFor({state:'hidden'});
  assert(!await q('.genre-retry').isVisible());
  assert((await ids()).includes(106));
  await select.selectOption('Adventure');assert.deepEqual(await ids(),[106,14,102]);
  assert.deepEqual(reads,['/anime/genre/10/Fantasy','/anime/genre/10/Fantasy?page=2',
    '/anime/genre/10/Fantasy?page=2','/anime/genre/10/Fantasy?page=3']);
  await click('.genre-head .profile-tabs button:last-child');assert.deepEqual((await ids()).sort((a,b)=>a-b),[11,13]);
  await click('[aria-label="Remove Adventure"]');assert.deepEqual((await ids()).sort((a,b)=>a-b),[11,12,13]);
  await click('.genre-head .profile-tabs button:first-child');assert.equal((await ids()).length,6);
  assert.equal(reads.length,4);
  console.log('OK · exact genre, score affinity, watch evidence, deduplication, local plans and cache');
  console.log('OK · pause, retry, moving last page, all selected genres, stable IDs and last-page scoring');
  await click('[aria-label="Remove Fantasy"]');
  await select.selectOption('Drama');await q('.genre-retry').waitFor();assert.deepEqual(await ids(),[]);
  await click('[aria-label="Remove Drama"]');
  await select.selectOption('Fantasy');await p.setViewportSize({width:320,height:740});
  assert(await q('.genre-picks').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  guest=true;await p.reload();await q('.intro-screen').waitFor();await p.keyboard.press('Escape');
  await select.selectOption('Fantasy');await q('.genre-results .shelf-link').first().waitFor();
  assert(!await q('.genre-head .profile-tabs').isVisible());
  await click('#customize');await click('#auto-list');await click('#auto-list');await click('#prefs-close');
  assert(await q('[aria-label="Remove Fantasy"]').isVisible());assert(await select.isVisible());
  await q('.genre-pause').waitFor({state:'hidden'});assert.equal(reads.length,5);
  assert((await ids()).includes(106));
  await p.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('mpg-public-genres');
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction('pages','readwrite'),store=tx.objectStore('pages');
      const key='/anime/genre/10/Fantasy',first=store.get(key);
      first.onsuccess=()=>store.put(first.result,key+'?page=2');
      tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);
    };
  }));
  await p.reload();await q('.intro-screen').waitFor();await p.keyboard.press('Escape');
  await select.selectOption('Fantasy');await q('.genre-results a[href$="/anime/106"]').waitFor();
  assert.equal(reads.length,6);assert.equal(reads.at(-1),'/anime/genre/10/Fantasy?page=2');
  assert.deepEqual(errors,[]);
  console.log('OK · catalog failure, mobile fit, guest behavior and watchlist opt-out');
 }finally{await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
