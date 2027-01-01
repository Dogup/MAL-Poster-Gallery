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
  const choose=async name=>{if(!await q('.intro-options details[open]').count())await choice.click();await q('[data-intro="'+name+'"]').click()};
  await p.goto(url);await screen.waitFor();
  await q('.intro-screen:not([data-preparing])').waitFor();const start=Date.now();
  assert.equal(await screen.getAttribute('data-scene'),'Ember Seal');
  await screen.waitFor({state:'detached'});const duration=Date.now()-start;
  assert(await q('#scroll').evaluate(el=>el.getRootNode().activeElement===el));
  assert(duration>1800&&duration<3650);
  await p.reload();await q('#options').click({timeout:1400});assert.equal(await screen.count(),0);
  console.log('OK · first view and repeat navigation',duration);
  for(const name of ['Ember Seal','Vermilion Sky','Azure Sight','Moon Sever','Astral Tide']){
    await choose(name);assert(await q('.intro-options details[open]').count());await play.click();await screen.waitFor();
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
  const fields=['stars','constellations','silk','orrery'];
  const samples=async()=>q('.weather canvas').last().evaluate(el=>{
    const c=el.getContext('2d'),pixels=c.getImageData(0,0,el.width,el.height).data;
    let sum=0;
    for(let i=3;i<pixels.length;i+=4)sum=(sum+pixels[i]*i)>>>0;
    return sum;
  });
  for(const air of ['lanterns','butterflies',...fields]){
    const field=fields.includes(air);
    await q('#options').click();await q('.theme-open').click();
    await q('.craft-group summary').first().click();
    await q('#craft-air').selectOption(air);
    await q('.theme-apply').click();await p.reload();await q(field?'.weather canvas':'.weather .wisp').first().waitFor();
    assert.equal(await q('#app').getAttribute('data-air'),air);
    if(field){
      await p.waitForTimeout(170);
      const before=await samples();assert(before>0,air);
      await p.mouse.move(255,350);await p.waitForTimeout(240);
      assert.notEqual(await samples(),before,air);
    }else assert(await q('.weather').evaluate(el=>el.getAnimations({subtree:true}).length>0));
    await q('#options').click();
    await q('#effects').uncheck();assert(await q('.weather').isVisible());
    await q('#effects').check();
    await q('#runes').uncheck();assert(!await q('.weather').isVisible());
    await q('#runes').check();await q('#options').click();
    if(field){
      await p.waitForTimeout(190);
      assert.equal(await q('.weather').count(),1);assert(await samples()>0);
    }
  }
  console.log('OK · background motion choices, reload and visibility controls');
  await q('#options').click();await q('.sky-picker summary').click();
  await q('[data-air-choice]').first().waitFor();
  assert.equal(await q('[data-air-choice]').count(),13);
  // Simulate a theme saved in another tab while this menu was open.
  await p.evaluate(()=>{
    const latest=JSON.parse(localStorage.getItem('mpg.appearance'));
    latest.colors.accent='#a3de92';latest.style.speed=129;
    localStorage.setItem('mpg.appearance',JSON.stringify(latest));
  });
  await q('[data-air-choice="silk"]').click();
  assert.equal(await q('#app').getAttribute('data-air'),'silk');
  const updated=await p.evaluate(()=>JSON.parse(localStorage.getItem('mpg.appearance')));
  assert.equal(updated.colors.accent,'#a3de92');assert.equal(updated.style.speed,129);
  await q('#runes').uncheck();await p.reload();await q('#options').click();
  assert.equal(await q('.sky-picker b').textContent(),'Ethereal flow');
  assert(!await q('#runes').isChecked());await q('#runes').check();await q('.night-field').waitFor();
  await q('.sky-picker summary').click();await q('.sky-tune').click();
  assert.equal(await q('#craft-air').inputValue(),'silk');
  await q('#craft-air').selectOption('off');await q('.theme-apply').click();
  await q('.theme-editor').waitFor({state:'detached'});
  if(!await q('#settings').isVisible())await q('#options').click();
  assert(!await q('#runes').isChecked());await q('#runes').check();await q('#sky .rune').first().waitFor();
  console.log('OK · quick motion picker, pause, reload and return from Theme studio');
  await q('.sky-picker summary').click();
  await q('[data-air-choice="stars"]').click();
  await q('[data-air-choice="silk"]').click();
  await q('.sky-random').click();
  await q('.sky-info button').first().click();
  await q('[data-air-choice="runes"]').click();
  const pool=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('mpg.skyMix')).pool);
  assert.equal((await pool()).length,13);
  await q('[data-air-choice="stars"]').click();
  await q('[data-air-choice="runes"]').click();
  assert.deepEqual(await pool(),['runes','stars']);
  const currentAir=()=>q('#app').getAttribute('data-air');
  for(const next of ['runes','stars','runes']){
    await p.reload();await q('#app[data-air="'+next+'"]').waitFor();
    assert.equal(await currentAir(),next);
  }
  await q('#options').click();await q('#runes').uncheck();
  await p.reload();await q('#options').click();
  assert(!await q('#runes').isChecked());
  assert.equal(await p.evaluate(()=>localStorage.getItem('mpg.lastAir')),'runes');
  await q('#runes').check();await q('#app[data-air="stars"]').waitFor();
  await q('.sky-picker summary').click();await q('.sky-modes button').first().click();
  assert.equal(await currentAir(),'silk');
  await p.reload();await q('#options').click();
  assert.equal(await currentAir(),'silk');
  await q('.sky-picker summary').click();await q('.sky-random').click();
  assert.equal(await q('[data-air-choice][aria-pressed=true]').count(),2);
  await q('.sky-modes button').first().click();
  assert(await q('.sky-picker[open]').isVisible());
  console.log('OK · saved background rotation, minimum pair, pause and fixed fallback');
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
