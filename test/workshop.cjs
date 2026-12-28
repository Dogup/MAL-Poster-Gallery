// Offline Workshop checks for bundled designs and direct code sharing.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const ext=path.resolve(__dirname,'..'),mal='https://myanimelist.net';
(async()=>{
 const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try {
  const p=await ctx.newPage(),q=s=>p.locator(s),click=s=>q(s).first().click(),errors=[],codes=[],reads=[];
  p.setDefaultTimeout(4000);p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(url.origin===mal&&url.pathname==='/animelist/test')return r.fulfill({contentType:'text/html',body:'<body data-owner-name="test"><table class="list-table" data-items="[]"></table></body>'});
   if(url.origin!==mal) reads.push(url.hostname);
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
  await click('.craft-launch');
  await q('.ws-filters select').first().selectOption('mine');assert.equal(await q('.ws-picture strong').innerText(),'Calm');
  await click('.ws-clear');
  await click('.ws-like');await click('.ws-tools button:nth-child(3)');
  const sort=q('.ws-filters select').first();
  for(const tab of ['saved','liked']) {await sort.selectOption(tab);assert.equal(await q('.ws-item').count(),1);}
  await click('.ws-clear');await q('.ws-filters input').fill('Akira');assert.equal(await q('.ws-item').count(),1);
  await click('.ws-codes');
  assert(await q('.theme-code').evaluate(el=>el.matches(':focus')));
  await q('.theme-code').fill(codes[2]);assert.equal(await scene(),'tokyo');
  await click('.theme-copy');assert.equal(await q('.theme-code').inputValue(),codes[2]);
  await click('.theme-reset');await click('.craft-launch');
  assert.equal(await q('.social-tabs,.theme-submit,.ws-filters option[value=shared]').count(),0);
  assert.deepEqual(reads,[]);
  console.log('OK · local collection, likes, search and direct code sharing without a remote catalog');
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
  assert(await q('.theme-body').evaluate(el=>el.scrollWidth<=el.clientWidth));assert.deepEqual(errors,[]);assert.deepEqual(reads,[]);
  console.log('OK · apply, reload and undo, small screens, image validation, zero particles and damaged code');
 } finally {await ctx.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
