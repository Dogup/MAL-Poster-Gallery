// A temporary Chromium profile. No requests leave the test router.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const ext=path.resolve(__dirname,'..'),mal='https://myanimelist.net',base='/anime/87/Orbit';
async function run(){
 const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,hasTouch:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try{
  const p=await ctx.newPage(),q=s=>p.locator(s),click=s=>q(s).first().click(),go=s=>p.goto(mal+s),errors=[],posts=[],reads=[];
  p.setDefaultTimeout(3200);p.on('pageerror',e=>errors.push(e.message));
  let mode='',who='Reader',voted=false;
  const pic='https://cdn.myanimelist.net/images/anime/2/25.jpg';
  const user=()=>who?'<meta name="csrf_token" content="example"><a class="header-profile-link" href="/profile/'+who+'">Profile</a>':'';
  const page=html=>user()+'<h1>Orbit</h1><div id="content">'+html+'</div>';
  const thread=result=>page('<div class="forum timeline"><input id="memId" value="12"><input id="topicId" value="7"><input id="topicLocked" value="'+(mode==='locked'?1:0)+'"><div class="topic-poll"><div class="topic-poll-question">Best arc?</div>'+
    ['Moon','Sun'].map((s,i)=>'<div class="topic-poll-option"><div class="vote">'+(result?'<div class="topic-poll-choice" data-id="'+(20+i)+'">'+s+'</div></div><div class="ratio">'+(i?20:80)+'%</div><div class="number">'+(i?2:8)+'</div>':
    '<button class="topic-poll-button js-topic-poll-vote" data-id="'+(20+i)+'">'+(mode==='switch'?'Mars':s)+'</button></div>')+'</div>').join('')+
    '<div class="topic-poll-option total"><div class="number">'+(result?'10 votes':'')+'</div></div></div><div class="forum-topic-message" data-id="42"><div class="message-header"><a class="js-message-permlink" href="/forum/?goto=post&topicid=7&id=42">1</a></div><div class="content"><div class="body">Good episode</div></div></div></div>');
  const board=()=>page('<a class="btn-forum" href="?action=post&anime_id='+(mode==='wrong'?88:87)+'">Create New Topic</a><table><tr><td class="forum_boardrow1"><a href="/forum/?topicid=7">Orbit</a></td></tr></table>');
  const list=()=>'<body data-owner-name="Pilot"><table class="list-table" data-items="'+JSON.stringify([87,88].map(id=>({anime_id:id,anime_title:'Orbit '+id,anime_image_path:pic,anime_score_val:8.4,genres:[{name:'Drama'}],status:1,num_watched_episodes:4,anime_num_episodes:12}))).replaceAll('"','&quot;')+'"></table></body>';
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url()),args=u.searchParams;
   if(u.origin!==mal)return r.abort();
   const send=body=>r.fulfill({body,contentType:'text/html; charset=utf-8'});
   if(req.method()==='POST'){
    posts.push([u.pathname,Object.fromEntries(new URLSearchParams(req.postData()))]);
    if(mode==='lost')return r.abort();
    if(u.pathname==='/forum/7/vote/option'){voted=true;return r.fulfill({json:{}})}
    return send(page('Topic saved'));
   }
   reads.push(u.pathname);
   if(args.has('action'))return send(page('<form method="post" '+(mode==='reply'?'action="/forum/?action=reply&topicid=77"':'')+'><input name="topicTitle" type="text"><textarea name="message"></textarea><button '+(mode==='other'?'formaction="/forum/?action=post&anime_id=88"':'')+'>Publish</button></form>'));
   if(args.has('animeid'))return send(board());
   if(args.has('topicid'))return send(thread(voted||args.has('pollresults')));
   if(u.pathname.startsWith('/animelist/'))return send(list());
   if(u.pathname==='/anime/87')return send('<link rel="canonical" href="'+mal+base+'">'+page('<p itemprop="description">A lunar mission.</p>'));
   return send(page('<a href="/manga/87"><img alt="Book" style="width:80px;height:100px"></a><a href="'+base+'"><img alt="Orbit" style="width:80px;height:100px"></a>'));
  });
  const topic='/forum/?topicid=7',boardURL='/forum/?animeid=87';
  await go(topic);await q('.poll-results').first().waitFor();
  if(await q('.intro-screen').isVisible())await p.keyboard.press('Escape');
  await click('.poll-results');await q('.poll-meter').first().waitFor();assert.equal(posts.length,0);
  await click('.poll-back');await click('.poll-option');assert.equal(posts.length,0);
  await click('.poll-submit');await q('.poll-meter').first().waitFor();
  assert.deepEqual(posts,[['/forum/7/vote/option',{option_id:'20',csrf_token:'example'}]]);
  assert.match(await q('.read-poll').innerText(),/10 votes/);console.log('OK · results, selection, explicit vote and readback');
  voted=false;
  for(const change of ['switch','account','locked','lost']){
   mode='';who='Reader';await go(topic);await click('.poll-option');mode=change;
   if(change==='account')who='Other';
   await click('.poll-submit');await q('.read-poll [role=status]').filter({hasText:/unconfirmed|verify/i}).waitFor();
   assert.equal(posts.length,change==='lost'?2:1);assert.ok(await q('.poll-submit').isDisabled());
  }
  mode='';who='';await go(topic);await q('.read-poll a[href*="login"]').waitFor();assert.equal(posts.length,2);
  console.log('OK · no retries or votes after identity, question or lock changes');
  who='Reader';await go(boardURL);await click('.new-topic');const f=p.frameLocator('.review-form');
  await f.locator('input').fill('Orbit news');await f.locator('textarea').fill('A new season');
  await click('.writing-window .quick-close');await click('.new-topic');
  await f.locator('textarea').waitFor();assert.equal(await f.locator('textarea').inputValue(),'A new season');
  assert.equal(await f.locator('input').inputValue(),'Orbit news');assert.equal(posts.length,2);
  await f.locator('button').click();await f.getByText('Topic saved').waitFor();assert.equal(posts.length,3);
  assert.equal(p.url(),mal+boardURL);mode='wrong';await go(boardURL);await q('.read-topic').waitFor();assert.equal(await q('.new-topic').count(),0);
  for (mode of ['reply','other']) {
   await go(boardURL);await click('.new-topic');
   await q('.writing-window .post-notice a').waitFor();assert.equal(await q('iframe:visible').count(),0);
  }
  mode='';await go(boardURL);await click('.new-topic');
  await f.locator('button').evaluate(el=>el.setAttribute('formaction','/forum/?action=post&anime_id=88'));
  await f.locator('button').click();await q('.writing-window .post-notice a').waitFor();
  assert.equal(posts.length,3);
  console.log('OK · board target, native form, draft and deliberate topic submit');
  await go('/animelist/Pilot');const card=q('.tile .poster').first();await card.waitFor();let n=reads.length;await card.hover();
  await q('.quick-view').waitFor();assert.equal(reads.length,n);assert.match(await q('.quick-view').innerText(),/Drama/);
  await q('.tile .poster').nth(1).hover();await q('.quick-title').filter({hasText:'Orbit 88'}).waitFor();
  await card.hover();await q('.quick-title').filter({hasText:'Orbit 87'}).waitFor();
  assert.equal(await q('.quick-view').count(),1);
  await click('.quick-more');await q('.quick-view p').waitFor();assert.match(await q('.quick-view').innerText(),/lunar mission/);
  await p.keyboard.press('Escape');await q('.quick-view').waitFor({state:'detached'});await q('#app').waitFor();
  console.log('OK · poster metadata, no requests on hover, explicit synopsis, Escape');
  await go('/anime.php?q=Orbit');await q('img[alt=Book]').hover();await p.waitForTimeout(500);assert.equal(await q('.quick-view').count(),0);
  await q('img[alt=Orbit]').hover();await q('.quick-view').waitFor();assert.equal(await p.evaluate(()=>document.body.inert),false);
  await p.keyboard.press('Escape');await q('.quick-view').waitFor({state:'detached'});assert.equal(posts.length,3);
  assert.deepEqual(errors,[]);console.log('OK · native search, manga exclusion, page remains usable');
 }finally{await ctx.close()}
}
run().catch(e=>{console.error(e.stack.slice(0,650));process.exitCode=1});