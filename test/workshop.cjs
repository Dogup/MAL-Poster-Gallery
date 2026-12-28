// Offline Workshop checks for bundled designs and direct code sharing.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const ext=path.resolve(__dirname,'..'),mal='https://myanimelist.net';
(async()=>{
 const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try {
  const p=await ctx.newPage(),q=s=>p.locator(s),click=s=>q(s).first().click(),errors=[],codes=[],reads=[];
  p.setDefaultTimeout(4000);p.on('pageerror',e=>errors.push(e.message));
  const list=[{anime_id:1,anime_title:'Zephyr',score:9,anime_score_val:7.4,status:1,num_watched_episodes:4},
    {anime_id:2,anime_title:'Aster',score:0,anime_score_val:8.2,status:2,num_watched_episodes:12},...Array.from({length:4},(_,i)=>({anime_id:i+3,anime_title:'West '+i,anime_score_val:6,status:2,score:3,num_watched_episodes:12}))].map(r=>({...r,anime_media_type_string:'TV',anime_num_episodes:12,genres:[]}));
  await p.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(url.origin===mal&&url.pathname==='/animelist/test')return r.fulfill({contentType:'text/html',body:'<body data-owner-name="test"><table class="list-table" data-items="'+JSON.stringify(list).replaceAll('"','&quot;')+'" ></table></body>'});
   if(url.origin!==mal) reads.push(url.hostname);
   return r.abort();
  });
  const open=async()=>{await click('#options');await click('.ws-open');await q('.workshop').waitFor();};
  await p.goto(mal+'/animelist/test');await open();
  const scene=()=>q('#app').getAttribute('data-scene'),esc=()=>p.keyboard.press('Escape');
  const names=['crown','sakura','tokyo','frost','eclipse','grimoire','manga','ocean','nostalgia'];
  assert.equal(await q('.ws-item').count(),names.length);
  for(let i=0;i<names.length;i++) {
   await q('.ws-picture').nth(i).click();await q('.ws-dock').waitFor();assert.equal(await scene(),names[i]);
   if(names[i]==='nostalgia')assert(await q('.classic-posters').isVisible());
   else assert(await q('.ambient .atelier-art svg').evaluate(el=>el.clientWidth>500));
   await esc();await q('.workshop').waitFor();assert.equal(await scene(),'classic');
   await q('.ws-item').nth(i).getByRole('button',{name:'Remix'}).click();
   await click('.theme-copy');const code=await q('.theme-code').inputValue();assert.match(code,/^MPG2-/);codes.push(code);
   await click('.theme-reset');await q('.theme-code').fill(code);assert.equal(await scene(),names[i]);
   await click('.theme-reset');await click('.craft-launch');
  }
  assert.equal(new Set(codes).size,names.length);assert.deepEqual(reads,[]);
  console.log('OK · nine original scenes, preview, Esc and MPG2 round trips');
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
  await open();await q('.ws-item').filter({hasText:'MAL Classic'}).locator('.ws-use').click();
  await q('.theme-editor').waitFor({state:'detached'});await p.reload();await q('.classic-posters').waitFor();
  const coverWidth=()=>q('.poster').first().evaluate(el=>el.clientWidth);
  assert(await coverWidth()>=240);
  assert.deepEqual(await q('#app').evaluate(el=>[el.dataset.hover,el.dataset.summon,el.dataset.rim]),['glass','ritual','gilded']);
  const previous=await p.evaluate(()=>JSON.parse(localStorage.getItem('mpg.appearance')));
  delete previous.classicVersion;
  Object.assign(previous.style,{hover:'off',summon:'off',rim:'line',size:142,radius:0,depth:0,gap:12});
  const restore=async data=>{
    await p.evaluate(value=>localStorage.setItem('mpg.appearance',JSON.stringify(value)),data);
    await p.reload();await q('.classic-posters').waitFor();
  };
  await restore(previous);assert(await coverWidth()>=240);
  await restore({...previous,colors:{...previous.colors,heart:'#123456'}});
  assert.equal(await q('#app').getAttribute('data-hover'),'off');
  await restore(previous);
  await click('.classic-toggle');await p.reload();await q('.classic-list').waitFor();
  assert.equal(await q('.classic-name b').first().textContent(),'Aster');
  assert.equal(await q('.classic-score').first().textContent(),'—');
  await click('[data-order=personal]');assert.equal(await q('.classic-name b').first().textContent(),'Zephyr');
  assert.equal(await q('.classic-progress').first().innerText(),'4 / 12');
  assert.equal(await q('.classic-mal').first().innerText(),'7.40');
  await click('[data-order=name]');assert.equal(await q('.classic-name b').first().textContent(),'Aster');
  await click('.classic-toggle');await q('.classic-posters').waitFor();
  assert.equal(await q('.classic-name:visible').count(),list.length);
  assert(await coverWidth()>=240);
  await p.reload();await q('.classic-posters').waitFor();
  console.log('OK · poster-first Classic, effects, both view preferences and custom preset protection');
  await click('.classic-toggle');assert.equal(await q('.classic-data:visible').count(),list.length);
  const posters=q('.classic-list .poster');
  await posters.first().focus();await p.keyboard.press('ArrowDown');
  assert(await posters.nth(1).evaluate(el=>el.matches(':focus')),'Down moves exactly one row');
  await p.keyboard.press('ArrowUp');
  assert(await posters.first().evaluate(el=>el.matches(':focus')));
  const opensOnTap=await posters.first().evaluate(a=>{
    a.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}));
    let accepted;
    a.addEventListener('click',e=>{accepted=!e.defaultPrevented;e.preventDefault();},{once:true});
    a.dispatchEvent(new MouseEvent('click',{detail:1,cancelable:true}));
    return accepted;
  });
  assert(opensOnTap,'No hidden hover step before opening a compact cover');
  
  await click('#mode');await q('#stage').waitFor();assert(await q('.classic-head').isHidden());await click('#mode');
  for(const width of [320,600,768,1024,1440]){
    await p.setViewportSize({width,height:760});
    assert(await q('#app').evaluate(app=>[...app.querySelectorAll('header,#scroll,.classic-head,.tile')].every(el=>el.scrollWidth<=el.clientWidth+1)),String(width));
  }
  await open();await click('.ws-bar button:last-child');await q('.theme-editor').waitFor({state:'detached'});
  assert.equal(await scene(),'classic');assert.equal(await q('.classic-data:visible').count(),0);
  console.log('OK · classic list, both ratings, progress, sorting, poster switch, focus, responsive widths and undo');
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
