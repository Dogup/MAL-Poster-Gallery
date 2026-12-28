// Offline Workshop checks with synthetic community data. No posts or real accounts.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const ext=path.resolve(__dirname,'..'),mal='https://myanimelist.net';
(async()=>{
 const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try {
  const p=await ctx.newPage(),q=s=>p.locator(s),click=s=>q(s).first().click(),errors=[],codes=[],reads=[];
  p.setDefaultTimeout(4000);p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const url=new URL(r.request().url());assert.equal(r.request().method(),'GET');
   if(url.origin===mal&&url.pathname==='/animelist/test')return r.fulfill({contentType:'text/html',body:'<body data-owner-name="test"><table class="list-table" data-items="[]"></table></body>'});
   if(url.hostname==='raw.githubusercontent.com'){
    reads.push('gallery');
    return r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:[
     {title:'Blue ink',issue:4,author:'Reader',code:codes[0],anime:'Orbit',date:'2026-01-01'},
     {title:'Glow',issue:6,author:'Reader',code:codes[1],anime:'Stars',date:'2026-02-01'},
     {title:'Bad',issue:9,author:'Unknown',code:codes[3]+'x'}]});
   }
   if(url.hostname==='api.github.com')return r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:[{number:4,reactions:{'+1':7},body:'edited'}]});
   return r.abort();
  });
  const open=async()=>{await click('#options');await click('.ws-open');await q('.workshop').waitFor();};
  await p.goto(mal+'/animelist/test');await open();
  const scene=()=>q('#app').getAttribute('data-scene'),esc=()=>p.keyboard.press('Escape');
  const names=['crown','sakura','tokyo','frost','eclipse','grimoire','manga','ocean'];
  assert.equal(await q('.ws-item').count(),8);
  for(let i=0;i<8;i++) {
   await q('.ws-picture').nth(i).click();await q('.ws-dock').waitFor();assert.equal(await scene(),names[i]);
   assert(await q('.ambient .atelier-art svg').evaluate(el=>el.clientWidth>500));
   await esc();await q('.workshop').waitFor();assert.equal(await scene(),'classic');
   await q('.ws-item').nth(i).getByRole('button',{name:'Remix'}).click();
   await click('.theme-copy');const code=await q('.theme-code').inputValue();assert.match(code,/^MPG2-/);codes.push(code);
   await click('.theme-reset');await q('.theme-code').fill(code);assert.equal(await scene(),names[i]);
   await click('.theme-reset');await click('.craft-launch');
  }
  assert.equal(new Set(codes).size,8);assert.deepEqual(reads,[]);
  console.log('OK · eight original scenes, preview, Esc and MPG2 round trips');
  await click('.ws-bar button');await q('.theme-name').fill('Calm');await click('.theme-save');
  await ctx.route('https://github.com/**',r=>r.fulfill({body:'Review draft',contentType:'text/plain'}));
  const pending=ctx.waitForEvent('page',{timeout:5000});await click('.theme-submit');
  const draft=await pending;await draft.waitForLoadState();
  const destination=new URL(draft.url());assert.equal(destination.pathname,'/Dogup/MAL-Poster-Gallery/issues/new');
  assert.equal(destination.searchParams.get('title'),'[Theme] Calm');assert.match(destination.searchParams.get('body'),/^MPG1-/);
  await draft.close();await click('.craft-launch');
  await q('.ws-filters select').first().selectOption('mine');assert.equal(await q('.ws-picture strong').innerText(),'Calm');
  await click('.ws-clear');
  await click('.ws-like');await click('.ws-tools button:nth-child(3)');
  const sort=q('.ws-filters select').first();
  for(const tab of ['saved','liked']) {await sort.selectOption(tab);assert.equal(await q('.ws-item').count(),1);}
  await click('.ws-clear');await q('.ws-filters input').fill('Akira');assert.equal(await q('.ws-item').count(),1);
  await click('.ws-clear');await click('.ws-bar button:nth-child(2)');
  await q('.ws-meta a').first().waitFor();assert.equal(await q('.ws-item').count(),2);
  await sort.selectOption('top');assert.equal(await q('.ws-picture strong').first().textContent(),'Blue ink');
  await sort.selectOption('new');assert.equal(await q('.ws-picture strong').first().textContent(),'Glow');
  await click('.ws-meta button');assert.equal(await q('.ws-item').count(),2);
  console.log('OK · author, anime, likes and saved filters, opt-in approved feed and public votes');
  await click('.ws-clear');await q('.ws-filters input').fill('Neo Tokyo');await click('.ws-use');
  await q('.theme-editor').waitFor({state:'detached'});await p.reload();await open();assert.equal(await scene(),'tokyo');
  await click('.ws-bar button:last-child');await q('.theme-editor').waitFor({state:'detached'});assert.equal(await scene(),'classic');
  await p.setViewportSize({width:320,height:760});await p.reload();await open();
  assert(await q('.workshop').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await click('.ws-bar button');await click('.craft-tools button:nth-child(2)');await q('.ws-dock').waitFor();
  await click('#options');await q('.theme-editor[open]').waitFor();
  assert(await q('.craft-group').nth(2).evaluate(el=>el.open));
  await click('.craft-group summary');await q('#craft-image').fill('https://bad.invalid/p.jpg');
  await click('.theme-apply');assert.equal(await q('#craft-image').getAttribute('aria-invalid'),'true');
  await q('#craft-image').fill('');await q('#craft-count').fill('0');await p.waitForTimeout(150);
  assert.equal(await q('#sky .drift').count(),0);
  await click('.theme-library summary');await q('.theme-code').fill(codes[1].slice(0,-4));assert(await q('.theme-apply').isDisabled());
  assert(await q('.theme-body').evaluate(el=>el.scrollWidth<=el.clientWidth));assert.deepEqual(errors,[]);
  console.log('OK · apply, reload and undo, small screens, image validation, zero particles and damaged code');
 } finally {await ctx.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
