// Offline browser checks for publishing boundaries and catalog shortcuts.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const ext=path.resolve(__dirname,'..'),mal='https://myanimelist.net',series='/anime/87/Orbit';
async function run(){
 const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try{
  const p=await ctx.newPage(),q=s=>p.locator(s),click=s=>q(s).first().click(),go=s=>p.goto(mal+s),errors=[],posts=[],requests=[];
  p.setDefaultTimeout(4200);p.on('pageerror',e=>errors.push(e.message));
  const poster=(id,name)=>'<div class="seasonal-anime"><h2><a href="/anime/'+id+'/Orbit">'+name+'</a></h2><div class="video"><a href="/anime/'+id+'/Orbit/video">PV</a></div><span class="js-score">8.5</span><div class="info"><span class="item">Jan 5</span><span class="item">12 eps, 24 min</span></div><div class="synopsis"><p class="preline">A trip to '+name+'</p></div><div class="property"><span class="caption">Studio</span><span class="item">Yonder</span></div><span class="genre">Drama</span></div>';
  const msg=(id,body)=>'<div class="forum-topic-message message" data-id="'+id+'" data-user="Pilot"><div class="message-header"><a class="js-message-permlink" href="/forum/?goto=post&topicid=7&id='+id+'">'+id+'</a></div><div class="username"><a href="/profile/Pilot">Pilot</a></div><div class="content"><div class="body">'+body+'</div></div></div>';
  let reader='Reader',locked='',mode='';
  const account=()=>'<meta name="csrf_token" content="example"><a class="header-profile-link" href="/profile/'+reader+'">Me</a>';
  const thread=()=>account()+'<h1>Episode 2</h1><div id="content"><div class="forum timeline"><input id="memId" value="12"><input id="topicId" value="7"><input id="totalReplies" value="49"><input id="topicLocked" value="'+locked+'"><button class="js-timeline-reply-submit">Reply</button>'+msg(42,'First thought<div class="spoiler">Secret</div>')+'</div></div>';
  const form=()=>mode==='missing'?account()+'<div id="content">Not eligible</div>':account()+'<div id="content"><form class="js-write_a_review" method="post" action="/myreviews.php?seriesid=87&go=write"><input name="review_type" value="anime" type="hidden"><textarea id="review_text" name="content" required></textarea><button type="submit">Submit review</button></form></div>';
  let saved=4;const changes=[];
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());requests.push(u.pathname);
   if(u.origin!==mal)return r.abort();
   if(req.method()==='POST'){
    if(u.pathname==='/ownlist/anime/edit.json'){
      const change=JSON.parse(req.postData());changes.push(change);saved=change.num_watched_episodes;
      return r.fulfill({json:{}});
    }
    posts.push([u.pathname+u.search,Object.fromEntries(new URLSearchParams(req.postData()))]);
    if(mode==='lost')return r.abort();
    if(u.pathname==='/myreviews.php')return r.fulfill({body:account()+'<div id="content">Review queued for moderation</div>',contentType:'text/html'});
    return r.fulfill({json:{msg_id:43,html:msg(43,'New reply').replaceAll('Pilot','Reader')}});
   }
   const html=u.pathname==='/anime/season'?account()+'<div id="content"><div class="seasonal-anime-list">'+poster(87,'Orbit')+poster(88,'Moon')+'</div></div>':
    u.pathname==='/anime/87'?account()+'<div id="addtolist"><input id="myinfo_anime_id" value="87"><input id="myinfo_curstatus" value="1"><input id="myinfo_status" value="1"><input id="myinfo_watchedeps" value="'+saved+'"><input id="myinfo_score" value="8"></div>':
    u.pathname.endsWith('/video')?'<div id="content"><div class="video-promotion"><a class="promotion" href="https://www.youtube-nocookie.com/embed/abcdefghijk?foo=1"><span class="title">Trailer</span></a></div></div>':
    u.pathname==='/myreviews.php'?form():u.pathname.endsWith('/reviews')?account()+'<h1>Orbit</h1><div id="content"><a href="/myreviews.php?seriesid=87&go=write">Write a Review</a><div class="review-element"><div class="text">Nice</div></div></div>':thread();
   return r.fulfill({body:html,contentType:'text/html; charset=utf-8'});
  });
  await go('/anime/season');const cards=q('.catalog-grid .shelf-link');await cards.first().waitFor();
  const n=requests.length;await cards.first().hover();await q('.quick-view').waitFor();
  assert.match(await q('.quick-view').innerText(),/Yonder/);assert.match(await q('.quick-view').innerText(),/12/);
  await q('.quick-view').hover();assert.equal(requests.length,n);
  await click('.quick-trailer');await q('.show-player iframe').waitFor();await p.keyboard.press('Escape');await q('.show-player').waitFor({state:'detached'});
  await click('.quick-heart');await q('.quick-heart[aria-pressed=true]').waitFor();
  await p.keyboard.press('Escape');assert.equal(await q('.quick-view:visible').count(),0);
  await cards.last().focus();await q('.quick-view').waitFor();assert.match(await q('.quick-view').innerText(),/Moon/);
  await q('.catalog-filter input').fill('Orbit');assert.equal(await q('.quick-view:visible').count(),0);
  await p.setViewportSize({width:360,height:780});await click('.quick-open');await q('.quick-heart[aria-pressed=true]').waitFor();
  const b=await q('.quick-view').boundingBox();assert(b.x>=0&&b.x+b.width<=360&&b.y>=0&&b.y+b.height<=780);
  assert.equal(posts.length,0);console.log('OK · no hover requests, local heart, keyboard, filter and mobile');
  await click('.quick-edit');await click('#mpg-plus');await click('#mpg-save');
  await q('.list-editor').waitFor({state:'detached'});assert.equal(changes.length,1);
  assert.equal(changes[0].anime_id,87);assert.equal(saved,5);assert.equal(p.url(),mal+'/anime/season');
  await p.keyboard.press('Escape');await click('.quick-open');assert.match(await q('.quick-edit').textContent(),/5/);
  console.log('OK · edit progress from the small-screen preview and reopen without navigation');
  await go('/forum/?topicid=7');await click('.post-quote');const draft=q('.post-composer textarea');
  assert.equal(await q('.post-source blockquote').textContent(),'First thought');
  assert(!/Secret/.test(await draft.inputValue()));await draft.press('End');await draft.pressSequentially('New reply');
  await click('.post-preview');assert.equal(posts.length,0);await click('.post-preview');
  await p.keyboard.press('Escape');await click('.post-quote');assert.match(await draft.inputValue(),/New reply/);
  await q('.post-send').evaluate(e=>e.click());assert.equal(posts.length,0);
  reader='Another';await click('.post-send');await q('.post-notice.error').waitFor();assert.equal(posts.length,0);
  reader='Reader';await p.keyboard.press('Escape');await click('.post-reply');assert.match(await draft.inputValue(),/@Pilot/);
  await draft.fill('@Pilot New reply');await click('.post-send');await q('.read-post[data-message="43"]').waitFor();
  assert.equal(posts.length,1);assert.equal(posts[0][0],'/includes/ajax.inc.php?t=82');
  assert.deepEqual(posts[0][1],{topicId:'7',parentId:'42',messageText:'@Pilot New reply',totalReplies:'49',csrf_token:'example'});
  console.log('OK · quote without spoiler, separate drafts, preview, account gate, exact reply payload');
  await click('.post-new');await draft.fill('Uncertain');mode='lost';await click('.post-send');await q('.post-notice.error').waitFor();
  assert.equal(posts.length,2);assert(await q('.post-send').isDisabled());assert.equal(await draft.inputValue(),'Uncertain');
  await p.keyboard.press('Escape');await click('.post-new');assert(await q('.post-send').isDisabled());assert.equal(posts.length,2);
  locked='1';await go('/forum/?topicid=7');await q('.read-post').waitFor();assert.equal(await q('.post-new:enabled').count(),0);
  locked='';mode='';await go('/forum/?topicid=7');await click('.post-quote');await draft.fill('My thoughts');await click('.post-send');
  await q('.read-post[data-message="43"]').waitFor();
  assert.equal(posts.at(-1)[1].messageText,'[quote=Pilot message=42]First thought[/quote]\nMy thoughts');
  console.log('OK · no replay on lost response or locked topic');
  mode='';await go(series+'/reviews');await click('.write-review');
  const frame=p.frameLocator('.review-window iframe');await frame.locator('#review_text').fill('Original test review');
  await frame.locator('form').evaluate(el=>el.addEventListener('submit',e=>e.preventDefault()));
  await frame.locator('button').click();assert.equal(posts.length,3);
  await click('.review-window .quick-close');await click('.write-review');
  await click('.review-window .post-notice button');assert.equal(await frame.locator('#review_text').inputValue(),'Original test review');
  assert.equal(posts.length,3);await frame.locator('button').click();
  await frame.getByText('Review queued for moderation').waitFor();
  assert.equal(posts.length,4);assert.equal(posts[3][1].content,'Original test review');assert.equal(p.url(),mal+series+'/reviews');
  await click('.review-window .quick-close');mode='missing';await click('.write-review');
  await q('.review-window .post-notice a').waitFor();
  assert.equal(await q('.review-rescue').inputValue(),'Original test review');assert.equal(posts.length,4);
  assert.deepEqual(errors,[]);console.log('OK · live form interaction inside gallery, explicit submission and in-place response');
 }finally{await ctx.close()}
}
run().catch(e=>{console.error(e.stack.slice(0,550));process.exitCode=1});
