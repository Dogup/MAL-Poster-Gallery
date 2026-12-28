// Local PostgreSQL with a minimal Supabase auth fixture. No credentials or network.
const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const uid=i=>'00000000-0000-4000-8000-00000000000'+i;
async function fixture(){
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create schema auth;
   create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as
   $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   create table auth.identities(user_id uuid,provider text);`);
 for(let i=1;i<=4;i++){
  await db.query('insert into auth.users values ($1)',[uid(i)]);
  await db.query("insert into auth.identities values ($1,$2)",[uid(i),i===4?'email':'google']);
 }
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/202612280001_workshop.sql'),'utf8'));
 await db.query('insert into mpg.moderators values ($1)',[uid(3)]);
 const call=(actor,op,payload={})=>db.transaction(async tx=>{
   await tx.exec('set local role '+(actor?'authenticated':'anon'));
   await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actor?uid(actor):'']);
   const r=await tx.query('select public.mpg_workshop($1,$2) as result',[op,JSON.stringify(payload)]);
   return r.rows[0].result;
 });
 return {db,call};
}
module.exports=fixture;
if(require.main===module)(async()=>{
 const {db,call}=await fixture();
 try {
 const list=(i,view)=>call(i,'list',{view}),payload={title:'Moon',alias:'Artist',code:'MPG1-BxMaEUJREikwCBce6e7s8__5ss7WSYeUY9_LnO7k_9mg_4maXtrFef_0T3BlbiBTYW5zdYE',parent:'ocean'};
 assert.equal((await list(0)).items.length,8);
 await assert.rejects(call(0,'publish',payload));await assert.rejects(list(4));
 await assert.rejects(db.transaction(async t=>t.exec('set local role authenticated; select * from mpg.moderators')));
 await assert.rejects(call(1,'publish',{...payload,code:payload.code+'x'}));
 const {id}=await call(1,'publish',payload);
 assert.equal((await list(1,'mine')).items[0].status,'pending');
 assert.equal((await list(2,'mine')).items.length,0);assert.equal((await list(0)).items.length,8);
 await assert.rejects(list(2,'pending'));await assert.rejects(call(2,'like',{id}));
 for(const op of ['approve','reject','remove','feature','week','dismiss']) await assert.rejects(call(1,op,{id,admin:true}),/Moderator access/);
 console.log('OK · private schema, Google identity, pending visibility and moderator-only operations');
 assert.equal((await list(3,'pending')).items.length,1);
 await call(3,'approve',{id});await assert.rejects(call(3,'approve',{id}));
 await call(3,'feature',{id,value:true});await call(3,'week',{id});
 await assert.rejects(call(1,'like',{id}));
 for(const op of ['like','like','use','use','follow']) await call(2,op,{id});
 const [row]=(await list(2,'following')).items;
 assert(row.week&&row.featured&&row.likes===1&&row.uses===1&&row.parent==='Deep Ocean');
 assert.equal((await list(1)).notices.length,2);
 const remix=await call(2,'publish',{...payload,parent:id,alias:'Reader'});
 assert.equal((await list(3,'pending')).items[0].credit,'Artist');
 await assert.rejects(call(3,'reject',remix));
 await call(3,'reject',{...remix,reason:'Needs revision'});
 assert.equal((await list(2,'mine')).items[0].reason,'Needs revision');
 console.log('OK · approval, likes, unique usage, follows, attribution, rejection reason, weekly and featured');
 await call(2,'report',{id,reason:'Review this'});assert.equal((await list(3,'reports')).items.length,1);
 assert.equal((await list(0)).items[0].reports,null);
 await call(3,'remove',{id,reason:'Withdrawn'});
 assert.equal((await list(0)).items.length,8);assert.equal((await list(3,'stats')).totals.reports,0);
 await call(1,'read',{through:999});assert((await list(1)).notices.every(n=>n.seen));
 console.log('OK · reports, removal, statistics and read state');
 }finally{await db.close();}
})().catch(e=>{console.error(e.message,e.stack.split('\n')[1]);process.exitCode=1;});
