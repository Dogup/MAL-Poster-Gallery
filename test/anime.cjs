// Isolated browser contract for the anime screen. No MAL account, network or live player.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const ext=path.resolve(__dirname,'..'),mal='https://myanimelist.net',url=mal+'/anime/87/Orbit';
const hero='<link rel="canonical" href="'+url+'"><meta property="og:url" content="'+url+'"><h1 class="title-name">Orbit &amp; Sun</h1>';
const art=kind=>'<img data-src="https://cdn.myanimelist.net/r/42x62/images/'+kind+'/2/25.jpg">';
const role='<table><tr><td><a href="/character/2/Arc">'+art('characters')+'</a></td><td><h3><a href="/character/2">Arc</a></h3><small>Main</small></td><td><table><tr><td><a href="/people/31/Ray">Ray</a><small>Japanese</small></td></tr></table></td></tr></table>';
const pair=(ids,label)=>'<li><a href="/recommendations/anime/'+ids+'">'+art('anime')+'<span class="title">'+label+'</span><span class="users">8 Users</span></a></li>';
const video='<div class="video-promotion"><a class="promotion" href="https://www.youtube-nocookie.com/embed/abcdefghijk?foo=1"><span class="title">Trailer</span></a></div>';
const body='<div id="content"><div class="leftside"><img itemprop="image" data-src="https://cdn.myanimelist.net/images/anime/2/25.jpg"><div><span class="dark_text">Episodes:</span> 12</div><span itemprop="genre">Space</span></div>'+
 '<p itemprop="description">Across the stars. &lt;script&gt;</p><span itemprop="ratingValue">8.93</span>'+video+'<div class="detail-characters-list">'+role+'</div>'+
 '<div class="entries-tile"><div class="entry"><div class="relation">Sequel (TV)</div><div class="title"><a href="/anime/88/Two">Return</a></div></div></div>'+
 '<ul id="anime_recommendation">'+pair('87-88','Rays')+pair('89-87','Bays')+pair('5-9','Other')+pair('88-87','Duplicate')+'</ul>'+
 '<a href="/ownlist/anime/add?selected_series_id=87" class="js-form-user-status">Add</a><div id="addtolist" hidden>Watching</div></div>';
async function main(){
 const browser=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try {
  const p=await browser.newPage(),Q=s=>p.locator(s),click=s=>Q(s).first().click(),errors=[],extra=[];
  p.setDefaultTimeout(3800);p.on('pageerror',e=>errors.push(e.message));
  let html=hero+body,sub='';
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.hostname==='cdn.myanimelist.net')return r.fulfill({contentType:'image/png',path:path.join(ext,'icons/mask-128.png')});
   if(!r.request().isNavigationRequest() || u.origin!==mal)extra.push(u.href);
   if(u.origin!==mal)return r.fulfill({contentType:'text/html',body:'player'});
   return r.fulfill({contentType:'text/html; charset=utf-8',body:r.request().isNavigationRequest()?html:sub});
  });
  const visible=async(s,v)=>Q(s).filter({hasText:v}).first().waitFor();
  const fit=async()=>assert.deepEqual(await Q('#scroll').evaluate(e=>[e,...e.querySelectorAll('section,.show-hero,.show-actions,.section-head')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.className)),[]);
  const native=async target=>{await p.goto(target);assert.equal(await Q('#anime-sahne').count(),0);assert(!await p.evaluate(()=>document.body.inert));};
  await p.goto(mal+'/anime/87');await visible('.show-hero','Orbit & Sun');await visible('.show-hero','8.93');
  assert.equal(await Q('.show-hero script').count(),0);
  await visible('.cast-grid','Arc');await visible('.cast-grid','Ray');
  assert.deepEqual(await Q('[data-section="similar"] a.shelf-link').evaluateAll(as=>as.map(a=>a.pathname)),['/anime/88','/anime/89']);
  await visible('[data-section="related"]','Return');
  assert.deepEqual(extra,[]);await fit();
  await click('#show-heart');await visible('.toast','Added to favorites');await p.goto(url);await Q('#show-heart[aria-pressed=true]').waitFor();
  await click('#show-heart');await click('#undo');await Q('#show-heart[aria-pressed=true]').waitFor();
  console.log('OK · numeric and slug routes, credits, pair IDs, relationships, local heart and undo');
  await click('#show-play');await Q('.show-player iframe').waitFor();
  assert.equal(await Q('.show-player iframe').getAttribute('src'),'https://www.youtube-nocookie.com/embed/abcdefghijk?autoplay=1');
  await p.keyboard.press('Escape');assert.equal(await Q('.show-player iframe').count(),0);assert(await Q('.show-hero').isVisible());
  await click('#show-play');await click('.show-player .close-film');assert.equal(await Q('.show-player iframe').count(),0);
  await click('#show-manage');assert(!await p.evaluate(()=>document.body.inert));await click('#resume');
  await click('#customize');await click('[data-place="cast"] input');await click('#prefs-close');await p.reload();
  assert(!await Q('.cast-grid').isVisible());await click('#customize');await click('#reset-portal');await click('#prefs-close');
  await Q('.cast-grid').waitFor();
  console.log('OK · opt-in video, stop, native controls, persisted preferences');
  for(const tail of ['/characters','/reviews','/episode/1','/video','/stats','/userrecs','/edit','?action=edit','#reviews'])await native(url+tail);
  await native(mal+'/anime/genre/1/Action');await native(mal+'/anime/92');
  html='<h1>Sign in</h1><form>Please log in</form>';await native(url);
  console.log('OK · wrong subject, sparse documents, anchors and MAL subpages stay native');

  html=hero+body.replace(video,video.replace('www.youtube-nocookie.com','www.youtube-nocookie.com.example.com')).replace('detail-characters-list','unknown');
  await p.goto(url);await visible('.show-hero','Orbit');
  assert.equal(await Q('#show-play,.show-cast').count(),0);
  await click('#customize');await click('#auto-anime');await p.reload();
  await Q('#resume').waitFor();assert(!await p.evaluate(()=>document.body.inert));await click('#resume');
  await click('#customize');await click('#auto-anime');await click('#prefs-close');
  html='<script type="application/ld+json">'+JSON.stringify({'@type':'Movie',name:'New metadata',url,description:'Story',aggregateRating:{ratingValue:7.16}})+'</script><main></main>';
  await p.goto(url);await visible('.show-hero','New metadata');await visible('.show-hero','7.16');
  html=hero+body+'<div id="qc-cmp2-main"><div role="dialog">Consent</div></div>';
  await p.reload();assert(!await p.evaluate(()=>document.body.inert));await p.locator('#qc-cmp2-main').evaluate(e=>e.remove());
  await visible('.show-hero','Orbit');await p.setViewportSize({width:320,height:680});await fit();
  await p.setViewportSize({width:1300,height:820});
  console.log('OK · Anime off switch, dialog, spoofed player host, schema fallback, narrow phone');
  sub='<div class="detail-characters-list">'+role.replace('Japanese','English')+'</div>';
  await click('.cast-load');await visible('.cast-grid.expanded','Arc');
  await Q('.cast-tools input').fill('No matches');await visible('.cast-note','No matches');
  await Q('.cast-tools input').fill('Ray');await visible('.cast-grid','Arc');
  sub='<table><tr><td class="episode-title"><a href="/anime/87/Orbit/episode/2">A spoiler</a></td></tr></table>';
  await click('.episode-controls button');await visible('.show-episode','Episode 2');assert(!await Q('.show-episode span').isVisible());
  await click('[data-section="guide"] .section-head button');await visible('.show-episode span','A spoiler');
  console.log('OK · extra MAL pages only on demand, actor search and spoiler toggle');
  const animeLink=n=>'<a href="/anime/'+n+'/Title">Series '+n+'</a>';
  html='<div id="content"><div id="horiznav_nav"><a href="?type=airing">Top Airing</a></div><table>'+Array.from({length:50},(_,i)=>'<tr class="ranking-list"><td class="rank">'+(i+1)+'</td><td><h3>'+animeLink(i+5)+'</h3><div class="information">TV (24 eps)</div></td><td class="score">7.99</td></tr>').join('')+'</table><a class="link-blue-box next" href="?type=airing&amp;limit=50">Next 50</a></div>';
  await p.goto(mal+'/topanime.php?type=airing');await visible('.catalog-grid','Series 5');
  assert.equal(await Q('.catalog-links a[href$="airing&limit=50"]').count(),1);
  await Q('.catalog-filter input').fill('Series 5');assert.equal(await Q('.catalog-grid .shelf-link').count(),6);
  await native(mal+'/topanime.php?foo=bar');
  html='<div id="content"><h1 class="season_nav"><a class="on">Summer 2026</a></h1><div class="seasonal-anime-list"><div class="anime-header">Movie</div><div class="seasonal-anime"><h2>'+animeLink(21)+'</h2><span class="genre">Drama</span></div></div></div>';
  await p.goto(mal+'/anime/season');await visible('.catalog-grid','Series 21');await native(mal+'/anime/season/archive');
  await native(mal+'/anime/season/schedule');await native(mal+'/anime/season/2026/winter/special');
  console.log('OK · seasons, top rank & relative next page, unsupported query and calendar fall through');
  const ce=(kind,id)=>'<link rel="canonical" href="/'+kind+'/'+id+'/Actor"><h1>Actor</h1><div id="content"><a href="/'+kind+'/'+id+'/pics">'+art('characters')+'</a>';
  html=ce('people',31)+'<table class="js-table-people-character">'+[1,2,3].map(i=>'<tr class="js-people-character"><td>'+animeLink(21)+'</td><td><a href="/character/'+i+'">Role '+i+'</a></td></tr>').join('')+'</table></div>';
  await p.goto(mal+'/people/31');await visible('.catalog-grid','Role 2');assert.equal(await Q('.catalog-grid .credit-item').count(),3);
  html=ce('character',2)+'<h2>Hero</h2><div class="spoiler">Secret</div><table><tr><td>'+animeLink(21)+'</td></tr></table><table>'+[1,2].map(i=>'<tr><td><a href="/people/'+i+'">Voice '+i+'</a><small>Japanese</small></td></tr>').join('')+'</table></div>';
  await p.goto(mal+'/character/2/Actor');await visible('.catalog-grid','Series 21');
  assert.equal(await Q('.credit-voices a').count(),2);assert(!(await Q('#app').innerText()).includes('Secret'));
  await native(mal+'/character/2/Actor/pics');await native(mal+'/people/31/Actor/news');
  console.log('OK · same-show roles, multiple actors, hidden spoilers and native subpages');
  html=hero+'<main aria-busy="true"></main><script>setTimeout(()=>document.querySelector("main").innerHTML='+JSON.stringify(body)+',180)</script>';
  await p.goto(url);await visible('.show-hero','Orbit');await visible('.cast-grid','Arc');
  html='<link rel="canonical" href="'+url+'"><meta property="og:title" content="Different template"><meta property="og:image" content="https://cdn.myanimelist.net/images/anime/2/25.jpg"><main><p class="synopsis">Still a story.</p><h2>Characters &amp; Voice Actors</h2><div>'+role+'</div></main>';
  await p.goto(url);await visible('.show-hero','Different template');await visible('.cast-grid','Ray');
  await native(mal+'/anime/88');
  html=hero+body+'<div id="challenge-form">Verify</div>';await native(url);
  html=hero+body;sub='<meta property="og:url" content="https://myanimelist.net/anime/99/Other/characters">'+role;
  await p.goto(url);await click('.cast-load');await visible('.cast-note','Unavailable');await visible('.cast-grid','Arc');
  await click('#show-play');await Q('.show-player iframe').waitFor();
  await p.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div id="qc-cmp2-main"><div role="dialog">Consent</div></div>'));
  await Q('.show-player iframe').waitFor({state:'detached'});assert(!await p.evaluate(()=>document.body.inert));
  await p.locator('#qc-cmp2-main').evaluate(el=>el.remove());await visible('.show-copy','Orbit');
  console.log('OK · delayed data, semantic fallbacks, identity guard, broken extra page, consent stops player');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e.message.slice(0,480),e.stack.split('\n').filter(x=>x.includes('anime.cjs:')).slice(-1));process.exitCode=1});
