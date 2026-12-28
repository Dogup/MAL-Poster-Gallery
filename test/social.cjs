// Synthetic Google provider and Supabase transport, real Postgres and the unpacked extension.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto');
const fixture=require('./workshop-db.cjs');
const ext=path.resolve(__dirname,'..'),mal='https://myanimelist.net';
(async()=>{
 const {db,call}=await fixture();
 const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try {
  let actor=1,challenge,session=0;
  const p=await ctx.newPage(),q=s=>p.locator(s),click=s=>q(s).first().click(),errors=[];
  p.setDefaultTimeout(5500);p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.accept(d.type()==='prompt'?'Please update the contrast.':undefined));
  const html={contentType:'text/html',body:'<body data-owner-name="test"><table class="list-table" data-items="[]"></table></body>'};
  await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin===mal)return r.fulfill(html);
   if(!u.hostname.endsWith('.supabase.co'))return r.abort();
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'apikey,authorization,content-type','Access-Control-Allow-Methods':'POST,GET,OPTIONS'};
   if(req.method()==='OPTIONS')return r.fulfill({headers,status:204});
   if(u.pathname==='/auth/v1/settings')return r.fulfill({headers,json:{external:{google:true}}});
   if(u.pathname==='/auth/v1/authorize'){
     challenge=u.searchParams.get('code_challenge');
     return r.fulfill({status:302,headers:{location:u.searchParams.get('redirect_to')+'&code=sample'}});
   }
   if(u.pathname==='/auth/v1/token'){
     const data=req.postDataJSON();
     assert.equal(crypto.createHash('sha256').update(data.code_verifier).digest('base64url'),challenge);
     session++;
     return r.fulfill({headers,json:{access_token:'t'+actor,refresh_token:'r'+actor,user:{id:'sample-account-'+actor},expires_in:3600}});
   }
   if(u.pathname==='/auth/v1/logout')return r.fulfill({headers,status:204});
   assert.equal(u.pathname,'/rest/v1/rpc/mpg_workshop');
   const {op,payload}=req.postDataJSON(),role=Number(req.headers().authorization?.slice(-1)||0);
   try{return await r.fulfill({headers,json:await call(role,op,payload)});}
   catch(e){console.log('RPC failed',e.message);return r.fulfill({headers,status:400,json:{message:e.message,code:e.code}});}
  });
  const open=async()=>{await click('#options');await click('.ws-open');await q('.ws-like[aria-label*=Community]').first().waitFor();};
  const login=async id=>{
    actor=id;
    if(await q('.social-account small').count())await click('.social-account button');
    await click('.social-account .ws-google');await q('.social-account small').waitFor();
    assert.match(await q('.social-account small').innerText(),new RegExp(id+'$'));
  };
  const feedback=()=>q('.social-feedback').innerText();
  async function publish(title,alias) {
   await q('.ws-item').first().getByRole('button',{name:'Remix'}).click();
   await click('.theme-submit');
   await q('.social-form input[name=title]').fill(title);
   if(alias)await q('.social-form input[name=alias]').fill(alias);
   await q('.social-form [name=tags]').fill('Fantasy, Noir');
   await q('.social-form textarea').fill('A quiet glow for late nights.');
   await click('.social-form [type=submit]');await q('.social-row').first().waitFor();
   assert.match(await feedback(),/review/i);
  }
  await p.goto(mal+'/animelist/test');await open();await login(1);await publish('Midnight Tide','ArtistOne');
  assert.equal(await q('.social-pending').count(),0);
  await login(3);await click('.social-pending');await q('.social-approve').waitFor();
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/moderation31.jpg',quality:92});
  await click('.social-preview');await click('.ws-dock button');await click('.social-approve');
  await q('.social-empty').waitFor();await click('.social-browse');
  const row=q('.ws-item').filter({hasText:'Midnight Tide'});
  await row.locator('.social-feature').click();await row.locator('.social-week').click();
  await row.locator('.social-badge').filter({hasText:'week'}).waitFor();
  console.log('OK · login callback, PKCE, publish, preview, approve, feature and weekly pick');
  await login(2);await row.locator('.ws-like').click();await row.locator('.social-follow').click();
  await click('.social-following');await q('.social-row').waitFor();await click('.social-browse');
  await row.locator('.social-report').click();await q('.social-compose textarea').fill('Please review.');await click('.social-send');await click('.social-mine');await q('.social-empty').waitFor();
  await login(3);await click('.social-reports');await q('.social-reason').waitFor();await click('.social-dismiss');
  await q('.social-empty').waitFor();await click('.social-stats');await q('.social-stats strong').first().waitFor();
  console.log('OK · like, follow, report, resolution, private views and stats');
  await login(1);await click('.social-inbox');await q('.social-event').first().waitFor();
  assert.match(await q('.social-body').innerText(),/likes/i);
  await click('.social-body button');await click('.social-browse');await q('.ws-filters input').fill('Sakura');
  await publish('Pink Dawn');await login(3);await click('.social-pending');await click('.social-reject');await q('.social-compose textarea').fill('Please update the contrast.');await click('.social-send');await q('.social-empty').waitFor();
  await login(1);await click('.social-mine');await q('.social-reason').waitFor();
  await p.setViewportSize({width:340,height:760});
  assert(await q('.workshop').evaluate(el=>el.scrollWidth<=el.clientWidth));
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/creations31.jpg',quality:92});
  assert.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes('refresh_token')),false);
  assert.deepEqual(errors,[]);assert(session>=6);
  console.log('OK · inbox, rejection reason, mobile layout and account switching');
 } finally {await ctx.close();await db.close();}
})().catch(e=>{console.error(e.message,e.stack.slice(-440));process.exitCode=1;});
