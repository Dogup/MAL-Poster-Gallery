// Two disposable Chromium profiles, with MAL and the Google stylesheet intercepted locally.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const ext=path.resolve(__dirname,'..'),mal='https://myanimelist.net';
async function run(incoming) {
 const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try {
  const p=await ctx.newPage(),q=s=>p.locator(s),click=s=>q(s).click(),errors=[],fonts=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(4200);
  await p.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(url.hostname==='fonts.googleapis.com'){
    fonts.push(url.searchParams.get('family'));
    return r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},contentType:'text/css',body:'@font-face{font-family:"Open Sans";src:local("Arial");}'});
   }
   if(url.origin===mal&&url.pathname==='/animelist/test')return r.fulfill({contentType:'text/html',body:'<body data-owner-name="test"><table class="list-table" data-items="[]"></table></body>'});
   return r.abort();
  });
  const open=async()=>{await click('#options');await click('.theme-open');await click('.theme-library summary');};
  const input=q('.theme-code'),name=q('.theme-name'),font=q('#theme-font');
  const values=()=>q('.theme-swatches input').evaluateAll(els=>els.map(e=>e.value));
  const saved=()=>p.evaluate(()=>localStorage.getItem('mpg.themeLibrary'));
  await p.setViewportSize({width:320,height:760});await p.goto(mal+'/animelist/test');await open();
  if (!incoming) {
   await click('.theme-copy');const blank=await input.inputValue();assert.equal(blank.length,64);
   await click('.theme-palettes button:nth-child(2)');await q('#theme-heart').fill('#abcd12');
   await font.fill('oPeN sAnS');await name.fill('Blue 月');await click('.theme-save');await click('.theme-copy');
   const code=await input.inputValue(),colors=await values();assert.equal(colors.length,14);
   assert.match(code,/^MPG1-[\w-]+$/);assert.equal(JSON.parse(await saved())[0].code,code);
   await click('.theme-reset');assert.equal(await input.inputValue(),'');
   await p.reload();await open();await click('.theme-load');
   assert.deepEqual(await values(),colors);assert.equal(await font.inputValue(),'Open Sans');
   await q('#theme-heart').fill('#ffffff');p.once('dialog',d=>d.dismiss());await click('.theme-save');
   assert.equal(JSON.parse(await saved())[0].code,code);
   p.once('dialog',d=>d.accept());await click('.theme-delete');assert.equal(await saved(),'[]');
   assert.deepEqual(errors,[]);assert.deepEqual(fonts,[]);
   console.log('OK · named save, reload, cancelled overwrite and deletion');
   return {code,colors,blank};
  }
  assert.equal(await saved(),null);
  const original=await values(),{code,colors,blank}=incoming;
  for(const bad of ['MPG2-'+code.slice(5),code.slice(0,-2),code.slice(0,7)+'!'+code.slice(8),code+'xx','<img src=x>']){
   await input.fill(bad);assert.deepEqual(await values(),original);assert(await q('.theme-apply').isDisabled());assert(await q('.theme-save').isDisabled());
  }
  await input.fill(' '+code+' ');assert.deepEqual(await values(),colors);assert.equal(await font.inputValue(),'Open Sans');
  await input.fill(blank);assert.equal(await font.inputValue(),'');assert.deepEqual(await values(),original);
  await input.fill(code);assert.deepEqual(fonts,[]);assert.equal(await name.inputValue(),'');
  assert(await q('.theme-body').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await p.keyboard.press('Escape');await p.reload();await open();assert.deepEqual(await values(),original);
  console.log('OK · clean profile import, system font, corrupt code rejection and preview cancellation');
  await p.evaluate(()=>localStorage.setItem('mpg.themeLibrary','[{"title":"future","code":"MPG2-xyz"}]'));
  const before=await saved();await name.fill('Another');await click('.theme-save');assert.equal(await saved(),before);
  await input.fill(code);await click('.theme-apply');await q('.theme-editor').waitFor({state:'detached'});
  assert.deepEqual(fonts,['Open Sans']);await p.reload();await open();assert.deepEqual(await values(),colors);
  assert.equal(await font.inputValue(),'Open Sans');assert.deepEqual(errors,[]);
  console.log('OK · unknown library preservation and all colors plus font persisted after Apply');
 } finally {await ctx.close();}
}
run().then(run).catch(e=>{console.error(e);process.exitCode=1;});
