// Isolated Brave or Chromium extension fixture. Never loads a user profile or sends MAL requests.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const ext=path.resolve(__dirname,'..'),url='https://myanimelist.net/animelist/test';
(async()=>{
 const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try {
  const p=await ctx.newPage(),q=s=>p.locator(s),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(4800);
  await p.setViewportSize({width:390,height:790});
  await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:'<body data-owner-name="test"><table class="list-table" data-items="[]"></table></body>'}):r.abort());
  const screen=q('.intro-screen'),choice=q('.intro-options summary'),play=q('.intro-preview');
  const choose=async name=>{await choice.click();await q('[data-intro="'+name+'"]').click()};
  await p.goto(url);await screen.waitFor();
  await q('.intro-screen:not([data-preparing])').waitFor();const start=Date.now();
  assert.equal(await screen.getAttribute('data-scene'),'Ember Seal');
  await screen.waitFor({state:'detached'});const duration=Date.now()-start;
  assert(await q('#scroll').evaluate(el=>el.getRootNode().activeElement===el));
  assert(duration>1800&&duration<3650);
  await p.reload();await q('#options').click({timeout:1400});assert.equal(await screen.count(),0);
  console.log('OK · first view and repeat navigation',duration);
  for(const name of ['Ember Seal','Vermilion Sky','Azure Sight','Moon Sever','Astral Tide']){
    await choose(name);await play.click();await screen.waitFor();
    assert.equal(await screen.getAttribute('data-scene'),name);
    await p.waitForTimeout(330);
    assert(await q('.intro-screen canvas').evaluate(el=>el.getContext('2d').getImageData(0,0,el.width,el.height).data.some((n,i)=>i%4!==3&&n>80)));
    await p.keyboard.press('Escape');assert.equal(await screen.count(),0);assert(await play.isVisible());
  }
  await p.evaluate(()=>sessionStorage.removeItem('mpg.introSeen'));
  await p.reload();await screen.waitFor();assert.equal(await screen.getAttribute('data-scene'),'Astral Tide');
  await screen.click();await q('#options').click();assert.equal(await choice.locator('b').textContent(),'Astral Tide');
  console.log('OK · five previews, keyboard, pointer skip and saved selection');
  await choose('off');assert(await play.isDisabled());
  const fresh=async()=>{await p.evaluate(()=>sessionStorage.removeItem('mpg.introSeen'));await p.reload();await q('#app').waitFor()};
  await fresh();assert.equal(await screen.count(),0);
  await q('#options').click();await choose('Moon Sever');
  await p.emulateMedia({reducedMotion:'reduce'});await fresh();assert.equal(await screen.count(),0);
  await p.emulateMedia({reducedMotion:'no-preference'});await fresh();await screen.waitFor();
  await p.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div id="qc-cmp2-main"><button role="dialog">Consent</button></div>'));
  await q('#qc-cmp2-main button').click({timeout:1200});assert.equal(await screen.count(),0);
  await p.evaluate(()=>document.querySelector('#qc-cmp2-main').remove());
  await q('#app').waitFor();await screen.waitFor();
  assert.equal(await screen.getAttribute('data-scene'),'Moon Sever');
  await screen.waitFor({state:'detached'});assert.deepEqual(errors,[]);
  console.log('OK · off, reduced motion and consent handoff');
  await q('#options').click();await choose('random');
  const previous=()=>p.evaluate(()=>localStorage.getItem('mpg.lastIntro'));
  let last=await previous(),seen=[];
  const read=async page=>{
    const shot=page.locator('.intro-screen');
    await shot.waitFor();
    const name=await shot.getAttribute('data-scene');
    assert(['Ember Seal','Vermilion Sky','Azure Sight','Moon Sever','Astral Tide'].includes(name));
    assert.notEqual(last,name);last=name;seen.push(name);
    assert.equal(await previous(),name);
  };
  const second=await ctx.newPage();
  await second.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:'<body data-owner-name="test"><table class="list-table" data-items="[]"></table></body>'}):r.abort());
  await second.goto(url);await read(second);await second.close();
  for(let i=0;i<10;i++){
    await p.reload();await read(p);
    if(i===0){
      await p.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div id="qc-cmp2-main"><button role="dialog">Consent</button></div>'));
      await screen.waitFor({state:'detached'});
      await p.evaluate(()=>document.querySelector('#qc-cmp2-main').remove());
      await screen.waitFor();assert.equal(await screen.getAttribute('data-scene'),last);
    }
    await p.keyboard.press('Escape');
  }
  assert(!seen.some((s,i)=>s===seen[i-1]));
  await p.goto(url,{referer:'https://myanimelist.net/profile/test'});await q('#app').waitFor();
  await p.waitForTimeout(200);assert.equal(await screen.count(),0);
  await q('#options').click();assert.equal(await choice.locator('b').textContent(),'Random');
  await play.click();await screen.waitFor();const first=await screen.getAttribute('data-scene');
  await p.keyboard.press('Escape');await play.click();await screen.waitFor();
  assert.notEqual(await screen.getAttribute('data-scene'),first);assert.equal(await previous(),last);
  console.log('OK · random rotation across tabs and reloads, resume, internal links and independent previews');
  for(const [width,height] of [[640,360],[1920,1080],[3840,2160],[390,844]]){
    if(!(await screen.isVisible()))await play.click();
    await p.setViewportSize({width,height});
    await p.waitForFunction(([w,h])=>{
      const el=document.querySelector('#anime-sahne')?.shadowRoot?.querySelector('.intro-screen canvas');
      return el&&el.width<=w&&el.height<=h&&el.width*el.height<=2363000&&Math.abs(el.width/el.height-w/h)<.005&&(w>1920||el.width===w);
    },[width,height],{timeout:1500});
  }
  await p.keyboard.press('Escape');
  await p.evaluate(()=>localStorage.setItem('mpg.intro','off'));await p.reload();
  for(const air of ['lanterns','constellations','butterflies']){
    await q('#options').click();await q('.theme-open').click();
    await q('.craft-group summary').first().click();
    await q('#craft-air').selectOption(air);
    await q('.theme-apply').click();await p.reload();await q('.weather .wisp').first().waitFor();
    assert.equal(await q('#app').getAttribute('data-air'),air);
    assert(await q('.weather').evaluate(el=>el.getAnimations({subtree:true}).length>0));
    await q('#options').click();await q('#runes').uncheck();assert(!await q('.weather').isVisible());
    await q('#runes').check();await q('#options').click();
  }
  console.log('OK · background motion choices, reload and visibility controls');
  await p.evaluate(()=>localStorage.setItem('mpg.intro','random'));
  await p.addInitScript(()=>{
    navigator.locks.request('mpg.intro-pick',()=>new Promise(resolve=>setTimeout(resolve,350)));
    const install=()=>{
      if(!document.querySelector('#anime-sahne'))return;
      watch.disconnect();
      document.body.insertAdjacentHTML('beforeend','<div id="qc-cmp2-main"><button role="dialog">Wait</button></div>');
    };
    const watch=new MutationObserver(install);watch.observe(document,{childList:true,subtree:true});
  });
  await p.reload();await q('#qc-cmp2-main').waitFor();await p.waitForTimeout(410);
  assert.equal(await screen.count(),0);
  await p.evaluate(()=>document.querySelector('#qc-cmp2-main').remove());
  await read(p);
  assert.equal(await q('.intro-wait').count(),0);
  assert.deepEqual(errors,[]);console.log('OK · adaptive canvas for small, Full HD, 4K and portrait viewports');
 } finally {await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
