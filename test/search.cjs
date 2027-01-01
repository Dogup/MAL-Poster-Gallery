// Offline search and appearance tests. Nothing reaches MAL or Google.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const ext=path.resolve(__dirname,'..'),mal='https://myanimelist.net';
(async()=>{
 const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try{
  const p=await ctx.newPage(),q=s=>p.locator(s),click=s=>q(s).first().click(),go=s=>p.goto(mal+s);
  p.setDefaultTimeout(3100);
  const errors=[],fonts=[],reads=[];p.on('pageerror',e=>errors.push(e.message));
  const form='<form id="advancedsearch"><input name="q"><select name="type"><option value="1">TV</option></select><select name="sy"><option value="2011">2011</option></select><input name="genre[]" value="1" type="checkbox"><p>Action (52)</p></form>';
  const page=html=>'<div id="content">'+form+html+'</div>';
  const row=(name,id,year='11',score='8.32')=>'<tr><td><a data-l-content-type="anime" href="/anime/'+id+'/Orbit"><img alt="'+name+'" data-src="https://cdn.myanimelist.net/images/anime/1/2.jpg"></a></td><td><div class="title"><a href="/anime/'+id+'/Orbit"><strong>'+name+'</strong></a></div><div class="pt4">In deep space</div></td><td>TV</td><td>12</td><td>'+score+'</td><td>10-02-'+year+'</td><td>10,301</td></tr>';
  const results=rows=>'<div class="js-categories-seasonal"><table><tr><td></td><td>Title</td><td>Type</td><td>Eps.</td><td>Score</td><td>Start Date</td><td>Members</td></tr>'+rows+'</table></div>';
  await p.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url()),args=u.searchParams;
   assert.equal(req.method(),'GET');
   if(u.hostname==='fonts.googleapis.com'){
    fonts.push(args.get('family'));await new Promise(done=>setTimeout(done,400));
    if(!args.get('family').startsWith('Open Sans'))return r.abort();
    return r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},contentType:'text/css',body:'@font-face{font-family:"Open Sans";src:local("Arial");font-weight:400;}'});
   }
   if(u.origin!==mal)return r.abort();
   if(u.pathname==='/search/prefix.json'){
    const name=args.get('keyword');reads.push('suggest:'+name);
    return r.fulfill({json:{categories:[{type:'anime',items:[{type:'anime',id:90,name:name+' Sky',url:mal+'/anime/90/Sky',image_url:'https://cdn.myanimelist.net/images/anime/1/2.jpg',payload:{media_type:'TV',start_year:2011,score:'8.30'}}]}]}});
   }
   const send=(body,status=200)=>r.fulfill({body,status,contentType:'text/html;charset=utf-8'});
   if(u.pathname==='/animelist/test')return send('<body data-owner-name="test"><table class="list-table" data-items="[]"></table></body>');
   if(u.pathname!=='/anime.php')return r.abort();
   reads.push(u.search);const name=args.get('q');
   if(name==='old')await new Promise(done=>setTimeout(done,1100));
   if(name==='none')return send(page('No titles that matched your query were found.'),404);
   if(name==='broken')return send('<form id="challenge-form"></form>');
   if(!name&&!args.has('score'))return send(page(''));
   const second=args.has('show'),rows=second?row('Next',88):row(name||'Out there',87)+row('Later',89,'12','7.50');
   return send(page(results(rows)+(!second?'<a href="/anime.php?show=50">2</a>':'')));
  });
  const field=q('#anime-query'),cards=q('.finder-grid .shelf-link');
  await go('/anime.php');await field.fill('old');await p.waitForTimeout(450);await field.fill('Orbit');
  await cards.filter({hasText:'Orbit'}).waitFor();await p.waitForTimeout(1050);
  assert.equal(await cards.count(),2);assert.match(await cards.first().innerText(),/2011/);assert.doesNotMatch(await cards.first().innerText(),/old/);
  await click('.finder-more');await cards.filter({hasText:'Next'}).waitFor();assert.equal(await cards.count(),3);
  await cards.first().hover();await q('.quick-view').waitFor();await p.keyboard.press('Escape');
  console.log('OK · delayed search cannot overwrite a new title, pagination and quick view');
  for(const [key,val] of [['genre','1'],['year','2011'],['score','8'],['type','1']])await q('#finder-'+key).selectOption(val);
  await p.waitForFunction(()=>document.querySelector('#anime-sahne').shadowRoot.querySelectorAll('.finder-grid .shelf-link').length===1);
  await p.waitForTimeout(500);
  const params=new URLSearchParams(reads.at(-1));assert.equal(params.get('genre[]'),'1');assert.equal(params.get('sy'),'2011');assert.equal(params.get('ey'),null);assert.equal(params.get('score'),'8');assert.equal(params.get('type'),'1');
  await click('.finder-reset');await field.fill('none');await q('.finder-status').filter({hasText:/No matches/}).waitFor();
  await field.fill('broken');await q('.finder-retry').waitFor();await field.fill('');await q('.finder-retry').waitFor({state:'hidden'});
  console.log('OK · server filters, start year, empty results, challenge and reset');
  await go('/anime.php?q=Orbit');await cards.first().waitFor();
  await field.fill('old');await click('#profile-native');await click('#resume');
  await cards.filter({hasText:'old'}).waitFor();assert.equal(await field.inputValue(),'old');
  await click('#portal-find');const top=q('.portal-search input');await top.fill('Moon');await q('.quick-match').filter({hasText:'Moon Sky'}).waitFor();
  await top.fill('never');await p.keyboard.press('Escape');await p.waitForTimeout(400);assert(!reads.includes('suggest:never'));
  await top.waitFor({state:'hidden'});await click('#portal-find');await top.fill('Fate');await top.press('Enter');await p.waitForURL('**/anime.php?q=Fate');await cards.first().waitFor();
  console.log('OK · header suggestions, cancellation and full results');
  await click('#customize');await click('.theme-open');const dlg=q('.theme-editor');
  assert.equal(fonts.length,0);const font=q('#theme-font');
  await q('#theme-accent').fill('#00ddaa');await q('#theme-score').fill('#ee33aa');await font.fill('oPeN sAnS');
  assert.equal(fonts.length,0);await click('.theme-apply');
  assert(await q('.theme-reset').isDisabled());assert(await font.evaluate(el=>el.closest('.theme-body').inert));
  await dlg.waitFor({state:'hidden'});
  assert.deepEqual(fonts,['Open Sans']);assert.match(await field.evaluate(el=>getComputedStyle(el).fontFamily),/Open Sans/);
  assert.equal(await q('.rating-tag').first().evaluate(el=>getComputedStyle(el).color),'rgb(238, 51, 170)');
  await p.reload();await field.waitFor();await p.waitForFunction(()=>getComputedStyle(document.querySelector('#anime-sahne').shadowRoot.querySelector('#anime-query')).fontFamily.includes('Open Sans'));
  await click('#customize');await click('.theme-open');await font.fill('https://bad.example/');await click('.theme-apply');await q('.theme-status').filter({hasText:/font/i}).waitFor();assert.equal(fonts.length,2);
  await font.fill('Roboto');await click('.theme-apply');await q('.theme-status').filter({hasText:/load/i}).waitFor();
  await p.keyboard.press('Escape');assert.match(await field.evaluate(el=>getComputedStyle(el).fontFamily),/Open Sans/);
  console.log('OK · isolated font loading, canonical case, save, reload and failure recovery');
  await p.setViewportSize({width:360,height:760});await go('/animelist/test');await click('#options');await click('.theme-open');await dlg.waitFor();
  assert(await dlg.evaluate(el=>el.scrollWidth<=el.clientWidth));await click('.theme-reset');await click('.theme-apply');await dlg.waitFor({state:'hidden'});
  await click('#find');await q('.search input').fill('Moon');assert.match(await q('#find-anime').getAttribute('href'),/anime.php\?q=Moon/);
  assert.deepEqual(errors,[]);console.log('OK · mobile list settings, reset and handoff to MAL catalog');
  // Simulate a response that sent its headers but never finished the search HTML.
  const plain=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
  try {
   const u=await plain.newPage();
   await u.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:page('')}):r.abort());
   await u.addInitScript(()=>{
    const delay=window.setTimeout;
    window.setTimeout=(fn,ms,...args)=>delay(fn,ms===18000?100:ms,...args);
    window.fetch=async(url,{signal})=>({
     ok:true,text:()=>new Promise((resolve,reject)=>{
      signal.addEventListener('abort',()=>{window.cancelled=true;reject(signal.reason);},{once:true});
     })
    });
   });
   await u.goto(mal+'/anime.php');
   await u.addScriptTag({path:path.join(ext,'MAL-Poster-Gallery.user.js')});
   await u.locator('.finder-retry').waitFor({timeout:2500});
   assert.equal(await u.evaluate(()=>window.cancelled),true);
   assert.equal(await u.locator('.finder-grid').getAttribute('aria-busy'),null);
   console.log('OK · userscript stops a stalled search body and offers retry');
  } finally {await plain.close();}
  const feedback=q('.mpg-feedback');
  for (const [url,button,label] of [['/anime.php','#customize','Suggestions & requests'],['/animelist/test','#options','Öneri ve istekler']]) {
   if(button==='#options')await p.evaluate(()=>localStorage.setItem('anime-sahne.language','tr'));
   await go(url);await click(button);
   const link=feedback.filter({hasText:label});
   await link.waitFor();assert.equal(await link.getAttribute('href'),'https://forms.gle/kfT164peFMyXTfeh8');
   assert.equal(await link.getAttribute('target'),'_blank');
   assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
   assert(await link.evaluate(a=>a.parentElement.scrollWidth<=a.parentElement.clientWidth));
  }
  assert.deepEqual(errors,[]);console.log('OK · feedback in both menus, English and Turkish on mobile');
 }finally{await ctx.close()}
})().catch(e=>{console.error(e.stack.slice(0,675));process.exitCode=1});
