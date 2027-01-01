// Isolated MV3 tests. All requests, including writes, end in the local route handler.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const ext=path.resolve(__dirname,'..'),mal='https://myanimelist.net',url='/anime/87/Orbit';
const title='<h1 class="title-name">Orbit</h1>';
const hero='<link rel="canonical" href="'+mal+url+'">'+title+'<div id="content"><div class="leftside"><img itemprop="image" data-src="https://cdn.myanimelist.net/images/anime/2/25.jpg"><div><span class="dark_text">Episodes:</span> 12</div></div><p itemprop="description">Across the stars.</p></div>';
async function main(){
 const browser=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try{
  const p=await browser.newPage(),q=s=>p.locator(s),click=s=>q(s).first().click(),errors=[],writes=[];
  p.setDefaultTimeout(2500);p.on('pageerror',e=>errors.push(e.message));
  let user='Reader',entry=[1,4,8],mode='',html='',id=87,extra='';
  function info(){
   const [status,watched,score]=entry;
   return '<meta name="csrf_token" content="example"><a class="header-profile-link" href="/profile/'+user+'">Me</a>'+hero+
    '<div id="addtolist"><input id="myinfo_anime_id" value="'+id+'"><input id="myinfo_curstatus" value="'+(status||'')+'"><span id="curEps">12</span>'+
    '<select id="myinfo_status"><option value="'+(status||1)+'"></option></select><select id="myinfo_score"><option value="'+score+'"></option></select>'+
    '<input id="myinfo_watchedeps" value="'+watched+'">'+extra+(status?'':'<button class="js-anime-add-button"></button>')+'</div>';
  }
  await p.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.method()==='POST'){
    const data=JSON.parse(req.postData());writes.push([u.href,data]);
    if(mode!=='reject')entry=[data.status,data.num_watched_episodes,data.score];
    if(mode==='lost')return r.abort();
    return r.fulfill({json:{},status:mode==='reject'?403:200});
   }
   if(u.origin!==mal)return r.abort();
   return r.fulfill({contentType:'text/html; charset=utf-8',body:req.isNavigationRequest()&&html?html:info()});
  });
  const go=s=>p.goto(mal+s),open=async()=>{await click('#show-manage');await q('#mpg-episodes').waitFor();};
  const fit=()=>q('#scroll').evaluate(e=>e.scrollWidth<=e.clientWidth+1);
  await go(url);await q('#show-manage').waitFor();
  if(await q('.intro-screen').isVisible())await p.keyboard.press('Escape');
  await open();await click('#mpg-plus');await click('[data-rating="9"]');
  assert.equal(writes.length,0);await q('#mpg-save').evaluate(el=>el.click());assert.equal(writes.length,0);
  await click('#mpg-save');await q('.list-editor').waitFor({state:'detached'});
  assert.deepEqual(writes,[[mal+'/ownlist/anime/edit.json',{anime_id:87,status:1,score:9,num_watched_episodes:5,csrf_token:'example'}]]);
  assert.match(await q('#show-manage').textContent(),/5/);
  await open();await q('#mpg-episodes').fill('13');assert(await q('#mpg-save').isDisabled());
  await p.keyboard.press('Escape');assert(await q('#show-manage').isVisible());
  console.log('OK · explicit save only, score and episode round trip, bounds and cancel');
  for(const variant of ['other','changed','wrong','duplicate']){
   id=87;user='Reader';entry=[1,5,9];await open();await click('#mpg-plus');
   if(variant==='other')user='Someone';else if(variant==='changed')entry[1]=8;else if(variant==='duplicate')extra='<input id="myinfo_score" value="2">';else id=88;
   await click('#mpg-save');await q('.edit-error').waitFor();await p.keyboard.press('Escape');
  }
  assert.equal(writes.length,1);console.log('OK · account, conflict and target mismatch block writes');
  id=87;extra='';entry=[0,0,0];mode='reject';await go(url);await open();await click('#mpg-plus');await click('#mpg-save');
  await q('.edit-error').waitFor();assert.equal(writes[1][0],mal+'/ownlist/anime/add.json');
  await p.keyboard.press('Escape');mode='lost';await open();await click('#mpg-plus');await click('#mpg-save');
  await q('.list-editor').waitFor({state:'detached'});assert.equal(writes.length,3);
  console.log('OK · add vs edit, no false success or repeated POST after lost response');
  const row={anime_id:87,anime_title:'Orbit',anime_num_episodes:12,num_watched_episodes:1,status:1,score:0,anime_image_path:'https://cdn.myanimelist.net/images/anime/2/25.jpg'};
  html='<body data-owner="1" data-owner-name="Reader"><table class="list-table" data-items=\''+JSON.stringify([row])+'\'></table>';
  await go('/animelist/Reader');await q('.tile').first().hover();await click('.edit-entry');await click('#mpg-plus');await click('[data-rating="8"]');await click('#mpg-save');
  await q('.list-editor').waitFor({state:'detached'});assert.equal(entry[1],2);
  await q('.tile').first().hover();assert.match(await q('.tile .episodes').textContent(),/2 \/ 12/);
  assert.match(await q('.tile .personal').textContent(),/8\/10/);
  assert.match(await q('.tile .track .fill').getAttribute('style'),/16\.6/);
  await go('/animelist/Someone');await q('.tile').first().waitFor();assert.equal(await q('.edit-entry').count(),0);
  console.log('OK · edit from own poster only');
  html=title+'<div id="content"><div class="review-element"><div class="tags"><div class="tag recommended">Recommended</div></div><div class="text">First <span class="js-visible">...</span><span class="js-hidden">last<br>line</span></div><div class="rating"><span class="num">9</span></div></div>'+
    '<div class="review-element"><div class="tags"><div class="tag not-recommended">Not Recommended</div><span class="tag">Spoiler</span></div><div class="text">Secret</div></div></div>';
  await go(url+'/reviews');await q('.read-review').first().waitFor();
  assert.equal(await q('.read-review').count(),2);assert(!/Secret/.test(await q('.reading').innerText()));
  await click('.read-review:last-child .read-more');assert.match(await q('.reading').innerText(),/Secret/);
  await click('[data-verdict="recommended"]');assert.equal(await q('.read-review:visible').count(),1);
  console.log('OK · compact reviews, hidden spoilers, verdict filter');
  html='<h1>Anime</h1><div id="content"><div class="forum-board"><a href="/forum/?board=2" class="forum-board-title">Anime</a><a class="topic-title-link" href="/forum/?topicid=7">Orbit</a></div></div>';
  await go('/forum/');await click('.reading a[href$="board=2"]');
  html='<h1>Anime</h1><div id="content"><table><tr><td class="forum_boardrow1"><a href="/forum/?topicid=7">Orbit</a><small><a href="/forum/?topicid=7&show=50">2</a></small></td></tr></table></div>';
  await go('/forum/?board=2');await q('.read-topic').waitFor();
  html='<h1>Orbit</h1><div id="content"><div class="forum-topic-message" data-id="42"><div class="message-header"><a class="js-message-permlink" href="/forum/?goto=post&topicid=7&id=42">1</a></div><div class="content"><div class="body">Hello<div class="spoiler"><span class="spoiler_content">Secret</span></div><a href="javascript:foo()">Bad</a>'+('test'.repeat(90))+'</div><div class="sig">Ignore</div></div></div></div>';
  await click('.read-topic a');await q('.read-post').waitFor();assert(!/Secret|Ignore/.test(await q('.reading').innerText()));
  assert.equal(await q('.read-post a[href^="javascript"]').count(),0);
  await click('.read-number');assert.equal(new URL(p.url()).search,'?topicid=7');assert(await q('.reading').isVisible());
  await click('.read-post summary');assert.match(await q('.reading').innerText(),/Secret/);
  await p.setViewportSize({width:360,height:740});assert(await fit());
  console.log('OK · directory to board to post, safe links, mobile, spoilers');
  for(const route of ['/forum/?action=post','/forum/?topicid=7&show=-50','/forum/?topicid=7#msg42','/reviews.php?action=add','/forum/?topicid=7&topicid=8','/forum/']){
   await go(route);assert.equal(await q('#anime-sahne').count(),0);assert(!await p.evaluate(()=>document.body.inert));
  }
  assert.deepEqual(errors,[]);console.log('OK · unsupported and mismatched pages stay on MAL');
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e.stack.slice(0,600));process.exitCode=1;});
