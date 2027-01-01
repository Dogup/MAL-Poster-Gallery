// Browser-level tests for MAL home and profile pages. No MAL account or network required.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const ext=path.resolve(__dirname,'..');
const mal='https://myanimelist.net',profile=mal+'/profile/Friend';
const image=i=>'<img alt="Title '+i+'" data-src="https://cdn.myanimelist.net/images/anime/1/'+i+'.jpg">';
const link=(kind,i)=>'<a href="/'+kind+'/'+i+'/Name">'+image(i)+'</a>';
const entry=(id,score,status=2)=>({
  anime_id:id,anime_title:'Story '+id,anime_title_eng:'Show '+id,status,score,
  num_watched_episodes:status===2?12:status===1?7:0,anime_num_episodes:12,
  anime_image_path:'https://cdn.myanimelist.net/images/anime/1/'+id+'.jpg',anime_score_val:8.23,
  anime_media_type_string:'TV',anime_season:{year:2012},genres:[{name:'Adventure'},{name:'Mystery'}]
});
const user=name=>'<div id="headerSmall"><div class="header-profile"><a class="header-profile-link" href="/profile/'+name+'">'+name+'</a></div></div>';
const favs=(group,kind,ids)=>'<div id="'+group+'_favorites"><ul class="fav-slide">'+ids.map(i=>'<li class="btn-fav" title="Name '+i+'">'+link(kind,i)+'</li>').join('')+'</ul></div>';
const person=(name,groups,extra='',total='')=>'<div id="content"><div class="content-container">'+
  '<div class="container-left"><div class="user-profile"><div class="user-button"><a href="/animelist/'+name+'">Anime</a></div></div></div>'+
  '<div class="container-right">'+extra+'<div id="statistics"><div class="stats anime"><ul class="stats-data">'+
  (total?'<li><span>Total Entries</span><span>'+total+'</span></li>':'')+'</ul></div></div>'+groups+'</div></div></div>';
const reader=person('Reader',favs('anime','anime',[1,4,4,9])+favs('character','character',[5]));
const friend=person('Friend',favs('anime','anime',[1,2,3])+favs('manga','manga',[4])+favs('character','character',[5]));
const theirs=[9,8,8,8,7,9,10,9,9].map((n,i)=>entry(i+1,n)).concat(entry(11,0,6));
const mine=[8,9,5,8,4,8,4,8].map((n,i)=>entry(i+1,n)).concat(entry(11,0,6));
async function run(){
  const browser=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,
    channel:'chromium',viewport:{width:1360,height:850},hasTouch:true,
    args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
  try {
    const page=await browser.newPage(),errors=[],calls=[];
    page.setDefaultTimeout(3000);
    page.on('pageerror',e=>errors.push(e.message));
    let html=user('Reader')+friend,other=reader,api=(name,start)=>({json:(name==='Reader'?mine:theirs).slice(start,start+300)});
    await page.route('**/*',async r=>{
      const u=new URL(r.request().url());
      if(u.hostname==='cdn.myanimelist.net')return r.fulfill({contentType:'image/png',path:path.join(ext,'icons/mask-128.png')});
      if(r.request().resourceType()==='document')return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
      calls.push(u.pathname+u.search);
      if(u.origin!==mal)return r.abort();
      if(u.pathname==='/profile/Reader')return r.fulfill({contentType:'text/html;charset=utf-8',body:other});
      if(u.pathname.endsWith('/load.json'))return r.fulfill(await api(u.pathname.split('/')[2],Number(u.searchParams.get('offset'))));
      return r.abort();
    });
    const $=s=>page.locator(s),click=s=>$(s).first().click();
    const value=async(s,text)=>$(s).filter({hasText:text}).first().waitFor({state:'visible'});
    const fit=async()=>assert.deepEqual(await $('#scroll').evaluate(e=>[e,...e.querySelectorAll('section,.section-head')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.className)),[]);
    await page.goto(profile);
    await $('#app').waitFor();
    if(await $('.intro-screen').isVisible())await page.keyboard.press('Escape');
    await value('.sync-value','63%'); // five of eight common ratings are close
    await value('[data-pair="both"]','8');
    await value('[data-pair="shared"]','2'); // type + id, no duplicate clones or different media
    await click('[data-pair="gaps"]');
    assert.equal(await $('.duet-results a').first().getAttribute('href'),mal+'/anime/7');
    await click('[data-pair="picks"]');
    assert.equal(await $('.duet-results a').first().getAttribute('href'),mal+'/anime/9');
    await click('[data-pair="planned"]');
    assert.equal(await $('.duet-results a').first().getAttribute('href'),mal+'/anime/11');
    await click('[data-pair="shared"]');
    assert.deepEqual(await $('.duet-results a').evaluateAll(as=>as.map(a=>a.pathname)),['/anime/1','/character/5']);
    assert.deepEqual(calls.slice().sort(),['/animelist/Friend/load.json?offset=0&status=7','/animelist/Reader/load.json?offset=0&status=7','/profile/Reader'].sort());
    assert(!await page.evaluate(()=>JSON.stringify(localStorage).includes('Reader')));
    await fit();
    console.log('OK · inline taste, independent MAL favorites, typed IDs, gaps, picks and mutual plans');
    // Content copied into a biography cannot stand in for the MAL header or the favorites section.
    const forged='<div class="user-profile-about"><div class="profile-about-user">'+
      user('Impostor')+favs('anime','anime',[999])+'<p>'+('Series &amp; stories. '.repeat(90))+'</p>'+
      '<div class="spoiler">Hidden ending</div><a href="https://example.org"><img src="data:,">text</a></div></div>';
    const social='<ul class="user-status"><li><span class="user-status-title">Joined</span><span class="user-status-data">Mar 2015</span></li>'+
      '<li><a href="/profile/Friend/reviews"><span class="user-status-title">Reviews</span><span class="user-status-data">12</span></a></li>'+
      '<li><a href="/profile/Other/clubs"><span class="user-status-title">Clubs</span></a></li></ul>'+
      '<h4><a href="/profile/Friend/friends">All (68)</a>Friends</h4><div class="user-friends"><a href="/profile/Aoi" title="Aoi" class="icon-friend">Aoi</a></div>'+
      '<div class="user-badges"><div class="user-badge" data-bg="https://cdn.myanimelist.net/images/badge/a.png" title="Winter"></div></div>';
    html=person('Friend',favs('anime','anime',[2]),forged).replace('<div class="user-button">',social+'<div class="user-button">');
    calls.length=0;
    await page.goto(profile);
    await value('.profile-name','Mar 2015');
    await value('.community','Reviews');
    assert.equal(await $('.community a[href*="/Other/"]').count(),0);
    assert.equal(await $('.collection-strip a').count(),1);
    assert.equal(await $('.friend-link').first().getAttribute('href'),mal+'/profile/Aoi');
    assert.equal(await $('.badge-art').count(),1);
    assert(!(await $('.about-copy').textContent()).includes('Hidden ending'));
    assert.equal(await $('.about-copy a, .about-copy img').count(),0);
    await click('.expand-bio');
    assert((await $('.about-copy').textContent()).length>800);
    assert.equal(calls.length,0);
    await page.setViewportSize({width:320,height:740});await fit();
    await $('.pair-form input').fill('Reader');
    await click('.pair-form button');
    await value('.sync-value','63%');
    await click('[data-pair="both"]');await fit();
    await page.setViewportSize({width:1280,height:820});
    console.log('OK · biography, friends, badges, community, scoped header, guest comparison and phone');
    const season=[10,11,12,13,14,15].map(i=>'<li class="btn-anime">'+link('anime',i)+'</li>').join('');
    const ranked=i=>'<li class="ranking-unit"><div class="data-image">'+link('anime',i)+'</div><div class="data">TV, 12 eps, scored 8.62</div></li>';
    const widget=(name,content)=>'<article class="widget-container"><div class="widget '+name+'">'+content+'</div></article>';
    const home='<div id="content"><div class="left-column">'+widget('seasonal','<div class="widget-header"><h2>Winter 2027 Anime</h2></div><ul>'+season+'</ul>')+
      widget('news','<div class="news-unit"><h3 class="title"><a href="/news/81">New show &lt;test&gt;</a></h3></div><div class="news-unit"><h3 class="title"><a href="https://example.org">Bad</a></h3></div>')+
      '</div><div class="right-column">'+widget('airing_ranking','<ul>'+[20,21,22,23].map(ranked).join('')+'</ul>')+widget('popular_ranking','<ul>'+[31,32,33].map(ranked).join('')+'</ul>')+'</div></div>';
    calls.length=0;html=home;await page.goto(mal+'/');
    await value('.home-view .spot-title','Title 20');
    await click('#spot-next');await value('.spot-title','Title 21');
    await click('[data-source="popular"]');await value('.spot-title','Title 31');
    assert.equal(await $('.news-feed a').first().getAttribute('href'),mal+'/news/81');
    assert.equal(await $('.news-feed a').count(),1);
    assert.equal(await $('.home-view a[href*="example.org"]').count(),0);
    assert.equal(calls.length,0);
    await click('#profile-native');
    assert.equal(await page.evaluate(()=>document.body.inert),false);
    await click('#resume');await value('.spot-title','Title 31');
    for (const suffix of ['?q=1','#comments','?mpg=profile','news/18']) {
      await page.goto('about:blank');await page.goto(mal+'/'+suffix);
      assert.equal(await $('#anime-sahne').count(),0);
      assert.equal(await $('#mpg-starting').count(),0);
    }
    html='<div id="content">Verification</div>';await page.goto(mal+'/');
    assert.equal(await $('#anime-sahne').count(),0);
    console.log('OK · home routes, native handoff, spotlight, section parsing and link safety');
    html=home;await page.goto(mal+'/');await click('#customize');
    await click('[data-layout-choice="reel"]');
    assert.equal(await $('#app').getAttribute('data-layout'),'reel');
    await click('[data-place="season"] [data-move="down"]');
    await click('[data-place="news"] input');
    await page.keyboard.press('Escape');
    assert(!await $('.portal-prefs').isVisible());
    const order=()=>$('.profile-page > [data-section]:visible').evaluateAll(es=>es.map(e=>e.dataset.section));
    assert.deepEqual(await order(),['airing','season','popular']);
    await page.reload();await value('.spot-title','Title 20');
    assert.deepEqual(await order(),['airing','season','popular']);
    assert.equal(await $('#app').getAttribute('data-layout'),'reel');
    await page.keyboard.press('/');
    await $('.portal-search input').fill('Title 21');
    assert.equal(await $('.quick-match').first().getAttribute('href'),mal+'/anime/21');
    await page.keyboard.press('Escape');await click('#customize');
    await click('[data-layout-choice="compact"]');
    await click('#reset-portal');
    assert.deepEqual(await order(),['season','airing','popular','news']);
    assert.equal(await $('#app').getAttribute('data-layout'),'wide');
    await click('#auto-home');await page.reload();
    await $('#resume').waitFor();
    assert(!await $('.home-view').isVisible());
    await click('#resume');await click('#customize');await click('#auto-home');await click('#auto-compare');
    html=user('Reader')+friend;calls.length=0;await page.goto(profile);
    await $('.pair-form').waitFor();assert.equal(calls.length,0);
    await click('#customize');await click('#auto-compare');await click('#prefs-close');
    await value('.sync-value','63%');
    console.log('OK · persistent layout, rearrange, hide, reset, instant search and opt-out');
    // A signed-in visitor gets their own list. A very long title cannot break the page.
    html=user('Reader')+home;
    const library=[entry(40,8,1),{...entry(41,0,1),num_watched_episodes:11},entry(42,0,6),
      {...entry(43,0,6),anime_media_type_string:'Movie',anime_num_episodes:1},
      {...entry(45,0,6),anime_num_episodes:0},entry(47,8,2),entry(48,9,2),entry(49,10,2),entry(50,0,4)];
    api=()=>({json:library});
    calls.length=0;await page.goto(mal+'/');
    await value('.spot-title','Show 40');
    assert.equal(await $('.my-list').getAttribute('href'),mal+'/animelist/Reader');
    await click('[data-pick="finish"]');await value('.night-pick','Show 41');
    await click('[data-pick="film"]');await value('.night-pick','Show 43');
    await click('[data-pick="short"]');await value('.night-pick','Show 42');
    await click('[data-pick="plan"]');
    const lastPick=await $('.night-pick a').first().getAttribute('href');
    await click('#reroll');
    assert.notEqual(await $('.night-pick a').first().getAttribute('href'),lastPick);
    assert.deepEqual(calls,['/animelist/Reader/load.json?offset=0&status=7']);
    assert(!await page.evaluate(()=>JSON.stringify(localStorage).includes('Show 40')));
    await page.setViewportSize({width:320,height:700});
    await fit();await click('#customize');await click('#auto-list');await click('#prefs-close');
    assert.equal(await $('.night-pick:visible').count(),0);
    await page.keyboard.press('/');await $('.portal-search input').fill('Show 40');
    assert.equal(await $('.quick-match').count(),0);
    await page.keyboard.press('Escape');
    calls.length=0;await page.reload();await value('.spot-title','Title 20');
    assert.equal(calls.length,0);
    await page.setViewportSize({width:1360,height:850});await click('#customize');await click('#auto-list');
    await value('.spot-title','Show 40');
    console.log('OK · personal spotlight, next episode, movie, quick series, no repeat, no saved scores, opt-out');
    // Your own profile has a taste breakdown instead of an identity comparison.
    html=user('FRIEND')+friend;calls.length=0;
    await page.goto(profile);await value('.taste-map','Adventure');
    assert.equal(await $('.duet-panel').count(),0);
    assert.equal(calls.length,1);
    assert.equal(await $('.genre-key').first().getAttribute('data-count'),'5');
    await click('[data-rating="9"]');await value('.taste-samples','Show 48');
    assert.equal(await $('.taste-samples .duet-row').count(),1);
    await click('.genre-key');await value('.taste-samples','Show 49');
    await page.setViewportSize({width:320,height:720});await fit();
    await page.setViewportSize({width:1360,height:850});
    console.log('OK · own profile, score histogram and genre drill-down exclude plans and unwatched drops');
    // Partial, cancelled and conflicting identities. Keep visible matches separate from scoring.
    const rows300=Array.from({length:300},(_,i)=>entry(1000+i,8));
    calls.length=0;html=user('Reader')+friend;
    api=(name,start)=>({json:start?[entry(1,name==='Reader'?7:10)]:rows300});
    await page.goto(profile);await value('.sync-value','100%');
    await value('[data-pair="both"]','301');
    assert.equal(calls.filter(q=>q.includes('offset=300')).length,2);
    api=(name,start)=>({json:start?[rows300[0]]:rows300});
    await page.reload();await value('.duet-core','complete lists');
    await value('[data-pair="shared"]','2');
    assert.equal(await $('.sync-value').count(),0);
    html=user('Reader')+person('Friend','', '', '350');
    api=(name,start)=>({json:theirs});await page.reload();await value('.duet-core','complete lists');
    html=user('Reader')+friend;
    other='<div>Denied</div>';api=(name)=>({json:name==='Reader'?mine:theirs});
    await page.reload();await value('.sync-value','63%');await value('.shared-favorites','unavailable');
    other=reader;
    api=()=>({json:mine.slice(0,4)});await page.reload();await value('.sync-value','—');
    api=name=>({json:mine.slice(0,6).map(r=>({...r,score:name==='Reader'?1:10}))});
    await page.reload();await value('.sync-value','0%');
    for (const header of [user('Reader')+user('Other'),user('Reader')+'<a id="malLogin" href="/login.php">Sign in</a>']) {
      html=header+friend;calls.length=0;await page.reload();await $('.pair-form').waitFor();assert.equal(calls.length,0);
    }
    html=user('Reader')+friend;
    let finishSlow;
    const slow=new Promise(resolve=>finishSlow=resolve);
    api=async()=>{await slow;return {json:rows300};};
    calls.length=0;await page.reload();await value('.duet-core','Comparing');
    await click('#profile-native');finishSlow();
    await page.waitForTimeout(130);
    assert(!calls.some(q=>q.includes('offset=300')));
    api=name=>({json:name==='Reader'?mine:theirs});
    await click('#resume');await value('.sync-value','63%');
    html=user('Reader')+friend+'<div id="qc-cmp2-main"><div role="dialog" hidden></div><div id="live-dialog" role="dialog">Consent</div></div>';
    calls.length=0;await page.reload();await $('#anime-sahne').waitFor({state:'attached'});
    assert.equal(calls.length,0);assert(!await page.evaluate(()=>document.body.inert));
    await page.locator('#live-dialog').evaluate(el=>el.remove());
    await value('.sync-value','63%');
    console.log('OK · complete paging, mismatched total, partial favorite data, privacy, identity, cancel, consent');
    html=home;await page.goto(mal+'/');await value('.spot-title','Title 20');
    await click('#spot-heart');await value('.toast','Added to favorites');
    await click('#customize');await click('[data-place="saved"] input');await click('#prefs-close');
    await value('.local-shelf','Title 20');
    await page.reload();await value('.local-shelf','Title 20');
    await click('#spot-heart');await value('.toast','Removed from favorites');
    await click('#undo');await value('.local-shelf','Title 20');
    await page.goto(mal+'/animelist/Reader');
    await page.goto(mal+'/');await click('#customize');
    await $('.portal-prefs select').selectOption('tr');await value('#customize','Özelleştir');
    await value('.local-shelf','Title 20');
    console.log('OK · home favorites, cross-load persistence, undo and Turkish home');
    await page.evaluate(()=>localStorage.removeItem('anime-sahne.language'));
    const rec='<div class="spaceit borderClass"><table><tr><td>'+link('anime',10)+'</td><td>'+link('anime',12)+'</td></tr></table></div>';
    html=home.replace('</article>', '</article>'+widget('recommendations',rec)+widget('anime_discussions',
      '<h3 class="discussions_h3"><a href="/forum/?topicid=11">Favorite ending</a></h3><h3 class="discussions_h3"><a href="//example.org/forum/?topicid=9">Bad link</a></h3>'));
    await page.reload();await value('.rec-row','Title 12');
    assert.deepEqual(await $('.rec-row a').evaluateAll(es=>es.map(e=>e.pathname)),['/anime/10','/anime/12']);
    assert.equal(await $('.topic-link:visible').count(),0);
    await click('#customize');await click('[data-place="topics"] input');await click('#prefs-close');
    assert.equal(await $('.topic-link').count(),1);
    assert.equal(await $('.topic-link').getAttribute('href'),mal+'/forum/?topicid=11');
    console.log('OK · MAL recommendation pairs and opt-in discussions without off-site links');
    await page.goto(mal+'/');await click('#customize');await click('[data-layout-choice="reel"]');await click('#prefs-close');
    await click('[data-source="season"]');await value('.spot-title','Title 10');
    const zone=await $('.spot-frames').boundingBox();
    const x=zone.x+zone.width*.58,y=zone.y+zone.height*.6;
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x-420,y,{steps:18});await page.mouse.up();await page.waitForTimeout(510);
    assert.equal(page.url(),mal+'/');
    assert.notEqual(await $('.spot-title').textContent(),'Title 10');
    await click('[data-source="season"]');
    await $('#spot-next').focus();await page.keyboard.press('ArrowRight');await value('.spot-title','Title 11');
    await page.emulateMedia({reducedMotion:'reduce'});
    await click('#spot-next');await value('.spot-title','Title 12');
    assert.equal(await $('.spot-frames').evaluate(el=>el.getAnimations({subtree:true}).filter(a=>a.playState==='running').length),0);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.setViewportSize({width:320,height:670});await fit();
    await click('#customize');await click('[data-layout-choice="compact"]');await click('#prefs-close');await fit();
    await page.setViewportSize({width:1350,height:850});
    console.log('OK · pointer drag, no accidental navigation, keyboard, reduced motion and compact phone view');
    await page.setViewportSize({width:320,height:710});await click('#portal-menu');
    assert(await $('.portal-nav a[href="https://myanimelist.net/anime/season"]').isVisible());
    await page.keyboard.press('Escape');assert(!await $('.portal-nav a[href="https://myanimelist.net/anime/season"]').isVisible());
    assert(await $('.home-view').isVisible());
    html=user('Reader')+friend;await page.goto(profile);await value('.sync-value','63%');
    assert((await $('.shared-covers').boundingBox()).y<(await $('.duet-actions').boundingBox()).y);
    await click('#portal-menu');assert(await $('.my-list').isVisible());
    await click('#portal-find');assert(!await $('.my-list').isVisible());await page.keyboard.press('Escape');
    await fit();
    console.log('OK · mobile shortcuts, Escape closes only the menu, shared posters stay above filters');
    await page.setViewportSize({width:1360,height:850});
    html=user('Reader')+person('Friend',favs('character','character',[5])).replace('animelist/Friend','mangalist/Friend');
    calls.length=0;await page.reload();await value('[data-pair="shared"]','1');
    assert.deepEqual(calls,['/profile/Reader']);assert.equal(await $('.sync-value').count(),0);
    assert.equal(await $('.loading-text').count(),0);
    await click('[data-pair="shared"]');await value('.duet-results','Name 5');
    console.log('OK · visible MAL favorites on manga-only profiles without anime list requests');
    const unknown=user('Reader')+'<input id="topSearchText"><div id="content"><article class="widget-container"><p>Original feed</p></article></div>';
    await page.evaluate(()=>localStorage.removeItem('mpg.homeLayout')); // Reset the opt-in favorites shelf.
    html=unknown;api=()=>({json:[entry(77,8,2)]});await page.goto(mal+'/');
    await value('.home-fallback','No shelves to show');
    await click('.home-fallback button');assert(!await page.evaluate(()=>document.body.inert));
    await value('.widget-container','Original feed');
    api=()=>({json:library});await page.reload();await value('.spot-title','Show 40');
    await click('#customize');await click('#auto-list');await value('.home-fallback','No shelves to show');
    assert.equal(await $('.spot-title').textContent(),'');
    assert.equal(await $('.spot-frames a,.spot-frames img').count(),0);
    await click('#auto-list');await value('.spot-title','Show 40');
    html=user('Reader')+home;api=()=>({json:library});await page.reload();await value('.spot-title','Show 40');
    await page.keyboard.press('/');await $('.portal-search input').fill('Show 40');
    await value('.quick-match','Show 40');
    await click('#customize');await click('#auto-list');await page.keyboard.press('/');
    assert.equal(await $('.quick-match').count(),0);
    assert.equal(await $('.portal-search input').inputValue(),'');
    await page.goto(mal+'/');await click('#customize');await click('#auto-list');await value('.spot-title','Show 40');
    // Test the userscript in its own page context so simulated storage errors
    // affect the same JS world as the code under test.
    const solo=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
    try {
      const p=await solo.newPage();
      p.setDefaultTimeout(4500);
      await p.addInitScript({path:path.join(ext,'MAL-Poster-Gallery.user.js')});
      let requests=0;
      await p.route('**/*',r=>{
        if (r.request().resourceType()==='document') return r.fulfill({contentType:'text/html;charset=utf-8',body:user('Reader')+home});
        if (r.request().url().includes('/load.json')) {requests++;return r.fulfill({json:library});}
        return r.abort();
      });
      await p.goto(mal+'/');await p.locator('.night-pick').waitFor();
      await p.evaluate(()=>{Storage.prototype.setItem=function(){throw new DOMException('Blocked','SecurityError');};});
      await p.locator('#customize').click();await p.locator('#auto-list').click();
      await p.locator('.pref-alert').filter({hasText:'only apply'}).waitFor();
      await p.locator('#prefs-close').click();await p.locator('#profile-native').click();await p.locator('#resume').click();
      await p.waitForTimeout(150);
      assert.equal(requests,1);
    } finally {await solo.close();}
    console.log('OK · unknown widget fallback, hidden search cleanup, per-tab opt-out when storage is blocked');
    // The automatic comparison supplies the breakdown, including on slow lists.
    let release;
    const gate=new Promise(resolve=>{release=resolve;});
    api=async name=>{await gate;return {json:name==='Reader'?mine:theirs};};
    html=user('Reader')+friend;other=reader;calls.length=0;
    await page.goto(profile);
    await value('.taste-map','Reading the anime list');
    assert.equal(await $('.taste-content button').count(),0);
    release();await value('.sync-value','63%');await value('.taste-map','Adventure');
    assert.equal(calls.filter(q=>q.includes('/Friend/load.json')).length,1);
    await click('[data-pair="both"]');await click('.pair-options button');
    assert.equal(await $('.duet-summary a,.duet-results a').count(),0);
    assert.equal(await $('.pair-form input').inputValue(),'');
    console.log('OK · delayed comparison supplies one profile breakdown, changing user clears hidden rows');
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
