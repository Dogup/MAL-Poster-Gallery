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
  await p.goto(url);await screen.waitFor();const start=Date.now();
  assert.equal(await screen.getAttribute('data-scene'),'Ember Seal');
  await screen.waitFor({state:'detached'});const duration=Date.now()-start;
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
 } finally {await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
