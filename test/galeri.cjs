// Run with Node.js, playwright-core and CHROME_PATH pointing to Chrome for Testing.
// All list data is synthetic. Every run uses a fresh, temporary browser profile.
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
  const fs=require('node:fs'),path=require('node:path');
  const filename='MAL-Poster-Gallery';
  const manifest=JSON.parse(fs.readFileSync(path.join(ext,'manifest.json'),'utf8'));
  assert.equal(manifest.manifest_version,3);
  assert.deepEqual(manifest.background,{service_worker:'toolbar.js'});
  const version=manifest.version;
  const header=fs.readFileSync(path.join(ext,filename+'.meta.js'),'utf8');
  const gallery=fs.readFileSync(path.join(ext,filename+'.user.js'),'utf8');
  assert(gallery.startsWith(header) && header.trim().endsWith('// ==/UserScript=='));
  assert.equal(header.match(/@version\s+(\S+)/)[1],version);
  for (const [key,kind] of [['updateURL','meta'],['downloadURL','user']]) {
    const url=header.split('@'+key)[1].split('\n')[0].trim();
    assert.equal(url,'https://raw.githubusercontent.com/Dogup/MAL-Poster-Gallery/main/'+filename+'.'+kind+'.js');
  }
  const browser=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,
    channel:'chromium',headless:true,hasTouch:true,viewport:{width:1280,height:800},
    args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
  try {
    const p=await browser.newPage(),errors=[],calls=[];
    p.setDefaultTimeout(4000);
    p.on('pageerror',e=>errors.push(e.message));
    let html=markup(first), api=offset=>({json:offset===0?first:[row(301)]});
    await p.route('**/*',async r=>{
      const u=new URL(r.request().url());
      if(u.hostname==='cdn.myanimelist.net') return r.fulfill({contentType:'image/png',body:fs.readFileSync(path.join(ext,'icons/mask-128.png'))});
      if (u.pathname.endsWith('/load.json')) {
        const offset=Number(u.searchParams.get('offset'));
        calls.push(offset);
        return r.fulfill(await api(offset));
      }
      if(r.request().resourceType()==='document') return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
      return r.abort();
    });
    // Exercise a slow toolbar redirect, then the native cookie handoff at paint time.
    {
      const test=await browser.newPage();
      const host='https://myanimelist.net';
      const shell='<div id="myanimelist">Original content</div>';
      await test.route('**/*',r=>r.fulfill({contentType:'text/html',body:r.request().url()===host+'/?mpg=profile'?shell:shell+markup([row(2)])}));
      const nativeVisible=()=>test.evaluate(()=>{const s=getComputedStyle(document.querySelector('#myanimelist'));return s.visibility==='visible' && +s.opacity>0;});
      await test.goto(host+'/?mpg=profile');
      assert.equal(await nativeVisible(),false,'toolbar should not show the intermediate homepage');
      await test.evaluate(()=>document.querySelector('#myanimelist').innerHTML='<form id="loginForm"><input type="password"></form>');
      assert(await nativeVisible(),'never cover login or challenge controls');
      await test.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<a class="header-profile-link" href="/profile/Viewer">Me</a>'));
      await test.waitForURL(host+'/profile/Viewer');
      assert.equal(await nativeVisible(),true,'unsupported profile must remain visible');
      await test.goto(base);await test.locator('.poster').first().waitFor();
      await test.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div id="qc-cmp2-main"><div role="dialog"><button>Consent</button></div></div>'));
      await test.locator('#app').waitFor({state:'hidden'});
      assert.equal(await nativeVisible(),false,'no original list behind consent');
      await test.getByRole('button',{name:'Consent'}).click();
      const first=await test.evaluate(()=>new Promise(resolve=>{
        requestAnimationFrame(()=>{document.querySelector('#qc-cmp2-main').remove();
          requestAnimationFrame(()=>resolve(document.elementFromPoint(100,150)?.id));});
      }));
      assert.equal(first,'anime-sahne');
      await test.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div id="qc-cmp2-main"><div role="dialog">Consent</div></div>'));
      await test.locator('#app').waitFor({state:'hidden'});
      await test.locator('#qc-cmp2-main').evaluate(el=>el.style.visibility='hidden');
      await test.locator('#app').waitFor({state:'visible',timeout:1500});
      await test.locator('#mal').click();assert(await nativeVisible());
      await test.goto(host+'/?mpg=profile');
      assert.equal(await nativeVisible(),false);
      await test.locator('#myanimelist').waitFor({state:'visible',timeout:7500});
      await test.close();
      console.log('OK · toolbar transition, usable consent, first frame after dismissal and native fallback');
    }
    const loc=s=>p.locator(s), click=s=>loc(s).click();
    const count=n=>loc('.count').filter({hasText:n+' anime'}).waitFor({state:'attached'});
    {
      // The list owner in the page is NOT the visitor. Never fetch a second list on page load.
      const friend=[9,10,8,9,6,8,9,10,7,9,9,8,8,9,0].map((score,i)=>({
        ...row(i+1),score,status:2,num_watched_episodes:12
      }));
      const mine=[8,6,8,7,7,0].map((score,i)=>({...row(i+1),score,status:2}));
      const second=[
        {...row(7),status:6,num_watched_episodes:0,score:4},
        {...row(10),status:4,num_watched_episodes:0},
        {...row(11),status:3,num_watched_episodes:0},
        {...row(12),status:1,num_watched_episodes:0},
        {...row(14),status:1,num_watched_episodes:3,score:0}
      ];
      const remote=[...mine,...Array.from({length:294},(_,i)=>row(100+i)),...second];
      const requests=[];
      let result=n=>({json:remote.slice(n,n+300)});
      const endpoint='https://myanimelist.net/animelist/Reader/load.json*';
      await p.route(endpoint,async route=>{
        const u=new URL(route.request().url());
        assert.equal(u.searchParams.get('status'),'7');
        const n=+u.searchParams.get('offset');
        requests.push(n);
        await route.fulfill(await result(n));
      });
      let header='<a class="header-profile-link" href="/profile/Reader"></a>';
      await p.route('https://myanimelist.net/',r=>r.fulfill({contentType:'text/html',body:header}));
      html=markup(friend);
      await p.goto(base);await count(15);
      assert.deepEqual(requests,[]);
      await click('#compare');
      await loc('#duet').waitFor();
      assert.deepEqual(requests,[0,300]);
      const group=async (name,ids)=>{
        await click('#duet [data-group="'+name+'"]');
        assert.deepEqual(await loc('.tile').evaluateAll(nodes=>nodes.map(n=>+n.dataset.id)),ids);
      };
      assert.equal(await loc('#affinity').textContent(),'60%');
      assert.equal(await loc('.tile').count(),7);
      await group('gaps',[2,4,1,5]);
      assert.match(await loc('.pair').first().textContent(),/6.*4.*10/);
      await click('#mode');assert.match(await loc('#caption .pair').textContent(),/6.*4.*10/);
      await click('#mode'); await group('loved',[1,3]);
      await group('picks',[8,7,13]);
      assert.match(await loc('.pair').nth(1).textContent(),/Plan to watch/);
      assert.doesNotMatch(await loc('.pair').nth(1).textContent(),/Δ/);
      await click('#options');await loc('#sort').selectOption('native');
      assert.deepEqual(await loc('.tile').evaluateAll(nodes=>nodes.map(n=>+n.dataset.id)),[7,8,13]);
      await click('#options');
      await click('#saved');await click('#return');
      assert.equal(await loc('.pair').count(),3);
      await click('#return');assert.equal(await loc('.tile').count(),15);
      html=markup(friend.map((r,i)=>i===5?{...r,score:11}:r));
      await p.goto(base);await count(15);
      result=()=>({json:mine.map((r,i)=>i===4?{...r,score:11}:r)});
      await click('#compare');await loc('#duet').waitFor();
      assert.equal(await loc('#affinity').textContent(),'—');
      assert.match(await loc('#duet-detail').textContent(),/4 titles/);
      assert.equal(await loc('.tile[data-id="6"] .personal').count(),0);
      await loc('.tile:first-child .poster').hover();
      await click('.tile:first-child .similar');
      await click('#related-back');
      assert.equal(await loc('.pair').count(),6);
      await p.keyboard.press('Escape');await loc('#duet').waitFor({state:'hidden'});
      header='<a class="header-profile-link" href="/profile/TEST_user"></a>';
      await click('#compare');
      await p.getByText(/This is your list/).waitFor();
      await click('#compare-cancel');
      header='<a href="/profile/Reader">Not the session menu</a>';
      await click('#compare');await loc('#reader').waitFor();
      const last=requests.length;
      await loc('#reader').fill('../Reader');await click('#compare-run');
      assert.equal(requests.length,last);
      await loc('#reader').fill('Reader');
      for (const bad of [{status:403,body:''},{json:[]},{json:[{anime_id:1}]}]) {
        result=()=>bad;await click('#compare-run');await loc('#reader').waitFor();
        assert.match(await loc('#compare-message').textContent(),/full list/);
        assert(await loc('#duet').isHidden());
      }
      result=n=>n?{status:503,body:''}:{json:remote.slice(0,300)};
      await click('#compare-run');await loc('#reader').waitFor();
      assert(await loc('#duet').isHidden());
      assert.deepEqual(requests.slice(-2),[0,300]);
      let release;
      const delayed=new Promise(resolve=>{release=resolve;});
      result=()=>delayed;
      await Promise.all([p.waitForRequest(endpoint),click('#compare-run')]);
      await p.keyboard.press('Escape');release({json:mine});
      await click('#saved');await click('#return');
      assert(await loc('#duet').isHidden() && await loc('#compare-form').isHidden());
      console.log('OK · too few ratings, invalid score, self, manual name, blocked, partial and cancelled comparison');
      await p.unroute('https://myanimelist.net/');
      await p.unroute(endpoint);
      console.log('OK · two complete lists, score agreement, gaps, watch evidence, plans and return');
    }
    html=markup(first);
    await p.goto(base); await count(301); assert.deepEqual(calls,[300]);
    assert.equal(await loc('#sort').inputValue(),'score');
    assert.equal(await loc('#language').inputValue(),'en');
    assert.equal(await loc('.tab[aria-pressed=true]').textContent(),'All');
    assert.equal(await loc('#mpg-starting').count(),0);
    await loc('.poster').first().focus();
    await p.keyboard.press('Tab');
    assert(await loc('.tile .like').first().evaluate(el=>el.matches(':focus')));
    await p.keyboard.press('Tab');
    assert(await loc('.tile .similar').first().evaluate(el=>el.matches(':focus')));
    await p.keyboard.press('Tab');
    assert.equal(await loc('.active h2').textContent(),'Story 2');
    await click('#mode');
    await loc('.slide[data-distance="0"]').focus();
    await p.keyboard.press('ArrowRight');
    assert.equal(await loc('.slide:focus').getAttribute('data-distance'),'0');
    await click('#mode');
    await p.keyboard.press('/');
    await loc('.search input').fill('Yapım 301');
    assert.equal(await loc('.poster').count(),1);
    assert.equal(await loc('.poster').getAttribute('href'),'https://myanimelist.net/anime/301');
    await p.keyboard.press('Escape');
    await click('#options');
    await loc('#type').selectOption('Movie');
    await loc('#genre').selectOption('Fantasy');
    await loc('#sort').selectOption('name');
    await click('#large'); await click('#options');
    assert.equal(await loc('.poster h2').first().textContent(),'Story 2');
    await p.getByText('Completed',{exact:true}).first().click();
    assert(await loc('.empty').isVisible());
    await click('.empty button');
    await click('#mal'); assert.equal(await p.evaluate(()=>document.body.inert),false);
    await click('#resume'); assert.equal(await p.evaluate(()=>document.body.inert),true);
    await p.evaluate(()=>{const d=document.createElement('dialog');document.body.append(d);d.showModal();});
    await loc('#app').waitFor({state:'hidden'}); await p.evaluate(()=>document.querySelector('dialog').close());
    await loc('#app').waitFor();
    console.log('OK · navigation, search, filters, empty state, native view, modal');
    calls.length=0;html=markup([row(2)]);
    await p.goto(base+'?status=6&order=1');await count(301);
    assert.deepEqual(calls,[0,300]);
    assert.equal(await loc('.tab[aria-pressed=true]').textContent(),'Plan to watch');
    assert.equal(await loc('.poster h2').first().textContent(),'Story 2');
    await p.setViewportSize({width:360,height:740});
    await loc('.poster').first().tap();
    assert.equal(await loc('.active h2').textContent(),'Story 2');
    assert.equal(p.url(),base+'?status=6&order=1');
    assert(await loc('#scroll').evaluate(el=>el.scrollWidth<=el.clientWidth));
    html=markup(first);api=()=>({status:503,body:'unavailable'});
    await p.goto(base);await loc('#retry').waitFor();
    api=()=>({json:first});await click('#retry');await loc('#retry').waitFor();
    api=()=>({json:[row(301)]});await click('#retry');await count(301);
    html=markup([row(2)]);api=()=>({status:503,body:'unavailable'});
    await p.goto(base+'?status=6');await loc('#retry').waitFor();
    assert.equal(await loc('.poster h2').textContent(),'Story 2');
    api=()=>({json:[row(1),row(2)]});await click('#retry');await count(2);
    assert.equal(await loc('.poster').count(),1);
    assert.equal(calls.at(-1),0);
    console.log('OK · status URL, touch, network failure, duplicate page, retry');
    html='<div id="list_surround"></div>';api=()=>({json:[row(3)]});
    await p.goto(base);await count(1);
    html=markup([{...row(4),anime_title_eng:'',anime_title:'<b>Uzun ad</b>',anime_image_path:'https://cdn.myanimelist.net.example/images/anime/1/1.jpg'}]);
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
    html='<div>Private</div>';await p.goto(base);
    assert.equal(await loc('#mpg-starting').count(),0);assert.equal(await loc('#anime-sahne').count(),0);
    await p.goto(base.replace('/animelist/','/mangalist/'));assert.equal(await loc('#anime-sahne').count(),0);
    // Only a real root profile gets the poster view. No second list is fetched.
    {
      const profile='https://myanimelist.net/profile/test_user';
      const before=calls.length;
      html='<div id="content"><div class="content-container">'+
        '<div class="container-left"><div class="user-profile"><div class="user-image"><img data-src="https://cdn.myanimelist.net/images/userimages/1.jpg"></div>'+
        '<div class="user-button"><a href="/animelist/test_user">Anime List</a><a href="/mangalist/test_user">Manga List</a></div></div></div>'+
        '<div class="container-right"><div class="stats anime"><div class="stat-score"><div>Days: 0.7</div><div>Mean Score: 9.00</div></div>'+
        '<ul class="stats-status"><li><a href="/animelist/test_user?status=2">Completed</a><span>2</span></li></ul>'+
        '<ul class="stats-data"><li><span>Total Entries</span><span>2</span></li></ul></div>'+
        '<div id="anime_favorites"><ul class="fav-slide"><li class="btn-fav" title="A &lt;b&gt;story"><a href="/anime/31/Story"><img data-src="https://cdn.myanimelist.net/r/140x220/images/anime/1/31.jpg"></a></li>'+
        '<li class="btn-fav"><a href="https://example.org/anime/45"><img></a></li></ul></div></div></div></div>';
      await p.goto(profile);await loc('.profile-view').waitFor();
      assert.equal(await loc('.profile-view h1').textContent(),'test_user');
      assert.equal(await loc('.collection-strip a').count(),1);
      assert.equal(await loc('.collection-strip a').first().getAttribute('aria-label'),'A <b>story');
      assert.equal(await loc('.status-jump').first().getAttribute('href'),base+'?status=2');
      assert.equal(await loc('#open-anime').getAttribute('href'),base);
      assert.equal(calls.length,before);
      await p.setViewportSize({width:320,height:700});
      assert(await loc('#scroll').evaluate(el=>el.scrollWidth<=el.clientWidth));
      await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>document.body.inert),false);
      await click('#resume');await loc('.profile-view').waitFor();
      for (const suffix of ['/statistics','/favorites','#lastcomment','?show=comments']) {
        await p.goto('about:blank');await p.goto(profile+suffix);
        assert.equal(await loc('#anime-sahne').count(),0);
      }
      html='<p>Restricted</p>';await p.goto(profile);
      assert.equal(await loc('#anime-sahne').count(),0);
      await p.setViewportSize({width:1280,height:800});
      console.log('OK · profile, native return, title escaping, status links, narrow viewport and profile scope');
    }
    // The toolbar must route to the signed-in user rather than the page owner.
    const worker=browser.serviceWorkers()[0] || await browser.waitForEvent('serviceworker');
    const launch=async body=>{
      const target=await worker.evaluate(()=>{
        let url;
        const create=chrome.tabs.create;
        try {
          chrome.tabs.create=opts=>{url=opts.url;};
          if(chrome.tabs.create===create) throw new Error('Could not intercept test tab');
          chrome.action.onClicked.dispatch({});
        } finally {chrome.tabs.create=create;}
        return url;
      });
      assert.equal(target,'https://myanimelist.net/?mpg=profile');
      const tab=await browser.newPage();
      await tab.route('**/*',r=>r.fulfill({contentType:'text/html',body:r.request().url()===target?body:'<p>destination</p>'}));
      await tab.goto(target,{waitUntil:'commit'});
      return tab;
    };
    const mine=await launch('<a href="/profile/Wrong">Wrong person</a><div class="header-profile"><a class="header-profile-link" href="/profile/Visitor">Visitor</a></div>');
    await mine.waitForURL('https://myanimelist.net/profile/Visitor',{timeout:4000});
    await mine.close();
    const login=await launch('<a id="malLogin" href="/login.php">Sign in</a>');
    await login.waitForURL('**/login.php?from=*',{timeout:4000});
    assert.equal(new URL(login.url()).searchParams.get('from'),'/?mpg=profile');
    await login.close();

    console.log('OK · toolbar account and signed-out login');

    await p.setViewportSize({width:1280,height:800});
    html=markup([{...row(31),anime_image_path:'https://cdn.myanimelist.net/images/anime/1/31.jpg',anime_title_eng:'',score:9,anime_total_members:12345,anime_title:'Demo One',tags:'never saved'},row(32)]);
    await p.goto(base);await count(2);
    const card=loc('.poster').first();
    await p.emulateMedia({reducedMotion:'no-preference'});
    await loc('.rune').first().waitFor();
    const ambient=()=>loc('.ambient').evaluate(el=>[getComputedStyle(el).backgroundImage,el.querySelectorAll('img,[style*="url("]').length]);
    const initialSky=await ambient();
    const rune=loc('.drift').nth(2),pos=await rune.boundingBox();
    await p.mouse.move(pos.x+pos.width/2+12,pos.y+pos.height/2+5);
    await p.waitForFunction(()=>document.querySelector('#anime-sahne').shadowRoot.querySelectorAll('.rune')[2].style.transform.includes('translate3d'));
    assert(await loc('.rune').count()<=80);
    const extraCovers=[];
    p.on('request',r=>{if(r.url().includes('cdn.myanimelist.net')) extraCovers.push(r.url())});
    await card.hover({position:{x:60,y:80}});
    await loc('.active .sheen').waitFor();
    assert.equal(await loc('.active .laurel').count(),1);
    assert.equal(await loc('.active .rating .orbit').count(),1);
    assert.equal(await loc('.active .fill').evaluate(el=>getComputedStyle(el).animationName),'catchUp');
    assert.equal(await loc('.active .fill').evaluate(el=>el.style.width),'100%');
    await loc('.active .strain').waitFor();
    await card.hover({position:{x:138,y:102}});
    assert.equal(await loc('.glass').count(),0);
    await loc('.active .broken .fracture').waitFor();
    const mark=await loc('.glass').evaluate(el=>el.style.cssText);
    await card.hover({position:{x:105,y:165}});
    assert.equal(await loc('.glass').evaluate(el=>el.style.cssText),mark);
    await loc('.pane').first().waitFor();
    assert.equal(await loc('.pane canvas').count(),10);
    const joins=await loc('.pane').evaluateAll(els=>els.map(el=>parseFloat(getComputedStyle(el).animationDuration)));
    assert.equal(new Set(joins).size,10);
    assert(Math.max(...joins)-Math.min(...joins)>.25);
    await loc('.glass').waitFor({state:'detached'});
    await card.hover({position:{x:75,y:93}});
    await p.waitForTimeout(1530);
    assert.equal(await loc('.glass,.pieces').count(),0);
    assert.deepEqual(extraCovers,[]);
    const transform=()=>loc('.active .frame').evaluate(el=>el.style.transform);
    const angle=await transform();
    assert.match(angle,/perspective/);
    await card.hover({position:{x:160,y:100}});
    await p.waitForFunction(old=>document.getElementById('anime-sahne').shadowRoot.querySelector('.active .frame').style.transform!==old,angle);
    await loc('.poster').nth(1).hover();
    assert.equal(await loc('.glass').count(),0);
    assert.equal(await loc('.active .fill').isVisible(),false);
    assert.equal(await loc('.halo').count()<=1,true);
    assert.equal(await loc('.sheen').count(),1);
    assert.deepEqual(await ambient(),initialSky);
    assert.equal(initialSky[1],0);
    await click('#mode');
    await loc('.slide[data-distance="0"]').hover();
    await loc('.slide .sheen').waitFor();
    await loc('.slide .broken').waitFor();
    await p.keyboard.press('ArrowRight');
    assert.equal(await loc('.glass').count(),0);
    await click('#mode');
    await p.emulateMedia({reducedMotion:'reduce'});
    await loc('.sheen').waitFor({state:'detached'});
    await card.hover();assert.equal(await transform(),'');
    assert.equal(await loc('.active .fill').evaluate(el=>getComputedStyle(el).animationName),'none');
    await loc('#motion-tip').waitFor();
    assert.equal(await loc('.rune').count(),0);
    await click('#enable-motion');
    await card.hover();await loc('.active .sheen').waitFor();
    assert.match(await transform(),/rotateY/);
    await click('#options');await loc('#glass').uncheck();await click('#options');
    await card.hover();await p.waitForTimeout(1450);
    assert.equal(await loc('.glass').count(),0);
    assert.equal(await loc('.sheen').count(),1);
    await click('#options');await loc('#glass').check();await click('#options');
    console.log('OK · update metadata, stationary fracture, exit, focus, bar, motion settings');
    await loc('.rune').first().waitFor();
    await p.reload();await count(2);
    await card.hover();await loc('.active .sheen').waitFor();
    assert.equal(await loc('#motion-tip').isVisible(),false);
    await click('#options');await loc('#runes').uncheck();await click('#options');
    assert.equal(await loc('.rune').count(),0);
    await card.hover();assert.match(await transform(),/rotateY/);
    await click('#options');await loc('#runes').check();await click('#options');
    await click('#mal');assert(await loc('#sky').isHidden());
    await click('#resume');await loc('.rune').first().waitFor();
    console.log('OK · stationary backdrop, rune response, focus hover, reduced motion opt-in and persistence');
    await p.emulateMedia({reducedMotion:'no-preference'});
    await click('#options');await loc('#effects').uncheck();await click('#options');
    await card.hover();assert.equal(await transform(),'');
    await click('#options');await loc('#effects').check();await click('#options');
    await click('#insights');
    assert.deepEqual(await loc('.metric strong').allTextContents(),['2','12','8.30','9.00']);
    await click('#insights');
    await loc('.tile').first().hover();await loc('.tile .like').first().click();
    await loc('#saved span').filter({hasText:'1'}).waitFor();
    await loc('.tile .gilded').first().waitFor();
    const stored=await worker.evaluate(()=>chrome.storage.local.get(null));
    const record=stored['mpg.favorite.31'];
    assert.equal(record.anime_title,'Demo One');
    for(const field of ['score','status','tags','owner','num_watched_episodes','notes']) assert(!(field in record));
    html=markup([row(33),row(34)]);
    await p.goto(base.replace('test_user','other_list')); await count(2);
    await click('#saved');
    await loc('#feature-title').filter({hasText:'Demo One'}).waitFor();
    assert.equal(await loc('.poster').count(),1);
    assert.equal(await loc('.episodes').count(),0);
    await click('#feature-open');assert.equal(await loc('.cinename').textContent(),'Demo One');
    await click('#stage-heart');await loc('.empty').waitFor();
    assert.equal(await loc('.poster').count(),0);
    await click('#return');assert.equal(await loc('.poster').count(),2);
    await p.keyboard.press('/');await loc('.search input').fill('Story 34');
    await click('#random');
    assert.equal(await loc('.cinename').getAttribute('href'),'https://myanimelist.net/anime/34');
    await click('#stage-heart');await loc('#saved span').filter({hasText:'1'}).waitFor();
    await click('#saved');await click('#return');
    assert.equal(await loc('.search input').inputValue(),'Story 34');
    assert(await loc('#stage').isVisible());
    await click('#clear');await click('#mode');
    await p.setViewportSize({width:375,height:800});await loc('#status-select').selectOption('6');
    assert.equal(await loc('.poster').count(),1);
    assert.equal(await loc('.tile .like').first().evaluate(e=>getComputedStyle(e).opacity),'1');
    await loc('.tile .like').first().tap();
    await p.waitForFunction(()=>document.querySelector('#anime-sahne').shadowRoot.querySelector('#saved span').textContent==='');
    await loc('.tile .like').first().tap();
    await p.waitForFunction(()=>document.querySelector('#anime-sahne').shadowRoot.querySelector('#saved span').textContent==='1');
    await click('#saved');
    assert.equal(await loc('#feature-title').getAttribute('href'),'https://myanimelist.net/anime/34');
    assert(await loc('#scroll').evaluate(el=>el.scrollWidth<=el.clientWidth));
    await click('#options');
    await Promise.all([p.waitForEvent('framenavigated'),loc('#language').selectOption('tr')]);
    await count(2);
    await click('#saved');
    await loc('#feature-title').filter({hasText:'Yapım 34'}).waitFor();
    assert((await loc('#feature-meta').textContent()).includes('Fantastik'));
    await worker.evaluate(()=>chrome.storage.local.remove('mpg.favorite.34'));
    await loc('.empty').waitFor();
    console.log('OK · stats, favorites, privacy, restore, filtered pick, mobile');


    // Saved titles can guide discovery even when they aren't on this list.
    await click('#options');
    await Promise.all([p.waitForEvent('framenavigated'),loc('#language').selectOption('en')]);
    const withGenres=(id,...genres)=>({...row(id),genres:genres.map(name=>({name}))});
    html=markup([withGenres(40,'Action','Fantasy'),withGenres(41,'Drama')]);
    await p.goto(base); await count(2);
    const save=async id=>{await loc('.tile[data-id="'+id+'"] .like').click();};
    await save(40); await save(41);
    await loc('#saved span').filter({hasText:'2'}).waitFor({state:'attached'});
    html=markup([{...withGenres(50,'Fantasy'),anime_score_val:9.9,anime_num_episodes:0},
      {...withGenres(51,'Action','Fantasy'),anime_score_val:7.2,status:1,num_watched_episodes:10},
      withGenres(52,'Drama'),{...withGenres(53,'Action'),anime_num_episodes:54},
      withGenres(54)]);
    await p.goto(base.replace('test_user','second'));await count(5);
    await p.setViewportSize({width:1280,height:800});
    await p.keyboard.press('/');await loc('.search input').fill('Story 52');
    await click('#saved');await click('#feature-next');
    assert.equal(await loc('#feature-title').textContent(),'Story 40');
    await click('#feature-similar');
    const ids=()=>loc('.tile').evaluateAll(tiles=>tiles.map(t=>+t.dataset.id));
    assert.deepEqual(await ids(),[51,50,53]);
    assert.match(await loc('.shared').first().textContent(),/Action.*Fantasy/);
    await click('#options');await loc('#length').selectOption('left');await click('#options');
    assert.deepEqual(await ids(),[51]);
    await click('#insights');assert.equal(await loc('.metric strong').first().textContent(),'1');
    await click('#random');assert.equal(await loc('.cinename').textContent(),'Story 51');
    await p.keyboard.press('Escape');
    await click('#related-back');
    assert.equal(await loc('#feature-title').textContent(),'Story 40');
    const stamp=async()=>await worker.evaluate(async()=>(await chrome.storage.local.get('mpg.favorite.40'))['mpg.favorite.40']?.savedAt);
    const originalTime=await stamp();
    await save(40);await loc('#undo').waitFor();await click('#undo');
    await loc('#saved span').filter({hasText:'2'}).waitFor({state:'attached'});
    assert.equal(await stamp(),originalTime);
    await click('#return'); assert.equal(await loc('.search input').inputValue(),'Story 52');
    await click('#clear');
    await click('#options');await loc('#length').selectOption('short');await click('#options');
    assert.deepEqual(await ids(),[52,54,51]);
    await click('#saved');await click('#return');
    assert.equal(await loc('[data-clear=length] span').textContent(),'1–13 episodes');
    await click('[data-clear=length]');
    assert.equal(await loc('.tile').count(),5);
    await p.setViewportSize({width:320,height:640});
    await loc('.poster').first().tap();await loc('.tile .similar').first().tap();
    assert.deepEqual(await ids(),[51]);
    await click('#related-back');assert.equal(await loc('.tile').count(),5);
    assert(await loc('.tile[data-id="54"] .similar').isDisabled());
    html=markup(first);api=()=>({json:[row(301)]});await p.goto(base);await count(301);
    await p.setViewportSize({width:1280,height:800});
    await loc('.poster').nth(39).focus();await p.keyboard.press('ArrowRight');
    assert.equal(await loc('.poster:focus h2').textContent(),'Story 41');
    await p.keyboard.press('ArrowDown');assert.equal(await loc('.poster:focus h2').textContent(),'Story 46');
    await p.keyboard.press('s');await loc('#related').waitFor();
    assert.equal(await loc('.tile[data-id="46"]').count(),0);
    await p.keyboard.press('Escape');
    assert.equal(await loc('.poster:focus h2').textContent(),'Story 46');
    await p.keyboard.press('f');assert.equal(await loc('.cinename').textContent(),'Story 46');
    assert.equal(await loc('.slide:focus').getAttribute('data-distance'),'0');
    await p.keyboard.press('s');await p.keyboard.press('Escape');
    assert.equal(await loc('.slide:focus').getAttribute('data-distance'),'0');
    console.log('OK · matches across lists, distinct genres, return, length, undo, keyboard, touch');

    const rolls=new Set();
    for (let i=0;i<12;i++) {
      await p.keyboard.press('r');rolls.add(await loc('.cinename').textContent());
    }
    assert.equal(rolls.size,12);
    await click('#options');
    const exported=p.waitForEvent('download');
    await click('#export');
    const file=await exported;
    const data=JSON.parse(require('node:fs').readFileSync(await file.path(),'utf8'));
    assert.equal(data.records.length,2);
    assert(data.records.every(r=>!('score' in r || 'status' in r || 'owner' in r)));
    const send=async(page,records)=>{
      const fs=require('node:fs');
      const path=(await file.path())+'-'+require('node:crypto').randomUUID()+'.json';
      fs.writeFileSync(path,JSON.stringify({...data,records}),{flag:'wx'});
      try {
        await page.locator('#transfer small').evaluate(el=>{el.textContent='';});
        const pick=page.waitForEvent('filechooser');
        await page.locator('#import').click();
        await (await pick).setFiles(path);
        await page.waitForFunction(()=>document.querySelector('#anime-sahne').shadowRoot.querySelector('#transfer small').textContent);
      } finally { fs.unlinkSync(path); }
    };
    await worker.evaluate(()=>chrome.storage.local.remove('mpg.favorite.41'));
    const extra=data.records[0];
    for (const invalid of [{...extra,anime_id:999,score:9},{...extra,anime_id:999,anime_image_path:'https://example.org/a'},extra]) {
      await send(p,[...data.records,invalid]);
      await loc('#transfer small').filter({hasText:'Nothing changed'}).waitFor({state:'attached'});
      assert.equal(await worker.evaluate(async()=>!!(await chrome.storage.local.get('mpg.favorite.41'))['mpg.favorite.41']),false);
    }
    await send(p,data.records.map(r=>r.anime_id===40?{...r,savedAt:100}:r));
    await loc('#transfer small').filter({hasText:'added · 1'}).waitFor({state:'attached'});
    assert.equal(await stamp(),originalTime);
    await click('#options');
    // Undo never removes a newer favorite from a different tab.
    await click('#saved');await save(40);await loc('#undo').waitFor();
    await worker.evaluate(record=>chrome.storage.local.set({'mpg.favorite.40':record}),
      {...data.records.find(r=>r.anime_id===40),savedAt:originalTime+100});
    await p.keyboard.press('u');await loc('.toast').filter({hasText:'Already in favorites'}).waitFor();
    assert.equal(await stamp(),originalTime+100);

    // Run the standalone script in its own context, without an extension API.
    const standalone=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
    try {
      const tab=await standalone.newPage();
      tab.setDefaultTimeout(4000);
      await tab.addInitScript(()=>{
        const set=Storage.prototype.setItem;
        window.resetQuota=()=>{Storage.prototype.setItem=set;};
        let count=0;
        Storage.prototype.setItem=function(k,v) {
          if(k.startsWith('mpg.favorite.') && ++count===2) throw new DOMException('Full','QuotaExceededError');
          return set.call(this,k,v);
        };
      });
      await tab.addInitScript({path:require('node:path').join(ext,'MAL-Poster-Gallery.user.js')});
      await tab.route('**/*',r=>r.fulfill({contentType:'text/html',body:markup([row(40),row(41)])}));
      await tab.goto(base);await tab.locator('#options').click();
      await send(tab,[...data.records,{...extra,anime_id:997,status:1}]);
      await tab.locator('#transfer small').filter({hasText:'Nothing changed'}).waitFor({state:'attached'});
      assert.equal(await tab.locator('#saved span').textContent(),'');
      await send(tab,data.records);
      await tab.locator('#transfer small').filter({hasText:'so far · 1'}).waitFor({state:'attached'});
      assert.equal(await tab.locator('#saved span').textContent(),'1');
      await tab.evaluate(()=>{
        window.resetQuota();
        const set=Storage.prototype.setItem;
        Storage.prototype.setItem=function(key,value){
          if(key.startsWith('mpg.favorite.')) throw new DOMException('Full','QuotaExceededError');
          return set.call(this,key,value);
        };
      });
      await tab.locator('#options').click();
      const missing=tab.locator('.tile').filter({has:tab.locator('.like[aria-pressed=false]')}).first();
      await missing.locator('.poster').hover();await missing.locator('.like').click();
      await tab.locator('.toast').filter({hasText:'Storage is full'}).waitFor();
      assert.equal(await tab.locator('#saved span').textContent(),'1');
      await tab.evaluate(()=>window.resetQuota());
      await tab.locator('#options').click();
      await send(tab,data.records);
      await tab.locator('#transfer small').filter({hasText:'added · 1'}).waitFor({state:'attached'});
      assert.equal(await tab.locator('#saved span').textContent(),'2');
      await tab.reload(); await tab.locator('#saved').click();
      assert.equal(await tab.locator('.tile').count(),2);
    } finally {await standalone.close();}
    console.log('OK · no repeated dice, safe backup, merge, cross-tab undo, userscript quota and recovery');

    // A late page sorts five new covers before the first visible row.
    let finish;
    const late=new Promise(resolve=>{finish=resolve;});
    html=markup(first);api=()=>late;
    await p.goto(base,{waitUntil:'domcontentloaded'});
    await loc('.poster').first().waitFor();
    await loc('#scroll').evaluate(el=>{el.scrollTop=1550;});
    const position=()=>loc('.tile[data-id="26"]').evaluate(el=>el.getBoundingClientRect().top);
    const before=await position();
    finish({json:Array.from({length:5},(_,i)=>({...row(301+i),anime_score_val:9.8}))});
    await count(305);
    assert(Math.abs(await position()-before)<2,'visible row moved after loading');
    console.log('OK · scroll anchor after reordering, effects switch and reduced motion');
    // A filtered move must keep hidden titles in their original positions.
    html=markup([row(1),row(2),row(3),row(4),row(5)]);
    await p.goto(base);await count(5);
    const order=()=>loc('.tile').evaluateAll(els=>els.map(el=>Number(el.dataset.id)));
    const slidePoster=async(from,to,cancel=false)=>{
      const a=await loc('.poster').nth(from).boundingBox(),b=await loc('.poster').nth(to).boundingBox();
      await p.mouse.move(a.x+a.width/2,a.y+a.height/2);
      await p.mouse.down();
      await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:9});
      if(cancel) await p.keyboard.press('Escape');
      await p.mouse.up();
    };
    await loc('.tab').filter({hasText:'Completed'}).click();
    await slidePoster(2,0);
    assert.deepEqual(await order(),[5,1,3]);
    await loc('.tab').filter({hasText:/^All$/}).click();
    assert.deepEqual(await order(),[5,2,1,4,3]);
    await p.reload();await count(5);
    assert.deepEqual(await order(),[5,2,1,4,3]);
    assert.equal(await loc('#sort').inputValue(),'custom');
    await slidePoster(0,2,true);
    assert.deepEqual(await order(),[5,2,1,4,3]);
    await loc('.poster').first().focus();await p.keyboard.press('Shift+ArrowRight');
    assert.deepEqual(await order(),[2,5,1,4,3]);
    assert.equal(await loc('.poster:focus h2').textContent(),'Story 5');
    await p.keyboard.press('u');
    assert.deepEqual(await order(),[5,2,1,4,3]);
    await p.goto(base.replace('test_user','another'));await count(5);
    assert.deepEqual(await order(),[1,2,3,4,5]);
    await p.goto(base);await count(5);
    // Sorting a filtered view must not rewrite hidden slots of a saved layout.
    await slidePoster(1,3);
    assert.deepEqual(await order(),[5,1,4,2,3]);
    const selectSort=async key=>{
      await click('#options');await loc('#sort').selectOption(key);await click('#options');
    };
    await selectSort('name');
    await loc('.tab').filter({hasText:'Completed'}).click();
    await slidePoster(2,1);
    await loc('.tab').filter({hasText:/^All$/}).click();
    assert.deepEqual(await order(),[1,5,4,2,3]);
    await selectSort('score');await click('#undo');
    await selectSort('custom');
    await p.reload();await count(5);
    assert.deepEqual(await order(),[5,1,4,2,3]);
    await click('#options');await click('#forget-order');await click('#options');
    await p.reload();await count(5);
    assert.deepEqual(await order(),[1,2,3,4,5]);
    console.log('OK · filtered drag, cancel, keyboard move, undo, list isolation and reset');
    html=markup([
      {...row(40),status:1,num_watched_episodes:12,anime_score_val:5,score:10},
      {...row(41),is_rewatching:1},
      {...row(43),num_watched_episodes:9},
      {...row(44),status:1,num_watched_episodes:11,anime_score_val:0},
      row(45)
    ]);
    await p.goto(base);await count(5);
    assert.equal(await loc('.laurel').count(),1);
    assert.equal(await loc('.tile[data-id="45"] .complete').count(),1);
    assert.equal(await loc('.tile[data-id="44"] .orbit').count(),0);
    assert.equal(await loc('.tile[data-id="40"] .rating .arc').getAttribute('stroke-dasharray'),'50 100');
    await click('#options');await loc('#length').selectOption('final');await click('#options');
    assert.deepEqual(await order(),[44]);
    await click('[data-clear="length"]');
    await click('#saved');
    assert.equal(await loc('.tile').count(),2);
    assert.equal(await loc('.gilded').count(),2);
    assert.equal(await loc('.tile[data-id="40"] .rating strong').textContent(),'5.00');
    assert.equal(await loc('.laurel').count(),0);
    const initialShelf=await order();
    await slidePoster(0,1);
    const expected=initialShelf.slice().reverse();
    assert.deepEqual(await order(),expected);
    await click('#return');assert.equal(await loc('#sort').inputValue(),'score');
    await p.reload();await count(5);await click('#saved');
    assert.deepEqual(await order(),expected);
    assert.equal(await loc('#shelf-sort').inputValue(),'custom');
    await loc('#shelf-sort').selectOption('name');
    await loc('#shelf-sort').selectOption('custom');assert.deepEqual(await order(),expected);
    await click('#mode');
    assert.equal(await loc('.slide.gilded').count(),2);
    await click('#stage-heart');await loc('#undo').waitFor();
    assert.equal(await loc('.slide.gilded').count(),1);
    await loc('.slide.shedding').waitFor();
    await click('#undo');await loc('.slide.gilded').nth(1).waitFor();
    assert.equal(await loc('.shedding,.gold-dust').count(),0);
    console.log('OK · finish rules, live score on shelf, last episode, independent shelf order and frame sync');
    html=markup(Array.from({length:24},(_,i)=>({...row(i+1),anime_image_path:'https://cdn.myanimelist.net/images/anime/1/31.jpg'})));
    await p.goto(base);await count(24);
    await p.emulateMedia({reducedMotion:'no-preference'});
    await click('#mode');
    const reel=loc('#reel'),center=loc('.slide[data-distance="0"]');
    const fling=async(distance,hold=0)=>{
      const rect=await reel.boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height*.35;
      await p.mouse.move(x,y);await p.mouse.down();
      await p.mouse.move(x-distance*rect.width,y,{steps:6});
      if (hold) await p.waitForTimeout(hold);
      await p.mouse.up();
    };
    const stopped=()=>loc('#reel.turning').waitFor({state:'detached'});
    const idAtCenter=async()=>Number(await center.getAttribute('data-id'));
    await fling(.85,190);await stopped();
    assert.equal(await idAtCenter(),2);
    await fling(1.05);await stopped();
    assert(await idAtCenter()>4);
    assert.equal(await loc('.cinename').textContent(),'Story '+await idAtCenter());
    assert.equal(await loc('.slide').count(),7);
    await fling(-1.1);await p.waitForTimeout(90);
    await p.keyboard.press('Escape');await stopped();
    const interrupted=await idAtCenter();
    await p.waitForTimeout(280);assert.equal(await idAtCenter(),interrupted);
    await p.emulateMedia({reducedMotion:'reduce'});
    await fling(.95);await stopped();
    assert.equal(await idAtCenter(),interrupted%24+1);
    await click('#mode');
    console.log('OK · dial drag, coast, settle, escape, caption and reduced motion');
    await p.emulateMedia({reducedMotion:'no-preference'});
    await p.goto(base);await count(24);
    await loc('.tile .art.ready').first().waitFor();
    const heartAt=n=>loc('.tile .like').nth(n);
    await loc('.poster').first().hover();await heartAt(0).click();
    await loc('.summoning canvas').waitFor();
    assert.equal(await loc('.summoning').count(),1);
    assert(await loc('.summoning .rim').isHidden());
    const startRitual=Date.now();
    await loc('.summoning.inlay .filigree').waitFor({timeout:5500});
    assert(Date.now()-startRitual>2050);
    assert(await loc('.summoning .rim').isVisible());
    await loc('.summoning.settling').waitFor();
    await loc('.summoning').waitFor({state:'detached'});
    assert.equal(await loc('.inlay,.settling,.summon-canvas').count(),0);
    await loc('.tile .gilded.lit .rune-field').first().waitFor();
    assert.equal(await loc('.tile .rune-field path').count(),7);
    await loc('.poster').first().hover();await heartAt(0).click();
    await loc('.shedding .gold-dust').waitFor();
    assert.equal(await heartAt(0).getAttribute('aria-pressed'),'false');
    assert.equal(await loc('.shedding .rune-field path').count(),7);
    await loc('.shedding').waitFor({state:'detached'});
    assert.equal(await loc('.gold-dust,.rune-field,.filigree').count(),0);
    await click('#undo');await loc('.tile .gilded').waitFor();
    assert.equal(await loc('.summoning').count(),0);
    await loc('.poster').nth(1).hover();await heartAt(1).click();
    await loc('.summoning').waitFor();await heartAt(1).click();
    await loc('.summoning').waitFor({state:'detached'});
    await click('#undo');await loc('.gilded').nth(1).waitFor();
    assert.equal(await loc('.summoning').count(),0);
    await click('#mode');await click('#next');await click('#next');await click('#stage-heart');
    await loc('.slide.summoning').waitFor();await p.keyboard.press('ArrowRight');
    assert.equal(await loc('.summoning').count(),0);
    await p.emulateMedia({reducedMotion:'reduce'});
    await click('#stage-heart');await loc('.slide[data-distance="0"].gilded').waitFor();
    assert.equal(await loc('.summoning').count(),0);
    console.log('OK · summon on add, remove, undo, switch cover and reduced motion');
    await p.emulateMedia({reducedMotion:'no-preference'});
    // A shelf can include favorites that do not occur on the current list.
    html=markup([row(99999)]);
    await p.goto(base);await count(1);await click('#saved');
    const beforeMove=await worker.evaluate(()=>chrome.storage.local.get('mpg.order.shelf'));
    const firstHeart=loc('.tile .like').first();
    const secondHeart=loc('.tile .like').nth(1);
    await loc('.tile').first().hover();await firstHeart.click();await loc('.shedding').waitFor();
    assert.equal(await firstHeart.getAttribute('aria-pressed'),'false');
    await firstHeart.focus();await p.keyboard.press('Shift+ArrowRight');
    assert.deepEqual(await worker.evaluate(()=>chrome.storage.local.get('mpg.order.shelf')),beforeMove);
    await loc('.tile').nth(1).hover();await secondHeart.click();
    await loc('.tile').nth(1).locator('.shedding .gold-dust').waitFor();
    await click('#undo');await loc('.shedding').waitFor({state:'detached'});
    assert.equal(await loc('.gold-dust').count(),0);
    console.log('OK · shelf removal, immediate heart, protected order, consecutive removal and undo');
    html=markup(Array.from({length:24},(_,i)=>({...row(i+1),anime_image_path:'https://cdn.myanimelist.net/images/anime/1/31.jpg'})));
    // Transfer implicit touch capture from the artwork to the reel itself.
    await p.setViewportSize({width:390,height:780});
    await p.goto(base);await count(24);await click('#mode');
    await loc('.slide[data-distance="0"] .art.ready').waitFor();
    const session=await p.context().newCDPSession(p);
    const bounds=await reel.boundingBox();
    for (let i=0;i<=9;i++) {
      const x=bounds.x+bounds.width*(.86-i*.093),y=bounds.y+bounds.height*.45;
      await session.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x,y}]});
      await p.waitForTimeout(24);
    }
    await p.waitForTimeout(190);
    assert.equal(await idAtCenter(),2);
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await stopped();await session.detach();
    await p.setViewportSize({width:1280,height:800});
    html=markup([
      {...row(11),anime_popularity:1801,anime_score_val:7.8,score:10},
      {...row(12),anime_popularity:20,anime_score_val:8.7,score:6},
      {...row(13),anime_popularity:2099,anime_score_val:7.49,score:0},
      {...row(14),anime_score_val:0,score:10}
    ]);
    await p.goto(base);await count(4);
    await click('#options');
    const discover=async (mode,ids)=>{
      await loc('#discover').selectOption(mode);
      assert.deepEqual(await loc('.tile').evaluateAll(els=>els.map(el=>Number(el.dataset.id))),ids);
    };
    await discover('gems',[11]);await discover('higher',[11]);await discover('lower',[12]);
    await click('#options');await click('[data-clear="discover"]');
    assert.equal(await loc('.tile').count(),4);
    console.log('OK · discovery by MAL reach and score gaps excludes missing data');
    assert.deepEqual(errors,[]);
    console.log('OK · classic layout, safe rendering, CDN, empty and private lists, scope');
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
