// ==UserScript==
// @name         MAL Poster Gallery
// @namespace    anime-sahne.local
// @description  Explore anime, trailers and casts, compare profiles and browse MyAnimeList as a poster gallery.
// @version      3.4.1
// @updateURL    https://raw.githubusercontent.com/Dogup/MAL-Poster-Gallery/main/MAL-Poster-Gallery.meta.js
// @downloadURL  https://raw.githubusercontent.com/Dogup/MAL-Poster-Gallery/main/MAL-Poster-Gallery.user.js
// @homepageURL  https://github.com/Dogup/MAL-Poster-Gallery
// @supportURL   https://github.com/Dogup/MAL-Poster-Gallery/issues
// @match        https://myanimelist.net/*
// @match        https://www.myanimelist.net/*
// @run-at       document-start
// @noframes
// @grant        none
// ==/UserScript==

(async () => {
  'use strict';
  const match = location.pathname.match(/^\/animelist\/([a-zA-Z0-9_-]+)\/?$/i);
  const profile=!location.hash && !location.search && location.pathname.match(/^\/profile\/([a-zA-Z0-9_-]+)\/?$/i);
  const home=location.pathname==='/' && !location.search && !location.hash;
  // A bare ID or a title slug only. Leave anchors, MAL forms and tabs intact.
  const anime=!location.search && !location.hash && location.pathname.match(/^\/anime\/([1-9]\d{0,8})(?:\/[^/]+)?\/?$/);
  const person=!location.search && !location.hash && location.pathname.match(/^\/(people|character)\/([1-9]\d{0,8})(?:\/[^/]+)?\/?$/);
  const season=!location.search && !location.hash && /^\/anime\/season(?:\/(?:later|\d{4}\/(?:winter|spring|summer|fall)))?\/?$/.test(location.pathname);
  function rankingUrl(url) {
    return url.origin===location.origin && !url.username && !url.password && !url.hash && url.pathname==='/topanime.php' &&
      [...url.searchParams].every(([key,value])=>url.searchParams.getAll(key).length===1 &&
        (key==='limit'?/^\d{1,6}$/.test(value):key==='type' && /^(?:airing|upcoming|tv|movie|ova|ona|special|bypopularity|favorite)$/.test(value)));
  }
  const ranking=rankingUrl(new URL(location.href));
  function readingRoute(url) {
    if (!url || url.origin!==location.origin || url.hash || url.username || url.password) return null;
    const p=url.searchParams,keys=[...p].map(([key])=>key);
    if (new Set(keys).size!==keys.length) return null;
    const number=k=>/^[1-9]\d{0,9}$/.test(p.get(k));
    const sub=url.pathname.match(/^\/anime\/([1-9]\d{0,8})\/[^/]+\/(forum|reviews)\/?$/);
    const base=sub?url.pathname.replace(/\/(forum|reviews)\/?$/,''):'';
    if (url.pathname==='/reviews.php' || sub?.[2]==='reviews') {
      if (!sub && keys.length===1 && number('id')) return {kind:'review'};
      const valid={t:/^anime$/,p:/^[1-9]\d{0,5}$/,sort:/^(suggested|newest|mosthelpful|oldest|highest|lowest)$/,
        preliminary:/^(on|off)$/,spoiler:/^(on|off)$/,filter_check:/^[\d,]*$/,filter_hide:/^[\d,]*$/};
      if (keys.every(k=>Object.hasOwn(valid,k) && valid[k].test(p.get(k)))) return {kind:'reviews',base};
    }
    if (sub?.[2]==='forum' && keys.every(k=>k==='topic' && /^(episode|other)$/.test(p.get(k)))) return {kind:'board',base};
    if (!/^\/forum\/?$/.test(url.pathname)) return null;
    if (!keys.length) return {kind:'forums'};
    const key=['board','subboard','animeid','topicid'].find(number);
    if (key && keys.every(k=>k===key || key==='topicid' && k==='pollresults' && p.get(k)==='1' || k==='show' && /^\d{1,8}$/.test(p.get(k)) ||
        key!=='topicid' && k==='sort' && /^(post|reply|title|time|date|replies)$/.test(p.get(k))))
      return {kind:key==='topicid'?'thread':'board',key,id:p.get(key)};
    return null;
  }
  // MAL's search is a separate page. Never reinterpret its unsupported filters.
  function searchRoute() {
    if (location.pathname!=='/anime.php' || location.hash) return false;
    const q=new URLSearchParams(location.search),seen=new Set();
    for (const [key,value] of q) {
      if (seen.has(key)) return false;
      seen.add(key);
      if (key==='q' || key==='cat' && value==='anime' || key==='type' && /^[0-9]$/.test(value) ||
          key==='score' && /^(?:10|\d)$/.test(value) || key==='genre[]' && /^\d{1,4}$/.test(value) ||
          key==='sy' && /^(?:19|20)\d\d$/.test(value) ||
          key==='show' && /^\d{1,6}$/.test(value)) continue;
      return false;
    }
    return true;
  }
  function animeSearchLink(query) {
    return '/anime.php'+(query.trim()?'?q='+encodeURIComponent(query.trim()):'');
  }

  const finderRoute=searchRoute();
  const reading=readingRoute(new URL(location.href));
  const catalog=!!(ranking || season || person || reading || finderRoute);
  const explore=!!(anime || catalog);
  let previewOnly=!match && !profile && !home && !explore;
  if (window.top!==window || document.getElementById('anime-sahne')) return;
  // Leave the actual consent and sign-in controls in MAL's hands. Only quiet
  // the page underneath them, never the modal or one of its ancestors.
  const gateSelector='#challenge-form, #challenge-running, #cf-wrapper, form input[type="password"], #loginForm, input[autocomplete="current-password"]';
  let backdrop;
  function quietPage(on) {
    if (!on) {backdrop?.remove();return;}
    if (backdrop?.isConnected || !document.documentElement) return;
    backdrop ||= document.createElement('style');
    backdrop.textContent=`
      body:has(> :is(#myanimelist,#list-container)):not(:has(${gateSelector})) {
        background:#100e0c!important;
      }
      body:not(:has(${gateSelector})) > :is(#myanimelist,#list-container):not(:has([role=dialog],dialog[open],#qc-cmp2-container,.fc-consent-root)) {
        visibility:hidden!important;
      }`;
    document.documentElement.append(backdrop);
  }
  // Release the tiny pre-parse CSS guard only after there is a DOM cover or
  // the route has explicitly opted out. Userscripts use just the DOM cover.
  function parsed(){
    if(!document.documentElement || !(globalThis.chrome?.runtime?.id || globalThis.browser?.runtime?.id))return;
    document.documentElement.setAttribute('data-mpg-parsed','');
  }
  if(previewOnly){
    if(document.documentElement)parsed();
    else {
      const ready=new MutationObserver(()=>{if(document.documentElement){ready.disconnect();parsed();}});
      ready.observe(document,{childList:true});
    }
  }
  // The extension's toolbar briefly visits home while profile.js finds the account.
  if (location.href==='https://myanimelist.net/?mpg=profile' &&
      (globalThis.browser?.runtime?.id || globalThis.chrome?.runtime?.id)) {
    const watch=new MutationObserver(()=>{if (document.documentElement) {watch.disconnect();quietPage(true);}});
    if (document.documentElement) quietPage(true);else watch.observe(document,{childList:true});
    const release=()=>{watch.disconnect();quietPage(false);};
    setTimeout(release,6000);
    window.addEventListener('pagehide',release,{once:true});
    return;
  }
  function nativeCover(target) {
    const a=target?.closest?.('a[href]');
    if (!a || a.closest('form,[contenteditable],.forum-topic-message,.comment,.spoiler,.user-profile-about') ||
        !a.querySelector('img') || !a.closest('#content,main,.widget-container')) return;
    try {
      const u=new URL(a.getAttribute('href'),location.origin);
      if (u.origin===location.origin && !u.username && !u.password && /^\/anime\/[1-9]\d{0,8}(?:\/[^/]+)?\/?$/.test(u.pathname)) return a;
    } catch { /* Skip malformed links. */ }
  }
  // On other MAL screens do nothing until a real anime image link is used.
  let firstCover;
  if (previewOnly) {
    if (/^\/(?:login|register|account|password|ownlist|editprofile|panel|mymessages|myreviews|dbchanges)/i.test(location.pathname)) return;
    firstCover=await waitForCover();
  }
  function waitForCover() {
    return new Promise(resolve=>{
      const events=['pointerover','focusin','pointerdown'];
      const begin=e=>{
        if (!nativeCover(e.target) || nativeGate()) return;
        for (const name of events) document.removeEventListener(name,begin,true);
        resolve(e);
      };
      for (const name of events) document.addEventListener(name,begin,true);
    });
  }
  if (document.getElementById('mpg-starting')) return;
  const dialogSelector='#qc-cmp2-main [role="dialog"], .qc-cmp-cleanslate [role="dialog"], .fc-consent-root [role="dialog"], dialog[open]:modal';
  const hasDialog=()=>[...document.querySelectorAll(dialogSelector)].some(el=>el.getClientRects().length && getComputedStyle(el).visibility==='visible');
  const curtain=document.createElement('div');
  curtain.id='mpg-starting';
  // Cover the native page during parsing. Never wait for all of MAL's scripts.
  const loadingRoot=curtain.attachShadow({mode:'open'});
  loadingRoot.innerHTML=`<style>
    :host{all:initial!important}
    div{position:fixed;inset:0;z-index:2147483647;background:#100e0c;display:grid;place-items:center;color:#fff}
    svg{width:44px;height:44px;opacity:0;animation:appear .18s ease .14s forwards}
    @keyframes appear{to{opacity:.88}}
    @media(prefers-reduced-motion:reduce){svg{opacity:.88;animation:none}}
  </style><div role="status" aria-label="MAL Poster Gallery"><svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M2 6 Q2 3 4 4 L9 7 Q12 6 15 7 L20 4 Q22 3 22 6 L21 15 Q20 19 12 22 Q4 19 3 15Z M5 10 Q5 15 11 15 Q10 11 5 10 M19 10 Q19 15 13 15 Q14 11 19 10"/></svg></div>`;
  const sessionSettings=new Map();
  let nativeFirst=previewOnly || !!((home && setting('autoHome')==='off') || (anime && setting('autoAnime')==='off') || (catalog && setting(reading?'autoReading':'autoCatalog')==='off')), expired=nativeFirst;
  const timeout=setTimeout(()=>{
    // Fail open on unrecognized or stalled documents. Never replace a page after the visitor starts using it.
    expired=nativeFirst=true;quietPage(false);
    curtain.remove();
  },6000);
  function uncover(keepBackdrop=false) { clearTimeout(timeout);curtain.remove();if (!keepBackdrop) quietPage(false); }
  const table=await new Promise(resolve=>{
    const observer=new MutationObserver(check);
    function check() {
      const html=document.documentElement;
      if(html){
        if(!expired && !curtain.isConnected){html.append(curtain);quietPage(true);}
        if(!html.hasAttribute('data-mpg-parsed'))parsed();
      }
      if (!expired && hasDialog()) { expired=true;curtain.remove();quietPage(true); }
      const data=match?document.querySelector('table.list-table[data-items]'):null;
      if (!data && document.readyState==='loading') return;
      observer.disconnect();
      document.removeEventListener('readystatechange',check);
      resolve(data);
    }
    observer.observe(document,{childList:true,subtree:true});
    document.addEventListener('readystatechange',check);
    check();
  });
  if (!document.body || (match && !table && !document.querySelector('#list_surround, #list-container .list-table'))) {
    uncover();
    return;
  }

  if (finderRoute && !document.querySelector('#content #advancedsearch')) {
    uncover();previewOnly=true;firstCover=await waitForCover();
  }
  const languageKey='anime-sahne.language';
  let tr=false;
  try { tr=localStorage.getItem(languageKey)==='tr'; } catch { /* English works without storage. */ }
  const t=(en,turkish)=>tr?turkish:en;
  const labels = tr ? { 7:'Tümü', 1:'İzleniyor', 2:'Tamamlandı', 3:'Beklemede', 4:'Bırakıldı', 6:'Planlandı' } :
    { 7:'All', 1:'Watching', 2:'Completed', 3:'On hold', 4:'Dropped', 6:'Plan to watch' };
  const owner = profile ? profile[1] : !match ? '' : document.body.dataset.ownerName || match[1];
  const params = new URLSearchParams(location.search);
  const status = Number(params.get('status'));
  const states = [7,1,2,3,4,6];
  const defaults = { duet:null, group:'both', saved:false, seed:null, tab:7, sort:'score', query:'', genre:'', type:'', length:'', discover:'', focus:false, index:0 };
  const state = { ...defaults, tab:states.includes(status) ? status : 7, large:false };
  const genreNames = {
    Action:'Aksiyon', Adventure:'Macera', 'Award Winning':'Ödüllü', Comedy:'Komedi',
    Drama:'Dram', Fantasy:'Fantastik', Gourmet:'Gurme', Horror:'Korku', Mystery:'Gizem',
    Romance:'Romantik', 'Sci-Fi':'Bilim kurgu', 'Slice of Life':'Gündelik yaşam',
    Sports:'Spor', Supernatural:'Doğaüstü', Suspense:'Gerilim', 'Avant Garde':'Avangart'
  };
  const fmt = new Intl.NumberFormat(t('en-US','tr-TR'));
  const fold = s => String(s || '').replace(/ı/g,'i').toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^a-z0-9\p{L}]+/gu,' ').trim();
  const str = x => typeof x === 'string' ? x.trim() : '';
  const num = x => Math.max(0, Number(x) || 0);
  const collator = new Intl.Collator(t('en','tr'), {numeric:true, sensitivity:'base'});
  const compare = {
    popular:(a,b)=>b.members-a.members, saved:(a,b)=>b.savedAt-a.savedAt,
    score:(a,b) => b.mal-a.mal, personal:(a,b) => b.score-a.score || b.mal-a.mal,
    name:(a,b) => collator.compare(a.title,b.title), recent:(a,b) => b.updated-a.updated,
    year:(a,b) => b.year-a.year, native:(a,b) => (a.peer?.order ?? 0)-(b.peer?.order ?? 0)
  };

  function covers(path) {
    if (!path) return [];
    try {
      const url = new URL(path, location.origin);
      if (url.origin !== 'https://cdn.myanimelist.net' || url.username || url.password) return [];
      const m = url.pathname.match(/^(?:\/r\/\d+x\d+)?(\/images\/anime\/\d+\/\d+)[lst]?(\.(?:jpe?g|webp|png))$/i);
      if (!m) return [];
      return [...new Set([url.origin+m[1]+'l'+m[2], url.origin+m[1]+m[2], url.href])];
    } catch { return []; }
  }
  function normalize(x) {
    const id = Number(x?.anime_id), title = str(x?.anime_title);
    if (!Number.isSafeInteger(id) || id <= 0 || !title) return null;
    const eng = str(x.anime_title_eng);
    const display = !tr && eng ? eng : title;
    const genres = [...new Set((Array.isArray(x.genres) ? x.genres : []).map(g=>str(g?.name)).filter(Boolean))];
    const translated = genres.map(g=>genreNames[g] || g);
    const format = str(x.anime_media_type_string);
    const type = tr ? ({ Movie:'Film', Special:'Özel', 'TV Special':'TV Özel' })[format] || format : format;
    const year = num(x.anime_season?.year);
    return {
      id, title:display, original:title, eng, year, type, format, airing:num(x.anime_airing_status), rawGenres:genres, members:num(x.anime_total_members), genres:tr ? translated : genres, images:covers(x.anime_image_path),
      url:'/anime/'+id, watched:num(x.num_watched_episodes), episodes:num(x.anime_num_episodes),
      rank:num(x.anime_popularity), mal:num(x.anime_score_val), score:num(x.score), status:num(x.status), updated:num(x.updated_at),
      again:!!Number(x.is_rewatching),
      search:fold([title, eng, str(x.title_localized), ...genres, ...translated, type, format, year || ''].join(' '))
    };
  }
  let skipped = 0;
  let items = new Map(), shown = [], offset = 0, loading = false, partial = false;
  const first = (()=>{ try { return JSON.parse(table?.dataset.items || 'null'); } catch { return null; } })();
  const fullPage = Array.isArray(first) && (!location.search || /^\?status=7$/.test(location.search)) && state.tab===7 &&
    (!params.has('status') || status===7) && (!document.body.dataset.query ||
    (()=>{try { const q=JSON.parse(document.body.dataset.query); return +q.status===7 && Object.keys(q).length===1; } catch {return false;} })());
  function add(rows) {
    if (!Array.isArray(rows)) throw new Error('List request failed');
    const batch = rows.map(normalize).filter(Boolean);
    if (rows.length && (!batch.length || (offset && batch.every(row=>items.has(row.id))))) throw new Error('Invalid or repeated page');
    if (offset===0 && items.size) {
      if (!batch.length) throw new Error('Unexpected empty list');
      items.clear(); skipped=0;
    }
    for (const row of batch) items.set(row.id,row);
    skipped+=rows.length-batch.length;
    offset += rows.length;
  }
  function listURL(name,start) {
    const url=new URL('/animelist/'+name+'/load.json',location.origin);
    url.searchParams.set('offset',String(start));
    url.searchParams.set('status','7');
    return url.href;
  }
  async function requestMAL(url,signal,format='json') {
    if (signal?.aborted) throw new DOMException('Cancelled','AbortError');
    const controller=new AbortController();
    const cancel=()=>controller.abort();
    const timer=setTimeout(cancel,18000);
    signal?.addEventListener('abort',cancel,{once:true});
    try {
      const target=new URL(url,location.origin);
      if (target.origin!==location.origin || target.username || target.password) throw Error('Unexpected MAL address');
      const r=await fetch(target.href,{mode:'same-origin',credentials:'same-origin',redirect:'error',signal:controller.signal,cache:'no-store'});
      if (format==='search' && (r.ok || r.status===404)) return await r.text();
      if (!r.ok) throw new Error('List request failed');
      return await r[format]();
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort',cancel);
    }
  }
  async function page() {
    const rows=await requestMAL(listURL(match[1],offset));
    add(rows);
    return rows.length;
  }
  let listReady;
  function loadMore() {
    if (!loading) listReady=finishList();
    return listReady;
  }
  async function finishList() {
    loading=true; partial=false; updateCounts();
    try {
      let length=300;
      while (length>=300) {
        length=await page();
        updateCounts();
      }
    } catch { partial=true; }
    finally { loading=false; refresh(); }
  }
  async function start() {
    let size;
    if (fullPage) {
      try { add(first); size=first.length; } catch { size=undefined; }
    }
    if (size===undefined && Array.isArray(first) && first.length) {
      // Display a filtered page immediately, then fetch the full list from offset zero.
      try { add(first); } catch { return; }
      offset=0;
      mount();
      loadMore();
      return;
    }
    if (size===undefined) {
      // If the classic-list request stalls, leave the native page available until the user opts in.
      try { size=await page(); } catch { return; }
      if (size===0 && !table) return;
    }
    mount();
    if (size>=300) loadMore();
  }

  const host = document.createElement('div');
  host.id = 'anime-sahne';
  host.lang = t('en','tr');
  const root = host.attachShadow({mode:'open'});
  const $ = selector=>root.querySelector(selector);
  const make = (tag,cls,text)=>{
    const el=document.createElement(tag);
    el.className=cls;
    if (text!=null) el.textContent=text;
    return el;
  };
  function feedbackLink() {
    const a=make('a','mpg-feedback',t('Suggestions & requests','Öneri ve istekler'));
    a.insertAdjacentHTML('afterbegin',icon('feedback'));
    a.title=t('Open Google Forms in a new tab','Google Formlar’ı yeni sekmede aç');
    a.href='https://forms.gle/kfT164peFMyXTfeh8';
    a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';
    return a;
  }
  const drawings = {
    feedback:'<path d="M8 17.5 3 21V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v6.5a4 4 0 0 1-4 4H8ZM7.5 8.5h9m-9 4H13"/>',
    similar:'<path d="M15 3H7a2 2 0 0 0-2 2v10m3 4H4a2 2 0 0 1-2-2V8"/><rect x="9" y="7" width="12" height="15" rx="2"/><path d="m15 10 1.3 3.2L19 14.5l-2.7 1.3L15 19l-1.3-3.2-2.7-1.3 2.7-1.3Z" fill="currentColor" stroke="none"/>',
    heart:'<path d="M20.4 5.4a5.5 5.5 0 0 0-7.8 0L12 6l-.6-.6a5.5 5.5 0 0 0-7.8 7.8L12 21.5l8.4-8.3a5.5 5.5 0 0 0 0-7.8Z"/>',
    compare:'<circle cx="8.5" cy="12" r="7"/><circle cx="15.5" cy="12" r="7"/><path fill="currentColor" stroke="none" d="M12 6Q19 12 12 18Q5 12 12 6"/>',
    chart:'<path d="M4 20V10m8 10V4m8 16v-7" stroke-width="3"/>',
    random:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 7h.1M17 7h.1M12 12h.1M7 17h.1M17 17h.1" stroke-width="3"/>',
    logo:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M2 6 Q2 3 4 4 L9 7 Q12 6 15 7 L20 4 Q22 3 22 6 L21 15 Q20 19 12 22 Q4 19 3 15Z M5 10 Q5 15 11 15 Q10 11 5 10 M19 10 Q19 15 13 15 Q14 11 19 10"/>',
    search:'<circle cx="10.5" cy="10.5" r="7.3"/><path d="m16 16 5 5"/>',
    close:'<path d="M6 6 18 18M6 18 18 6"/>',
    filters:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.3"/><circle cx="15" cy="17" r="2.3"/>',
    menu:'<path d="M3 5h18M3 12h18M3 19h18"/>',
    grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    focus:'<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M3 6v12M21 6v12"/>',
    out:'<path d="M6 18 18 6M6 6h12v12"/>',
    back:'<path d="M10 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4M10 12h11m-4-4 4 4-4 4"/>',
    left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',
    star:'<path fill="currentColor" stroke="none" d="M12 1.5 15.3 8l7.2 1.1-5.2 5.1 1.25 7.3L12 18l-6.55 3.5 1.25-7.3-5.2-5.1L8.7 8Z"/>',
    stack:'<rect x="8" y="5" width="12" height="16" rx="2"/><path d="M4 16V5q0-3 3-3h9"/>'
  };
  const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${drawings[name]}</svg>`;
  const button = (id,name,title) => `<button id="${id}" type="button" aria-label="${title}" title="${title}">${icon(name)}</button>`;
  // Only static markup here. All data from MAL goes through textContent.
  root.innerHTML = `
    <style>${styles()}</style>
    <main id="app" aria-label="${t('Anime gallery','Anime galerisi')}">
      <div class="ambient" aria-hidden="true"><div id="sky"></div></div>
      <header>
        <div class="bar">
          <a id="owner" title="${t('MyAnimeList profile','MyAnimeList profili')}">${icon('logo')}<span><b></b><small class="count"></small></span></a>
          <nav aria-label="${t('Watch status','İzleme durumu')}"></nav>
          <select id="status-select" aria-label="${t('Watch status','İzleme durumu')}"></select>
          <button id="return" hidden>${icon('left')}${t('Back to list','Listeye dön')}</button>
          <div class="tools">
            <button id="saved" aria-pressed="false">${icon('heart')}<span></span></button>
            ${button('random','random',t('Surprise me (R)','Rastgele seç (R)'))}
            <button id="compare" aria-label="${t('Compare with my list','Listemle karşılaştır')}" title="${t('Compare with my list','Listemle karşılaştır')}" aria-expanded="false">${icon('compare')}<span>${t('Compare','Karşılaştır')}</span></button>
            ${button('insights','chart',t('List stats','Liste istatistikleri'))}
            ${button('find','search',t('Search anime (/)','Anime ara (/)'))}
            ${button('mode','focus',t('Focus view','Odak görünümü'))}
            ${button('options','filters',t('Sort and filter','Sırala ve filtrele'))}
            <button id="mal" title="${t('Back to the original list','Özgün MAL listesine dön')}" aria-label="${t('Back to the original list','Özgün MAL listesine dön')}">MAL ${icon('back')}</button>
          </div>
        </div>
        <div class="search" hidden>${icon('search')}<input type="search" aria-label="${t('Search this list','Listede ara')}" placeholder="${t('Search by title, genre or year…','Anime, tür veya yıl ara…')}" autocomplete="off" />
          <a id="find-anime" href="/anime.php">${t('Search MAL','MAL’da ara')} →</a><span id="results"></span>${button('clear','close',t('Close search','Aramayı kapat'))}</div>
        <section id="stats" class="panel" hidden aria-label="${t('List stats','Liste istatistikleri')}"></section>
        <section id="settings" class="panel" hidden aria-label="${t('Display options','Görünüm')}">
          <small id="version">MAL Poster Gallery · 3.4.1</small>
          <label class="size">${t('Poster effects','Afiş efektleri')}<input id="effects" type="checkbox"></label>
          <label class="size" id="glass-setting">${t('Glass shatter on hover','Bekleyince cam kırılması')}<input id="glass" type="checkbox"></label>
          <label class="size" id="summon-setting">${t('Favorite transitions','Favori geçişleri')}<input id="summon" type="checkbox"></label>

          <label class="size">${t('Dial clicks in focus view','Odak görünümünde tık sesi')}<input id="clicks" type="checkbox"></label>
          <small id="motion-info" hidden>${t('Your system prefers less motion. These switches only affect the gallery.','Sistemde hareket azaltma açık. Bu seçimler yalnızca galeriyi etkiler.')}</small>
          <label>${t('Sort by','Sıralama')}<select id="sort"><option value="duet" hidden>${t('Comparison order','Karşılaştırma sırası')}</option><option value="custom" hidden>${t('My order','Özel sıram')}</option><option value="saved" hidden>${t('Recently saved','Son kaydedilen')}</option><option value="score">${t('MAL score','MAL puanı')}</option><option value="popular">${t('Most popular','En popüler')}</option><option value="personal">${t('List owner’s score','Liste sahibinin puanı')}</option><option value="native">${t('List order','Liste sırası')}</option><option value="recent">${t('Recently updated','Son güncellenen')}</option><option value="year">${t('Newest releases','En yeni yapım')}</option><option value="name">${t('Title (A–Z)','Ada göre (A–Z)')}</option></select></label>
          <label id="discover-setting">${t('Discover','Keşfet')}<select id="discover">
            <option value="">${t('All titles','Tüm yapımlar')}</option>
            <option value="gems">${t('Hidden gems','Saklı hazineler')}</option>
            <option value="higher">${t('Rated higher here','Listede daha yüksek')}</option>
            <option value="lower">${t('Rated lower here','Listede daha düşük')}</option>
          </select></label>
          <div id="order-help"><small>${t('Drag a poster to move it, or use Shift + arrow keys. Your order is saved on this device.','Afişi sürükle veya Shift ve ok tuşlarıyla taşı. Sıran bu cihazda saklanır.')}</small><button id="forget-order" hidden>${t('Clear my order','Özel sıramı sil')}</button></div>
          <label>${t('Genre','Tür')}<select id="genre"></select></label>
          <label>Format<select id="type"></select></label>
          <label>${t('Episodes','Bölüm sayısı')}<select id="length">
            <option value="">${t('Any length','Tüm uzunluklar')}</option>
            <option value="short">${t('1–13 episodes','1–13 bölüm')}</option>
            <option value="medium">${t('14–26 episodes','14–26 bölüm')}</option>
            <option value="long">${t('27+ episodes','27+ bölüm')}</option>
            <option value="final">${t('One episode left','Son bölüm kaldı')}</option>
            <option value="left">${t('1–3 episodes left','Son 1–3 bölüm')}</option>
          </select></label>
          <label class="size">${t('Larger covers','Daha büyük kapaklar')}<input id="large" type="checkbox"></label>
          <label>${t('Language (reloads page)','Dil (sayfayı yeniler)')}<select id="language"><option value="en">English</option><option value="tr">Türkçe</option></select></label>
          <small id="storage-error" role="alert" hidden>${t('Enable site storage to change language.','Dili değiştirmek için site depolamasına izin ver.')}</small>
          <button class="reset">${t('Reset settings','Ayarları sıfırla')}</button>
          <div id="transfer">
            <b>${t('Favorites backup','Favori yedeği')}</b>
            <div>
              <button id="export">${t('Save file','Dosyaya kaydet')}</button>
              <button id="import">${t('Restore file','Yedekten ekle')}</button>
            </div>
            <input id="backup-file" type="file" accept=".json,application/json" hidden>
            <small role="status">${t('Restoring adds missing favorites and keeps yours.','Yalnızca eksik favoriler eklenir. Kayıtların korunur.')}</small>
          </div>
        </section>
      </header>
      <div id="motion-tip" hidden>
        <span>${t('Reduced motion is on.','Hareket azaltma açık.')}</span>
        <button id="enable-motion">${t('Enable gallery effects','Galeri efektlerini aç')}</button>
        ${button('keep-still','close',t('Keep reduced motion','Hareketi azaltmaya devam et'))}
      </div>
      <div class="note" role="status" hidden><span></span> <button id="retry">${t('Retry','Yeniden dene')}</button></div>
      <div class="toast" hidden><span role="status"></span><button id="undo" aria-keyshortcuts="U" title="${t('Undo (U)','Geri al (U)')}" hidden>${t('Undo','Geri al')}</button><button id="refresh-extension" hidden>${t('Reload list','Listeyi yenile')}</button></div>
      <form id="compare-form" hidden>
        <span id="compare-message" role="status"></span>
        <input id="reader" aria-label="${t('Your MAL username','MAL kullanıcı adın')}" placeholder="${t('Your MAL username','MAL kullanıcı adın')}" autocomplete="off" spellcheck="false" maxlength="32" required>
        <button id="compare-run" type="submit">${t('Compare','Karşılaştır')}</button>
        ${button('compare-cancel','close',t('Cancel comparison','Karşılaştırmayı iptal et'))}
      </form>
      <div id="related" hidden>
        <button id="related-back">${icon('left')}<span></span></button>
        <div class="seed"></div>
        <div class="explain"></div>
      </div>
      <div id="filters" hidden></div>
      <div id="scroll" tabindex="-1">
      <section id="duet" hidden aria-label="${t('List comparison','Liste karşılaştırması')}">
        <div id="duet-head" role="status">
          <strong id="affinity"></strong>
          <div><b id="duet-title"></b><div id="duet-detail"></div></div>
        </div>
        <div id="duet-groups"></div>
        <div id="duet-hint"></div>
      </section>
        <section id="showcase" hidden>
          <div class="backdrop" aria-hidden="true"></div>
          <div class="feature">
            <div class="collection">${icon('heart')}<span></span></div>
            <a id="feature-title" target="_blank" rel="noopener noreferrer"></a>
            <div id="feature-meta"></div>
            <div class="feature-actions">
              <button id="feature-similar">${icon('similar')}${t('Find similar','Benzerlerini bul')}</button>
              <button id="feature-open">${icon('focus')}${t('Focus view','Odak görünümü')}</button>
              ${button('feature-prev','left',t('Previous favorite','Önceki favori'))}
              ${button('feature-next','right',t('Next favorite','Sonraki favori'))}
            </div>
          </div>
          <button id="stack" aria-label="${t('Open featured poster in focus view','Seçili afişi odakta aç')}"></button>
        </section>
        <div id="shelf-bar" hidden><div></div><select id="shelf-sort" aria-label="${t('Sort favorites','Favorileri sırala')}"></select></div>
        <div class="grid"></div>
        <section id="stage" hidden aria-label="${t('Focus view','Odak görünümü')}">
          <div id="reel" role="group" aria-label="${t('Drag to spin','Çevirmek için sürükle')}"></div>
          <div id="ticks" aria-hidden="true"><i></i></div><div id="caption"></div>
          <div class="step"><button id="stage-heart" class="like">${icon('heart')}</button>${button('prev','left',t('Previous anime','Önceki anime'))}<span></span>${button('next','right',t('Next anime','Sonraki anime'))}<button id="stage-similar">${icon('similar')}${t('Find similar','Benzerlerini bul')}</button></div>
        </section>
        <div class="empty" hidden>${icon('stack')}<h2></h2><p></p><button class="reset">${t('Show all','Tümünü göster')}</button></div>
      </div>
      <small class="signature" aria-label="byDogukan">byDogukan</small>
      <div class="sr" role="status" aria-live="polite"></div>
    </main>
    <button id="resume" hidden>${icon('logo')} ${t('Back to gallery','Galeriye dön')}</button>`;

  const app=$('#app'), grid=$('.grid'), scroller=$('#scroll'), panel=$('#settings'), search=$('.search'), input=$('input[type=search]');
  let active=null, limit=0, tap=null;
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const motionKeys={effects:'mpg.posterEffects',glass:'mpg.glass',runes:'mpg.runes',summon:'mpg.summon',clicks:'mpg.dialClicks',notice:'mpg.motionNotice'};
  const preferences={};
  try {
    for (const [name,key] of Object.entries(motionKeys)) preferences[name]=localStorage.getItem(key);
  } catch { /* Session only. */ }
  const favorites=new Map();
  const stats=$('#stats');
  let featureIndex=0, toastTimer;
  const trail=[];
  const similarOption=make('option','',t('Closest match','En benzer'));
  similarOption.value='match';
  $('#sort').prepend(similarOption);
  $('#sort option[value="duet"]').disabled=true;
  const filterKeys=['genre','type','length','discover'];
  const tabs = new Map();
  for (const n of states) {
    const tab=make('button','tab',labels[n]);
    tab.onclick=()=>{state.tab=n; refresh(true);};
    $('nav').append(tab);
    const option=make('option','',labels[n]);
    option.value=n;
    $('#status-select').append(option);
    tabs.set(n,tab);
  }
  // Compare only on request. A list page often links to its owner instead of
  // the visitor, so only trust the session menu on MAL's own home page.
  const compareButton=$('#compare'), prompt=$('#compare-form'), username=$('#reader');
  const groupLabels={
    both:t('Both watched','Ortak izlenenler'), gaps:t('Score gaps','Puan farkları'),
    loved:t('Both loved','Ortak 8+'), picks:t('New to you','Senin için')
  };
  let lookup=null;
  const scoreOf=row=>Number.isInteger(row?.score) && row.score>=1 && row.score<=10 ? row.score : 0;
  const seen=row=>!!row && (row.watched>0 || row.status===2 || row.again);
  function compareLists(name,mine,otherList=items) {
    let rated=0,close=0,order=0;
    const groups={both:[],gaps:[],loved:[],picks:[]};
    for (const row of otherList.values()) {
      if (!seen(row)) continue;
      const other=mine.get(row.id);
      const theirs=scoreOf(row), yours=scoreOf(other);
      // Retain the MAL position independently of the ranking within each group.
      const pair={...row,score:theirs,peer:{score:seen(other)?yours:0,planned:other?.status===6,order:order++}};
      if (seen(other)) {
        groups.both.push(pair);
        if (!theirs || !yours) continue;
        const gap=Math.abs(theirs-yours);
        rated++;
        if (gap<=1) close++;
        if (gap) groups.gaps.push(pair);
        if (Math.min(theirs,yours)>=8) groups.loved.push(pair);
      } else if (theirs>=8 && (!other || other.status===6)) {
        groups.picks.push(pair);
      }
    }
    const delta=r=>Math.abs(r.score-r.peer.score);
    const mutual=(a,b)=>(b.score+b.peer.score)-(a.score+a.peer.score) || compare.score(a,b);
    groups.both.sort(mutual);
    groups.gaps.sort((a,b)=>delta(b)-delta(a) || compare.personal(a,b));
    groups.loved.sort(mutual);
    groups.picks.sort(compare.personal);
    return {name,groups,rated,close};
  }
  async function visitor(signal) {
    if (document.querySelector('.header-menu .header-info a[href*="/login.php"]')) return '';
    const html=await requestMAL('/',signal,'text');
    // Keep the document inert. No scripts, images or links are mounted.
    const template=document.createElement('template');
    template.innerHTML=html;
    return account(template.content);
  }
  async function readPeer(name,signal,full=false) {
    const rows=new Map();
    for (let start=0; ; ) {
      const page=await requestMAL(listURL(name,start),signal);
      if (!Array.isArray(page) || (!start && !page.length)) throw new Error('Unavailable list');
      for (const entry of page) {
        const id=Number(entry?.anime_id), status=Number(entry?.status);
        const watched=Number(entry?.num_watched_episodes);
        if (!Number.isSafeInteger(id) || id<=0 || rows.has(id) || ![1,2,3,4,6].includes(status) ||
            !Number.isSafeInteger(watched) || watched<0 || entry.num_watched_episodes==null) throw new Error('Incomplete list');
        const row=full?normalize(entry):{status,watched,score:Number(entry.score),again:!!Number(entry.is_rewatching)};
        if (!row) throw new Error('Missing entry');
        rows.set(id,row);
      }
      if (page.length<300) return rows;
      start+=page.length;
    }
  }
  function closeLookup() {
    lookup?.abort();
    lookup=null;
    prompt.hidden=true;
    username.value='';
    compareButton.setAttribute('aria-expanded',String(!!state.duet));
  }
  function askReader(text,editable=true) {
    prompt.hidden=false;
    compareButton.setAttribute('aria-expanded','true');
    $('#compare-message').textContent=text;
    username.hidden=$('#compare-run').hidden=!editable;
    if (editable) {username.focus();username.select();}
  }
  async function beginComparison(manual='') {
    options(false);showStats(false);
    lookup?.abort();
    const task=lookup=new AbortController();
    if (loading) {
      askReader(t('Finishing this list…','Liste yükleniyor…'),false);
      await listReady;
      if (task!==lookup) return;
    }
    if (partial || skipped) {
      askReader(t('Load the full list before comparing.','Karşılaştırmadan önce listenin tamamını yükle.'),false);
      return;
    }
    try {
      askReader(t('Checking your MAL profile…','MAL profiline bakılıyor…'),false);
      const name=manual || await visitor(task.signal).catch(()=>'');
      if (task!==lookup) return;
      if (!/^[A-Za-z0-9_-]+$/.test(name)) {
        askReader(t('Enter your MAL username to compare lists.','Karşılaştırmak için MAL kullanıcı adını gir.'));
        return;
      }
      if ([match[1],owner].some(s=>s.toLowerCase()===name.toLowerCase())) {
        askReader(t('This is your list. Open someone else’s list to compare.','Bu senin listen. Karşılaştırmak için başka birinin listesini aç.'),false);
        return;
      }
      username.value=name;
      askReader(t('Loading your list…','Listen yükleniyor…'),false);
      const mine=await readPeer(name,task.signal);
      if (task!==lookup) return;
      const duet=compareLists(name,mine);
      closeLookup();
      openView(null,duet);
    } catch {
      if (task===lookup) askReader(t('Couldn’t read the full list. Check the name, privacy settings or connection.','Listenin tamamı okunamadı. Adı, gizlilik ayarlarını veya bağlantını kontrol et.'));
    }
  }
  function drawComparison() {
    const d=state.duet;
    $('#duet').hidden=!d;
    if (!d) {
      if (!$('#duet-title').textContent) return;
      $('#duet-title').textContent=$('#duet-detail').textContent=$('#affinity').textContent=$('#duet-hint').textContent='';
      $('#affinity').style.removeProperty('--portion');
      for (const btn of root.querySelectorAll('[data-group]')) {
        btn.removeAttribute('aria-pressed');
        btn.querySelector('b').textContent='';
      }
      return;
    }
    const pct=d.rated>=5 ? Math.round(100*d.close/d.rated) : null;
    $('#affinity').textContent=pct==null?'—':tr?'%'+pct:pct+'%';
    $('#affinity').style.setProperty('--portion',(pct||0)+'%');
    $('#duet-title').textContent=t('Taste match','Zevk uyumu')+' · '+d.name+' × '+owner;
    $('#duet-detail').textContent=pct==null ?
      t('Both rated '+d.rated+' titles. A match needs at least 5.',d.rated+' ortak puan var. Uyum için en az 5 gerekiyor.') :
      t(d.close+' of '+d.rated+' ratings within one point',d.rated+' ortak puanın '+d.close+' tanesinde fark en fazla 1');
    for (const btn of root.querySelectorAll('[data-group]')) {
      const key=btn.dataset.group;
      btn.setAttribute('aria-pressed',String(key===state.group));
      btn.querySelector('b').textContent=fmt.format(d.groups[key].length);
    }
    $('#duet-hint').textContent=({
      both:t('You both watched at least one episode, completed the anime or started a rewatch.','İkiniz de en az bir bölüm izlediniz, bitirdiniz veya tekrar izlemeye başladınız.'),
      gaps:t('You gave these different ratings.','Farklı puan verdiğiniz animeler.'),
      loved:t('You both gave these an 8 or higher.','İkinizin de en az 8 puan verdiği animeler.'),
      picks:owner+t(' gave these an 8 or higher. You haven’t started them yet.',' bu animelere en az 8 verdi. Sen henüz başlamadın.')
    })[state.group];
  }
  function pairScores(row) {
    const line=make('div','pair');
    const theirs=scoreOf(row), yours=row.peer.score;
    const value=state.group==='picks'?(row.peer.planned?labels[6]:t('Not on list','Listende yok')):t('You','Sen')+' '+(yours || '—');
    const gap=theirs && yours?Math.abs(theirs-yours):null;
    const chip=make('b','',gap==null?'·':gap?'Δ '+gap:'=');
    chip.setAttribute('aria-label',gap==null?'':t('Score gap ','Puan farkı ')+gap);
    const name=make('span','',owner);name.title=owner;
    const score=make('strong','',theirs || '—');
    line.append(make('strong','',value),chip,name,score);
    return line;
  }

  function updateCounts() {
    const counts={7:items.size};
    for (const row of items.values()) counts[row.status]=(counts[row.status]||0)+1;
    for (const [n,tab] of tabs) {
      tab.hidden=n!==7 && !counts[n] && n!==state.tab;
      tab.setAttribute('aria-pressed',String(n===state.tab));
      const opt=$('#status-select option[value="'+n+'"]');
      opt.hidden=tab.hidden; opt.disabled=tab.hidden;
      opt.textContent=labels[n]+' · '+fmt.format(counts[n]||0);
      tab.title=labels[n]+' · '+fmt.format(counts[n]||0);
    }
    $('#status-select').value=String(state.tab);
    $('.count').textContent=fmt.format(items.size)+(loading?t(' + loading…',' + yükleniyor…'):partial?t(' anime · incomplete',' anime · eksik'):' anime');
    $('.note').hidden=state.saved || (!partial && !skipped);
    $('#retry').hidden=!partial;
    $('.note span').textContent=partial?t('Only part of the list loaded.','Liste eksik yüklendi.'):
      t('Some entries could not be read.','Bazı kayıtlar okunamadı.');
    if (loading && !state.saved) $('.empty h2').textContent=t('Loading list…','Liste yükleniyor…');
  }
  function choices(key,values) {
    const select=$('#'+key);
    const all=make('option','',t('All','Tümü')); all.value='';
    select.replaceChildren(all);
    for (const v of [...new Set(values.filter(Boolean))].sort(collator.compare)) select.append(make('option','',v));
    if (state[key] && !values.includes(state[key])) select.append(make('option','',state[key]));
    select.value=state[key];
  }
  function discovery(row) {
    if (!state.discover) return true;
    if (!row.mal) return false;
    if (state.discover==='gems') return row.mal>=7.5 && row.rank>1500;
    if (!row.score) return false;
    const gap=row.score-row.mal;
    return state.discover==='higher'?gap>=1.5:gap<=-1.5;
  }
  function discoveryNote(row) {
    if (state.discover==='gems') return t('Popularity #','Popülerlik #')+fmt.format(row.rank);
    return (row.score>row.mal?'+':'')+(row.score-row.mal).toFixed(2)+t(' vs MAL',' · MAL farkı');
  }

  function matchesLength(row) {
    if (!state.length) return true;
    const n=row.episodes;
    if (!n) return false;
    if (state.length==='final') return [1,3].includes(row.status) && n-row.watched===1;
    if (state.length==='left') return [1,3].includes(row.status) && n>row.watched && n-row.watched<=3;
    if (state.length==='short') return n<=13;
    return state.length==='medium'?n>13 && n<=26:n>26;
  }

  // Rank by actual shared MAL genres, then by how specific the overlap is.
  // Tags, personal scores and watch history never enter the comparison.
  function shared(row) {
    return row.genres.filter((_,i)=>state.seed.rawGenres.includes(row.rawGenres[i]));
  }
  function relatedRows(rows) {
    const matches=[];
    for (const row of rows) {
      if (row.id===state.seed.id) continue;
      const common=shared(row).length;
      if (common) matches.push({row,common});
    }
    if (state.sort==='match') matches.sort((a,b)=>b.common-a.common || a.row.rawGenres.length-b.row.rawGenres.length ||
      Number(b.row.format===state.seed.format)-Number(a.row.format===state.seed.format) ||
      compare.score(a.row,b.row) || compare.name(a.row,b.row));
    return matches.map(match=>match.row);
  }
  const defaultSort=()=>state.duet?'duet':state.saved?'saved':state.seed?'match':'score';
  // Separate local orders for each MAL list and one shared favorites shelf.
  // Only a deliberate move writes an order. Public list data stays untouched.
  const listLayout={}, shelfLayout={key:'mpg.order.shelf'};
  const layout=()=>state.saved?shelfLayout:listLayout;
  const orderMode=(scope,normal)=>scope.value?.enabled?'custom':normal;
  function normalizeOrder(data) {
    if (!Array.isArray(data?.ids) || !data.ids.length || !data.ids.every(id=>Number.isSafeInteger(id) && id>0)) return null;
    return {enabled:data.enabled===true,ids:[...new Set(data.ids)]};
  }
  async function loadOrders() {
    try {
      const bytes=new TextEncoder().encode(match[1].toLowerCase());
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      listLayout.key='mpg.order.list.'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
      const keys=[listLayout.key,shelfLayout.key];
      const data=storeAPI?await storeAPI.get(keys):null;
      for (const scope of [listLayout,shelfLayout]) {
        scope.value=normalizeOrder(data?data[scope.key]:decode(localStorage.getItem(scope.key)));
      }
      state.sort=orderMode(listLayout,state.sort);
    } catch { /* Browsing still works without persistence. */ }
  }
  const fixedOrder=(view=state)=>!!(view.seed || view.duet);
  function rememberOrder(scope,value) {
    scope.value=value;
    for (const entry of trail) {
      if (fixedOrder(entry.state) || entry.state.saved!==(scope===shelfLayout)) continue;
      if (value?.enabled) entry.state.sort='custom';
      else if (entry.state.sort==='custom') entry.state.sort=entry.state.saved?'saved':'score';
    }
  }
  function receivedOrder(key,data) {
    const scope=[listLayout,shelfLayout].find(item=>item.key===key);
    if (!scope) return;
    const value=normalizeOrder(data);
    if (JSON.stringify(scope.value)===JSON.stringify(value)) return;
    rememberOrder(scope,value);
    if (layout()===scope && !fixedOrder()) {
      if (value?.enabled) state.sort='custom';
      else if (state.sort==='custom') state.sort=defaultSort();
      refresh();
    }
  }
  function persistOrder(scope,value) {
    rememberOrder(scope,value);
    const warn=()=>queueMicrotask(()=>message(t('Order changed for this page only. Check storage.','Sıra yalnızca bu sayfada değişti. Depolamayı kontrol et.')));
    try {
      if (!scope.key) return warn();
      if (storeAPI) {
        const result=value?storeAPI.set({[scope.key]:value}):storeAPI.remove(scope.key);
        result.catch(warn);
      } else if (value) localStorage.setItem(scope.key,JSON.stringify(value));
      else localStorage.removeItem(scope.key);
    } catch { warn(); }
  }
  function sortRows(rows,sort=state.sort) {
    if (sort==='custom') {
      const ids=layout().value?.ids || [];
      const positions=new Map(ids.map((id,i)=>[id,i]));
      return rows.sort((a,b)=>(positions.get(a.id)??ids.length)-(positions.get(b.id)??ids.length));
    }
    return sort==='match' || sort==='duet'?rows:rows.sort(compare[sort]);
  }
  function setSort(key) {
    const scope=layout();
    if (!fixedOrder() && scope.value && scope.value.enabled!==(key==='custom')) {
      persistOrder(scope,{...scope.value,enabled:key==='custom'});
    }
    state.sort=key;
    refresh(true);
  }
  function forgetOrder() {
    const scope=layout(),previous=scope.value,oldSort=state.sort;
    persistOrder(scope,null);
    if (state.sort==='custom') state.sort=defaultSort();
    refresh(true);
    message(t('Custom order cleared','Özel sıra silindi'),()=>{
      if (scope.value) return;
      persistOrder(scope,previous);
      if (scope===layout() && !fixedOrder()) {state.sort=oldSort;refresh(true);}
    });
  }
  function movePoster(from,to,keyboard=false) {
    if (from===to || !shown[from] || !shown[to] || fixedOrder() || (state.saved && release)) return;
    if (!state.saved && (loading || partial || skipped)) {
      message(t('Load the full list before rearranging.','Sıralamadan önce listenin tamamını yükle.'));
      return;
    }
    const scope=layout(),previous=scope.value,oldSort=state.sort;
    const all=listRows();
    // A temporary sort inside a filter only rearranges the visible subset
    // of the saved layout, never the hidden slots of that layout.
    sortRows(all,previous && shown.length<all.length?'custom':oldSort);
    const ids=shown.map(row=>row.id),slots=new Set(ids);
    const [id]=ids.splice(from,1);
    ids.splice(to,0,id);
    // Substitute only the slots in this filter. Unseen titles stay put.
    let n=0;
    const next={enabled:true,ids:all.map(row=>slots.has(row.id)?ids[n++]:row.id)};
    const apply=(value,sort)=>{
      persistOrder(scope,value);
      if (layout()!==scope || fixedOrder()) return;
      state.sort=sort;
      const y=scroller.scrollTop;
      refresh();
      if (state.focus) return;
      scroller.scrollTop=y;
      const moved=grid.querySelector('[data-id="'+id+'"] .poster');
      if (keyboard && moved) {
        moved.focus({preventScroll:true});
        moved.scrollIntoView({block:'nearest'});
      }
      if (motionEnabled('effects')) moved?.animate([{transform:'scale(.94)',opacity:.7},{transform:'none',opacity:1}],{duration:220,easing:'ease-out'});
    };
    apply(next,'custom');
    message(t('Moved to position ','Yeni konum · ')+fmt.format(to+1),()=>{
      if (scope.value?.ids===next.ids) apply(previous,oldSort);
      else message(t('The order has changed since this move.','Bu taşımadan sonra sıra değişti.'));
    });
  }
  function refreshControls(total) {
    drawComparison();
    $('#order-help').hidden=fixedOrder();
    const noOrder=fixedOrder() || !layout().value;
    $('#forget-order').hidden=noOrder;
    for (const opt of root.querySelectorAll('option[value="custom"]')) opt.disabled=opt.hidden=noOrder;
    $('#length').value=state.length;
    $('#discover').value=state.discover;
    $('#discover-setting').hidden=state.saved;
    const filters=$('#filters');
    filters.replaceChildren();
    for (const key of filterKeys) {
      if (!state[key]) continue;
      const select=$('#'+key);
      const label=select.selectedOptions[0]?.textContent || state[key];
      const clear=make('button','');
      clear.dataset.clear=key;
      clear.setAttribute('aria-label',t('Remove filter','Filtreyi kaldır')+' · '+label);
      clear.innerHTML=icon('close');
      clear.prepend(make('span','',label));
      clear.onclick=()=>{state[key]='';refresh(true);$('#options').focus();};
      filters.append(clear);
    }
    filters.hidden=!filters.childElementCount;
    if (!filters.hidden) filters.prepend(make('b','',total+t(' results',' sonuç')));
    $('#options').classList.toggle('changed',!filters.hidden || state.sort!==defaultSort() || state.large);
    $('#sort').value=state.sort;
    if (state.saved) $('#shelf-sort').value=state.sort;
    const box=$('#related');
    box.hidden=!state.seed;
    if (state.seed) {
      const seed=state.seed;
      const from=trail.at(-1)?.state;
      $('#related-back span').textContent=from?.saved?t('Back to favorites','Favorilere dön'):
        from?.duet?t('Back to comparison','Karşılaştırmaya dön'):from?.seed?t('Back','Geri'):t('Back to list','Listeye dön');
      const seedTitle=make('strong','',seed.title);
      seedTitle.title=seed.title;
      const text=make('div','');
      text.append(make('small','',t('More like','Benzerleri')),seedTitle);
      $('.seed').replaceChildren(poster(seed,true),text);
      $('.explain').textContent=total+t(shown.length===1?' match':' matches',' eşleşme')+' · '+
        t('Shared genres','Ortak türler');
    }
    if (state.saved) {
      $('#shelf-bar div').replaceChildren(make('b','',shown.length===favorites.size?t('All favorites','Tüm favoriler'):t('Matching favorites','Eşleşen favoriler')),make('span','',total));
    }
  }
  function listRows() {
    if (state.duet) return state.duet.groups[state.group];
    const all=[...(state.saved?favorites:items).values()];
    // A saved cover may have an older score. Use the public value from this
    // list when present, without copying any watch history to the shelf.
    if (state.saved) all.forEach((row,i)=>{
      const current=items.get(row.id);
      if (current?.mal) all[i]={...row,mal:current.mal};
    });
    return all;
  }
  function refresh(reset=false) {
    cancelDrag();
    const previousRows=shown;
    picks=[];
    const position=reset?null:viewport();
    const feature=reset?null:shown[featureIndex]?.id;
    const oldId=state.focus && !reset ? shown[state.index]?.id : null;
    const oldIndex=state.index;
    const all=listRows();
    const rows=state.seed?relatedRows(all):all;
    updateCounts();
    choices('genre',rows.flatMap(r=>r.genres));
    choices('type',rows.map(r=>r.type));
    const words=fold(state.query).split(' ').filter(Boolean);
    shown=rows.filter(r=>(state.tab===7 || r.status===state.tab) && (!state.genre || r.genres.includes(state.genre))
      && (!state.type || state.type===r.type) && matchesLength(r) && discovery(r) && words.every(w=>r.search.includes(w)));
    sortRows(shown);
    state.index=oldId ? shown.findIndex(x=>x.id===oldId) : 0;
    if (state.index<0) state.index=Math.max(0,Math.min(oldIndex,shown.length-1));
    const total=fmt.format(shown.length);
    $('#random').disabled=!shown.length;
    $('#mode').disabled=!shown.length;
    if (!shown.length) state.focus=false;
    if (!stats.hidden) drawStats();
    const index=feature?shown.findIndex(r=>r.id===feature):-1;
    featureIndex=reset?0:index>=0?index:Math.min(featureIndex,Math.max(0,shown.length-1));
    $('#results').textContent=total;
    $('.sr').textContent=total+t(' results',' sonuç');
    refreshControls(total);
    $('.empty').hidden=!!shown.length;
    $('.empty h2').textContent=loading?t('Loading list…','Liste yükleniyor…'):items.size?t('No matches','Eşleşen anime yok'):t('This list is empty','Liste henüz boş');
    $('.empty p').textContent='';
    $('.empty button').hidden=!rows.length;
    if (state.seed && !rows.length && !loading) {
      $('.empty h2').textContent=t('No shared genres','Ortak tür bulunamadı');
      $('.empty p').textContent=t('Try another poster or open a different list.','Başka bir afiş veya liste dene.');
    } else if (state.duet && !rows.length) {
      $('.empty h2').textContent=({
        both:t('No shared watches yet','Ortak izlenen anime yok'),
        loved:t('No shared 8+ ratings yet','İkinizin de en az 8 verdiği anime yok'),
        gaps:t('No score gaps to show','Gösterilecek puan farkı yok'),
        picks:t('No new picks at 8 or above','8 ve üzeri yeni öneri yok')
      })[state.group];
      $('.empty p').textContent=t('Try another comparison tab.','Başka bir karşılaştırma sekmesini dene.');
    } else if (state.saved) {
      $('.empty h2').textContent=rows.length?t('No matches','Eşleşen anime yok'):t('No favorites yet','Henüz favori yok');
      if (!rows.length) $('.empty p').textContent=t('Select the heart on a poster to save it here.','Buraya eklemek için afişteki kalbe dokun.');
    }
    if (!reset && !state.focus && !state.saved && limit>0 && limit<=shown.length &&
        previousRows.slice(0,limit).every((r,i)=>r===shown[i])) {
      requestAnimationFrame(fillViewport);
      return;
    }
    render(reset,previousRows);
    if (position) restoreViewport(position);
  }
  // Store one record per title so concurrent tabs never replace each other's collections.
  const extension=typeof browser!=='undefined' && browser.runtime?.id ? browser : globalThis.chrome;
  const storeAPI=extension?.runtime?.id ? extension.storage?.local : null;
  const prefix='mpg.favorite.';
  const pendingWrites=new Set();
  const toast=$('.toast'), undo=$('#undo'), reloadList=$('#refresh-extension');
  reloadList.onclick=()=>location.reload();
  function dismiss() { clearTimeout(toastTimer); toast.hidden=true; reloadList.hidden=undo.hidden=true; undo.onclick=null; }
  function autoDismiss() {
    clearTimeout(toastTimer);
    if (!toast.matches(':hover,:focus-within')) toastTimer=setTimeout(dismiss,!reloadList.hidden?12000:undo.hidden?2400:7500);
  }
  toast.onpointerenter=toast.onfocusin=()=>clearTimeout(toastTimer);
  toast.onpointerleave=toast.onfocusout=autoDismiss;
  function message(text,action,reload=false) {
    reloadList.hidden=!reload;
    $('.toast span').textContent=text;
    toast.hidden=false;
    undo.hidden=!action;
    undo.onclick=action?()=>{dismiss();action();}:null;
    autoDismiss();
  }
  function storageFailure(error) {
    // Updating an unpacked extension disconnects its old tabs. Keep the
    // existing storage area and wait for the visitor to reconnect this tab.
    const reason=String(error?.message || '');
    if (storeAPI && (!extension.runtime?.id || /context invalidated|extension has been unloaded/i.test(reason))) {
      message(t('Extension reloaded. Refresh this list and try again.','Uzantı yenilendi. Listeyi yenileyip tekrar dene.'),null,true);
    } else if (error?.name==='QuotaExceededError' || /quota/i.test(reason)) {
      message(t('Storage is full. Back up your favorites before freeing space.','Depolama dolu. Yer açmadan önce favorilerini yedekle.'));
    } else if (error?.name==='SecurityError' || error?.name==='NotAllowedError') {
      message(t('Storage is blocked. Check site permissions for MyAnimeList.','Depolama engellendi. MyAnimeList site izinlerini kontrol et.'));
    } else {
      message(t('Favorites unavailable. Reload this list and try again.','Favorilere erişilemiyor. Listeyi yenileyip tekrar dene.'),null,true);
    }
  }
  function publicRecord(row) {
    return {
      anime_id:row.id, anime_title:row.original, anime_title_eng:row.eng,
      anime_score_val:row.mal, anime_media_type_string:row.format, anime_num_episodes:row.episodes,
      anime_season:{year:row.year}, genres:row.rawGenres.map(name=>({name})),
      anime_image_path:row.images[0] || '', anime_total_members:row.members, savedAt:row.savedAt || Date.now()
    };
  }
  function acceptRecord(key,value) {
    if (!key.startsWith(prefix)) return false;
    const id=Number(key.slice(prefix.length));
    if (value==null) return favorites.delete(id);
    const row=normalize(value);
    if (!row || row.id!==id || !num(value.savedAt) || favorites.get(id)?.savedAt===value.savedAt) return false;
    // Never import another list owner's progress or score.
    row.score=row.watched=row.status=0; row.again=false;
    row.savedAt=num(value.savedAt); row.updated=row.savedAt;
    favorites.set(id,row);
    return true;
  }
  function decode(value) {
    try { return JSON.parse(value); } catch { return null; }
  }
  function favoriteChanged() {
    previews.shelf();
    if (!match) {portal?.shelf?.();return;}
    paintFavorites();
    if (state.saved && !release) refresh();
  }
  let favoriteLoad;
  function loadFavorites() {return favoriteLoad ||= readFavorites();}
  async function readFavorites() {
    try {
      if (storeAPI) {
        const records=await storeAPI.get(null);
        for (const [key,value] of Object.entries(records)) acceptRecord(key,value);
        extension.storage.onChanged.addListener((changes,area)=>{
          if (area!=='local') return;
          let changed=false;
          for (const [key,change] of Object.entries(changes)) {
            if (key.startsWith('mpg.order.')) receivedOrder(key,change.newValue);
            else if (acceptRecord(key,change.newValue)) changed=true;
          }
          if (changed) favoriteChanged();
        });
      } else {
        for (const key of Object.keys(localStorage)) {
          if (key.startsWith(prefix)) acceptRecord(key,decode(localStorage.getItem(key)));
        }
        window.addEventListener('storage',e=>{
          if (e.storageArea!==localStorage) return;
          if (e.key===null) {
            favorites.clear();favoriteChanged();
            receivedOrder(listLayout.key,null);receivedOrder(shelfLayout.key,null);
          } else if (e.key.startsWith('mpg.order.')) receivedOrder(e.key,decode(e.newValue));
          else if (acceptRecord(e.key,decode(e.newValue))) favoriteChanged();
        });
      }
      favoriteChanged();
    } catch (error) { storageFailure(error); }
  }
  // Portable, versioned metadata only. Never serialize storage wholesale.
  const archiveType='MAL Poster Gallery favorites';
  const maxBackup=8*1024*1024;
  function transferStatus(text) { $('#transfer small').textContent=text; }
  function exportFavorites(e) {
    if (!e.isTrusted || !favorites.size) return;
    const records=Array.from(favorites.values(),publicRecord);
    const blob=new Blob([JSON.stringify({type:archiveType,version:1,records})],{type:'application/json'});
    if (blob.size>maxBackup) {
      transferStatus(t('This backup exceeds 8 MB.','Bu yedek 8 MB sınırını aşıyor.'));
      return;
    }
    const a=make('a','');
    a.href=URL.createObjectURL(blob);
    a.download='MAL-Poster-Gallery-'+new Date().toISOString().slice(0,10)+'.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    transferStatus(t('Favorites in file','Dosyadaki favori sayısı')+' · '+fmt.format(records.length));
  }
  function readArchive(text) {
    const data=JSON.parse(text);
    const exact=(obj,keys)=>obj && Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k));
    if (!exact(data,['type','version','records']) || data.type!==archiveType || data.version!==1 ||
        !Array.isArray(data.records) || !data.records.length) throw Error();
    const records=new Map();
    const validInt=x=>Number.isSafeInteger(x) && x>=0;
    const clean=x=>typeof x==='string' && x===x.trim() && x.length<2048;
    for (const item of data.records) {
      const row=normalize(item);
      if (!row || item.anime_id!==row.id || records.has(row.id) ||
          !clean(item.anime_title) || !clean(item.anime_title_eng) || !clean(item.anime_media_type_string) ||
          !exact(item.anime_season,['year']) || !validInt(item.anime_season.year) ||
          !validInt(item.anime_total_members) || !validInt(item.anime_num_episodes) ||
          !Number.isFinite(item.anime_score_val) || item.anime_score_val<0 || item.anime_score_val>10 ||
          !validInt(item.savedAt) || !item.savedAt || !Array.isArray(item.genres) ||
          !item.genres.every(g=>exact(g,['name']) && clean(g.name) && g.name) ||
          item.anime_image_path!==(row.images[0] || '')) throw Error();
      row.savedAt=item.savedAt;
      const record=publicRecord(row);
      if (!exact(item,Object.keys(record))) throw Error();
      records.set(row.id,record);
    }
    return records;
  }
  async function importFavorites(e) {
    const file=e.target.files?.[0];
    if (!e.isTrusted || !file) return;
    e.target.value='';
    $('#import').disabled=true;
    let records;
    try {
      if (file.size>maxBackup) throw Error();
      records=readArchive(await file.text());
    } catch {
      transferStatus(t('Choose a valid favorites backup up to 8 MB. Nothing changed.','En fazla 8 MB geçerli bir favori yedeği seç. Kayıtlar değişmedi.'));
      $('#import').disabled=false;
      return;
    }
    let added=0;
    try {
      const existing=storeAPI?await storeAPI.get(null):null;
      const batch={};
      for (const [id,record] of records) {
        const key=prefix+id;
        if (favorites.has(id) || pendingWrites.has(id) || (existing?Object.hasOwn(existing,key):localStorage.getItem(key)!==null)) continue;
        if (storeAPI) batch[key]=record;
        else {
          localStorage.setItem(key,JSON.stringify(record));
          acceptRecord(key,record);added++;
        }
      }
      if (Object.keys(batch).length) {
        await storeAPI.set(batch);
        for (const [key,value] of Object.entries(batch)) {acceptRecord(key,value);added++;}
      }
      transferStatus(t('New favorites added','Eklenen yeni favori')+' · '+fmt.format(added));
    } catch {
      transferStatus(t('Storage error. Favorites added so far','Depolama hatası. Şu ana kadar eklenen')+' · '+fmt.format(added));
    } finally {
      $('#import').disabled=false;
      if (added) favoriteChanged();
    }
  }

  function markHeart(btn,row) {
    const on=favorites.has(row.id);
    btn.dataset.favorite=row.id;
    btn.setAttribute('aria-pressed',String(on));
    btn.title=on?t('Remove from favorites','Favorilerden çıkar'):t('Add to favorites','Favorilere ekle');
    btn.setAttribute('aria-label',btn.title+' · '+row.title);
  }
  function paintFavorites() {
    $('#export').disabled=!favorites.size;
    const btn=$('#saved');
    btn.title=state.saved?t('Back to list','Listeye dön'):t('My favorites','Favorilerim');
    btn.setAttribute('aria-label',btn.title+' ('+favorites.size+')');
    btn.setAttribute('aria-pressed',String(state.saved));
    for (const slide of root.querySelectorAll('.slide')) updateRim(slide,Number(slide.dataset.id));
    $('#saved span').textContent=favorites.size?fmt.format(favorites.size):'';
    for (const heart of root.querySelectorAll('[data-favorite]')) {
      const id=Number(heart.dataset.favorite);
      const row=items.get(id) || favorites.get(id) || (state.saved && shown.find(r=>r.id===id));
      if (row) markHeart(heart,row);
      const face=heart.closest('.tile')?.querySelector('.frame');
      if (face) updateRim(face,id);
    }
  }
  async function writeFavorite(row,record,restoring=false) {
    if (!row || pendingWrites.has(row.id)) return;
    const key=prefix+row.id;
    const departing=record?null:favoriteFace(row.id);
    if (departing) removing.add(departing);
    pendingWrites.add(row.id);
    try {
      if (restoring) {
        // An undo must not toggle off a favorite added in another tab.
        const existing=storeAPI?(await storeAPI.get(key))[key]:decode(localStorage.getItem(key));
        if (existing) {
          if (acceptRecord(key,existing)) favoriteChanged();
          message(t('Already in favorites','Zaten favorilerinde'));
          return;
        }
      }
      if (storeAPI) {
        if (record) await storeAPI.set({[key]:record});
        else await storeAPI.remove(key);
      } else if (record) localStorage.setItem(key,JSON.stringify(record));
      else localStorage.removeItem(key);
    } catch (error) {
      if (departing) removing.delete(departing);
      storageFailure(error);return;
    } finally { pendingWrites.delete(row.id); }
    if (acceptRecord(key,record)) favoriteChanged();
    if (departing) removing.delete(departing);
    if (!record) {
      const original=publicRecord(row);
      message(t('Removed from favorites','Favorilerden çıkarıldı'),()=>writeFavorite(row,original,true));
    } else message(restoring?t('Favorite restored','Favori geri alındı'):t('Added to favorites','Favorilere eklendi'));
    if (record && !restoring) summonFavorite(row.id);
  }
  function toggleFavorite(row) {
    const saved=favorites.get(row.id);
    return writeFavorite(saved || row,saved?null:publicRecord(row));
  }

  // Keep the same poster under the reader's eyes even if a late page changes its rank.
  function viewport() {
    if (state.focus || !limit || app.hidden) return null;
    const y=scroller.scrollTop;
    const top=scroller.getBoundingClientRect().top;
    const anchor=y>0 && Array.from(grid.children).find(el=>el.getBoundingClientRect().bottom>top+40);
    const button=root.activeElement;
    return {y,depth:limit,id:anchor?Number(anchor.dataset.id):0,dy:anchor?anchor.getBoundingClientRect().top-top:0,
      selected:button?.closest('.tile')?.dataset.id,control:button?.classList[0]};
  }
  function restoreViewport(view) {
    if (!view || state.focus) return;
    const index=view.id?shown.findIndex(r=>r.id===view.id):-1;
    const depth=Math.min(shown.length,Math.max(view.depth,index+10));
    while (limit<depth) more();
    const anchor=grid.children[index];
    scroller.scrollTop=anchor?scroller.scrollTop+anchor.getBoundingClientRect().top-scroller.getBoundingClientRect().top-view.dy:view.y;
    if (view.selected && ['like','similar','poster'].includes(view.control)) {
      grid.querySelector('[data-id="'+view.selected+'"] .'+view.control)?.focus({preventScroll:true});
    }
  }
  function syncView() {
    options(false); showStats(false);
    closeLookup();
    compareButton.hidden=!!state.saved || !!state.seed;
    for (const opt of $('#sort').options) {
      opt.hidden=opt.value==='duet'?!state.duet:opt.value==='match'?!state.seed:opt.value==='saved'?!state.saved:state.saved && ['native','personal','recent'].includes(opt.value);
      opt.disabled=opt.hidden;
    }
    for (const opt of root.querySelectorAll('#length option[value="left"],#length option[value="final"]')) {
      opt.disabled=opt.hidden=state.saved;
    }
    const hideStatus=state.saved || !!state.duet;
    $('#status-select').hidden=hideStatus; $('nav').hidden=hideStatus; $('#return').hidden=!hideStatus;
    $('#return').lastChild.textContent=trail.at(-1)?.state.duet?t('Back to comparison','Karşılaştırmaya dön'):trail.at(-1)?.state.seed?t('Back to matches','Eşleşmelere dön'):t('Back to list','Listeye dön');
    $('#find').setAttribute('aria-expanded',String(!search.hidden));
    input.value=state.query; $('#large').checked=state.large;
    paintFavorites(); refresh(true);
  }
  function openView(seed=null,duet=null) {
    if (seed && (!seed.rawGenres.length || state.seed)) return;
    const current=shown[state.index]?.id;
    trail.push({state:{...state},view:viewport(),current,feature:shown[featureIndex]?.id,
      searching:!search.hidden,control:root.activeElement?.id});
    Object.assign(state,defaults,{duet,saved:!seed && !duet,seed,
      group:duet && !duet.groups.both.length && duet.groups.picks.length?'picks':'both',
      sort:duet?'duet':seed?'match':orderMode(shelfLayout,'saved')});
    search.hidden=true;
    syncView();
    (seed?$('#related-back'):$('#return')).focus({preventScroll:true});
  }
  function goBack() {
    const previous=trail.pop();
    if (!previous) return;
    Object.assign(state,previous.state);
    search.hidden=!previous.searching;
    syncView();
    if (state.focus) {
      const i=shown.findIndex(r=>r.id===previous.current);
      if (i>=0) { state.index=i; showStage(); }
    } else if (state.saved) {
      const i=shown.findIndex(r=>r.id===previous.feature);
      if (i>=0) {featureIndex=i;drawShowcase();}
    }
    const control=(previous.control && root.getElementById(previous.control)) || (state.focus && $('.slide[data-distance="0"]'));
    (control && control.getClientRects().length?control:scroller).focus({preventScroll:true});
    restoreViewport(previous.view);
  }
  function switchSaved() {
    if (state.saved || (state.seed && trail.at(-1)?.state.saved)) goBack();
    else openView();
  }
  function similarButton(btn,row) {
    btn.disabled=!row.rawGenres.length;
    btn.title=btn.disabled?t('MAL lists no genres for this title','MAL bu yapım için tür belirtmemiş'):
      t('Find similar on this list (S)','Bu listede benzerlerini bul (S)');
    btn.setAttribute('aria-label',btn.title+' · '+row.title);
    btn.onclick=()=>openView(row);
    btn.hidden=!!state.seed;
  }
  function focusAt(i) {
    if (!shown.length) return;
    state.index=i; state.focus=true;
    options(false); showStats(false);
    render(true);
  }
  let picks=[];
  function surprise() {
    if (!shown.length) return;
    const current=state.focus?state.index:state.saved?featureIndex:-1;
    if (!picks.length || (picks.length===1 && picks[0]===current)) {
      picks=shown.map((_,i)=>i);
      for (let i=picks.length-1;i>0;i--) {
        const j=Math.floor(Math.random()*(i+1));
        [picks[i],picks[j]]=[picks[j],picks[i]];
      }
    }
    if (picks.at(-1)===current && picks.length>1) picks.unshift(picks.pop());
    focusAt(picks.pop());
  }
  function drawShowcase() {
    if (state.saved) previews.close();
    const shelf=$('#showcase');
    shelf.hidden=!state.saved || state.focus || !shown.length;
    $('#shelf-bar').hidden=shelf.hidden;
    if (shelf.hidden) { $('#stack').replaceChildren(); $('.backdrop').replaceChildren(); return; }
    const row=shown[featureIndex],count=shown.length;
    $('.collection span').textContent=t('My favorites','Favorilerim');
    similarButton($('#feature-similar'),row);
    const title=$('#feature-title');
    title.href=location.origin+row.url;
    title.textContent=row.title;
    $('#feature-meta').textContent=[row.mal?'★ '+row.mal.toFixed(2)+' MAL':'',row.year||'',row.type,...row.genres.slice(0,3)].filter(Boolean).join('   ·   ');
    $('.backdrop').replaceChildren(poster(row,true));
    $('#feature-prev').disabled=$('#feature-next').disabled=count<2;
    const stack=$('#stack');stack.replaceChildren();
    stack.hidden=!row.images.length;
    stack.setAttribute('aria-label',t('Focus on ','Odakta göster · ')+row.title);
    for (let k=Math.min(3,count)-1;k>=0;k--) {
      const art=poster(shown[(featureIndex+(k===2?-1:k)+count)%count],true);
      stack.append(art);
    }
  }
  function stepFeature(delta) {
    if (shown.length) {
      featureIndex=(featureIndex+shown.length+delta)%shown.length;
      drawShowcase();
      $('.sr').textContent=shown[featureIndex].title;
    }
  }
  function showStats(open) {
    if (open) options(false);
    $('#insights').setAttribute('aria-expanded',String(open));
    stats.hidden=!open;
    if (open) drawStats();
  }
  function drawStats() {
    const rated=shown.filter(r=>r.mal);
    const scored=shown.filter(r=>r.score);
    const average=(arr,k)=>arr.length?(arr.reduce((n,r)=>n+r[k],0)/arr.length).toFixed(2):'—';
    const episodes=shown.reduce((n,r)=>n+(state.saved?r.episodes:r.watched),0);
    const numbers=[
      [t('Titles','Yapım'),fmt.format(shown.length)],
      [state.saved?t('Episodes','Bölüm'):t('Episodes watched','İzlenen bölüm'),fmt.format(episodes)],
      [t('Mean MAL score','MAL ortalaması'),average(rated,'mal')],
      state.saved?[t('Movies','Film'),fmt.format(shown.filter(r=>r.format==='Movie').length)]:
        [t('Owner’s mean score','Kişisel ortalama'),average(scored,'score')]
    ];
    const metrics=make('div','metrics');
    for (const [label,val] of numbers) {
      const line=make('div','metric');
      line.append(make('strong','',val),make('small','',label));metrics.append(line);
    }
    stats.replaceChildren(make('h2','',state.saved?t('Favorite stats','Favori istatistikleri'):t('List stats','Liste istatistikleri')),metrics);
    const genres=new Map();
    for (const row of shown) for (const genre of row.genres) genres.set(genre,(genres.get(genre)||0)+1);
    if (genres.size) stats.append(make('b','',t('Top genres','Öne çıkan türler')));
    for (const [genre,n] of [...genres].sort((a,b)=>b[1]-a[1]).slice(0,5)) {
      const btn=make('button','genre-row');
      btn.append(make('span','',genre),make('b','',fmt.format(n)));
      btn.style.setProperty('--share',(100*n/shown.length)+'%');
      btn.onclick=()=>{state.genre=genre;showStats(false);refresh(true);$('#insights').focus();};
      stats.append(btn);
    }
    const incomplete=!state.saved && (loading || partial || skipped);
    stats.append(make('small','',incomplete?t('Based on entries loaded so far.','Şu ana kadar yüklenenlere göre.'):
      t('Current results only. Unrated titles are excluded from averages.','Yalnızca mevcut sonuçlar. Puansız yapımlar ortalamaya katılmaz.')));
  }


  const artData=new WeakMap();
  function poster(row,priority=false) {
    const img=make('img','art');
    artData.set(img,row);
    img.alt=''; img.decoding='async'; img.loading=priority?'eager':'lazy';
    if (priority) img.fetchPriority='high';
    let n=0;
    img.onerror=()=>{
      if (++n < row.images.length) img.src=row.images[n];
      else { img.hidden=true; img.parentElement?.classList.add('missing'); }
    };
    img.onload=()=>{ img.classList.add('ready'); };
    if (row.images.length) img.src=row.images[0];
    else img.hidden=true;
    return img;
  }
  function link(row,cls) {
    const a=make('a',cls);
    a.href=location.origin+row.url; a.target='_blank'; a.rel='noopener noreferrer';
    a.setAttribute('aria-label',row.title+t(' · Open on MAL',' · MAL sayfasını aç'));
    return a;
  }
  // The ring shows the community score, never the list owner's rating.
  function scoreStar(row) {
    if (!row.mal) return icon('star');
    return '<svg class="orbit" aria-hidden="true" viewBox="0 0 36 36" fill="none">'+
      '<circle cx="18" cy="18" r="16" stroke="#fff3" stroke-width="2"/>'+
      '<circle class="arc" cx="18" cy="18" r="16" stroke="currentColor" stroke-width="2" stroke-linecap="round" pathLength="100" stroke-dasharray="'+
      Math.min(100,row.mal*10)+' 100" transform="rotate(-90 18 18)"/><g transform="translate(6 6)">'+drawings.star+'</g></svg>';
  }
  const rimObserver=new IntersectionObserver(entries=>{
    for (const entry of entries) entry.target.classList.toggle('lit',entry.isIntersecting);
  });
  function updateRim(face,id) {
    const on=favorites.has(id);
    if (release?.face===face) {
      if (!on) return;
      endRelease();
    }
    if (!on && removing.delete(face)) releaseGold(face,id);
    face.classList.toggle('gilded',on);
    if (on) {
      rimObserver.observe(face);
      if (!face.querySelector('.rune-field')) {
        const field=make('div','rune-field');
        field.setAttribute('aria-hidden','true');
        for (let i=0;i<7;i++) {
          const glyph=make('i','');
          glyph.innerHTML='<svg viewBox="0 0 24 32"><path d="'+sigils[Math.floor(Math.random()*sigils.length)]+'"/></svg>';
          glyph.style.cssText='left:'+(3+i*13+Math.random()*8)+'%;width:'+(4.5+Math.random()*4.5)+'%;animation-duration:'+(11+Math.random()*11)+'s;animation-delay:-'+(Math.random()*15)+'s';
          field.append(glyph);
        }
        const filigree=make('div','filigree');
        filigree.setAttribute('aria-hidden','true');
        const corner='<svg viewBox="0 0 56 56"><path pathLength="1" d="M3 53V25L7 21V11L11 7H21L25 3H53M7 35V28L14 21V14H21L28 7H35M4 19L19 4"/><path fill="currentColor" d="M11 11 14 6 17 11 14 16ZM6 14 11 11 16 14 11 17ZM3 33 6 40 3 49ZM33 3 40 6 49 3Z"/></svg>';
        filigree.innerHTML=corner.repeat(4);
        face.append(field,filigree);
      }
    } else {
      if (ritual?.face===face) endSummon();
      rimObserver.unobserve(face);
      if (release?.face===face) return;
      face.querySelector('.rune-field')?.remove();
      face.querySelector('.filigree')?.remove();
    }
  }
  function decorate(face,row) {
    updateRim(face,row.id);
    const rim=make('i','rim');
    rim.setAttribute('aria-hidden','true');
    rim.style.animationDelay='-'+(row.id%59/10)+'s';
    face.append(rim);
    if (row.mal) {
      const value=Math.max(0,Math.min(1,(row.mal-5)/4));
      face.style.setProperty('--gold','hsl('+(22+value*21)+' 100% '+(70+value*6)+'%)');
      face.style.setProperty('--warmth',(.55+value*.55).toFixed(2));
    }
  }
  const finished=row=>row.status===2 && !row.again && !row.savedAt && (!row.episodes || row.watched>=row.episodes);
  function laurel() {
    const badge=make('span','laurel');
    badge.setAttribute('aria-hidden','true');
    badge.innerHTML='<svg viewBox="0 0 32 32" fill="currentColor">'+
      '<path d="M15 28Q3 26 3 13M17 28Q29 26 29 13" stroke="currentColor" fill="none"/>'+
      [0,1].map(side=>'<g transform="'+(side?'translate(32 0) scale(-1 1)':'')+'">'+
        '<path d="M4 16Q0 11 6 6Q7 12 4 16M6 21Q0 20 0 14Q5 16 6 21M10 26Q3 27 2 21Q7 21 10 26M12 27Q10 21 6 20Q6 25 12 27M6 20Q4 15 9 12Q9 17 6 20"/></g>').join('')+
      '<path class="check" pathLength="1" d="M10 13.8 14.6 18 22 9.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';
    return badge;
  }
  function details(row) {
    const info=make('div','info');
    const rating=make('div','rating');
    rating.innerHTML=scoreStar(row);
    rating.append(make('strong','',row.mal?row.mal.toFixed(2):'—'),make('span','','MAL'));
    if (row.mal) ratingStyle(rating,row.mal);
    if (row.score) rating.append(make('span','personal',owner+'  '+row.score+'/10'));
    const data=[row.type,row.year||'',row.episodes?row.episodes+t(row.episodes===1?' episode':' episodes',' bölüm'):''].filter(Boolean).join('   ·   ');
    const line=make('div','episodes');
    const stat=make('span','status s'+row.status,row.again?t('Rewatching','Tekrar izleniyor'):labels[row.status] || t('On list','Listede'));
    line.append(stat,make('span','',row.watched+' / '+(row.episodes||'?')));
    const progress=make('div','track s'+row.status);
    const bar=make('div','fill');
    const amount=row.episodes ? Math.min(100,100*row.watched/row.episodes) : row.status===2 ? 100 : 0;
    bar.style.width=amount+'%';
    bar.hidden=!amount;
    progress.append(bar);
    if (finished(row)) {
      stat.prepend(laurel());
      progress.classList.add('complete');
    }
    info.append(rating,make('h2','',row.title));
    const alternate=row.title===row.original?row.eng:row.original;
    if (alternate && fold(row.title)!==fold(alternate)) info.append(make('div','eng',alternate));
    if (data) info.append(make('div','meta',data));
    if (row.genres.length) info.append(make('div','genres',row.genres.join(' · ')));
    if (state.discover) info.append(make('div','discovery-note',discoveryNote(row)));
    if (row.savedAt) {
      const local=make('div','local-note',t('Saved on this device','Bu cihazda kayıtlı'));
      info.append(local);
    } else info.append(line,progress);
    return info;
  }
  // The sky is independent of every poster. Only the narrow lanes between
  // covers and the two margins get glyphs. CSS handles their slow drift.
  const sky=$('#sky');
  const sigils=[
    'M12 2v28M4 7l8 8 8-8M7 23l5-5 5 5',
    'M5 26 18 6v19L5 8v18M12 2v5m0 18v5',
    'M12 2v28M4 12l8-7 8 7-8 7zM8 25h8',
    'M6 29V4l12 7-12 7 12 11M15 5l4 2',
    'M5 5l14 22M19 5 5 27M12 2v9m0 10v9',
    'M12 2 4 14l8 9 8-9zM5 30l7-7 7 7M12 9v7',
    'M5 12 12 3l7 9M12 3v26M5 18l7-6 7 6',
    'M16 3 6 12l12 7L7 29M12 2v28',
    'M4 26 12 4l8 22-8-6zM4 16h16',
    'M12 2v28M5 6v12l14-5v13M5 26l14-20'
  ];
  let skyFrame=0, skyKey='', motes=[], cursor=null, evadeTimer=0, evadeFrame=0;
  const motionEnabled=name=>preferences[name]!=='off' && (!reduceMotion.matches || preferences[name]==='allow');
  function scheduleSky() {
    app.toggleAttribute('data-sky-off',!motionEnabled('runes')||document.hidden);
    const visible=app.dataset.air==='runes' && motionEnabled('runes') && !app.hidden && !document.hidden;
    sky.hidden=!visible;
    if (!visible) {
      clearCursor();
      if (skyFrame) cancelAnimationFrame(skyFrame);
      skyFrame=0;
      if (!motionEnabled('runes')) {
        sky.replaceChildren();motes=[];skyKey='';
      }
    } else if (!skyFrame) skyFrame=requestAnimationFrame(layOutSky);
  }
  function layOutSky() {
    skyFrame=0;
    const width=sky.clientWidth, height=sky.clientHeight;
    if (!width || !height) return;
    const layout=grid.isConnected?getComputedStyle(grid):null;
    const gridMode=grid.isConnected && !grid.hidden && grid.children.length;
    const columns=gridMode?layout.gridTemplateColumns.split(' ').length:0;
    const first=gridMode?grid.firstElementChild.getBoundingClientRect():null;
    const gap=parseFloat(layout?.columnGap);
    const params=app.dataset.weather?.split(',').map(Number);
    const key=[width,height,columns,first?.left,first?.width,gap,app.dataset.weather].join('/');
    if (key===skyKey) return;
    clearCursor();
    skyKey=key;
    const lanes=[];
    const margin=first?first.left:width*.085;
    const edge=Math.max(8,Math.min(margin*.5,width*.04));
    lanes.push(edge,width-edge);
    if (first) {
      for (let c=1;c<columns;c++) lanes.push(first.left+(first.width+gap)*c-gap/2);
    } else {
      for (let c=1;c<(width<600?4:9);c++) lanes.push(width*c/(width<600?4:9));
    }
    const frag=document.createDocumentFragment();
    motes=[];
    for (const [lane,x] of lanes.entries()) {
      const outer=lane<2;
      const count=params?Math.floor(params[0]/lanes.length)+(lane<params[0]%lanes.length?1:0):Math.max(2,Math.min(8,Math.round(height/(outer?148:225))));
      for (let j=0;j<count;j++) {
        const id=lane*17+j*7;
        const size=Math.min(outer?margin*.49:columns?gap*.76:22,15+(id*11)%12);
        const drift=make('div','drift');
        const rune=make('div','rune');
        const tint=['#ffb454','#ffe3b5','#ff8034','#ffd480'][(lane+3*j)%4];
        const duration=(49+id*13%39)*(params?100/params[1]:1);
        const phase=(j+.26+(lane*.386+j*.071)%0.61)/count;
        drift.style.cssText='left:'+x+'px;width:'+size+'px;--wind:'+(params?params[2]*.15:outer?4:2)+'px;--ink:'+tint+
          ';--strength:'+((outer ? .62 : .42)*(params?params[3]/70:1))+';animation-duration:'+duration+'s;animation-delay:'+(-phase*duration)+'s';
        const seal=outer && j%2===0?'<path d="M0 13a13 13 0 0 1 19-8m5 14A13 13 0 0 1 5 27" opacity=".6" stroke-width=".9"/>':'';
        rune.innerHTML='<svg viewBox="-2 -3 28 38" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+
          seal+'<path d="'+sigils[id%sigils.length]+'"/></svg>';
        drift.append(rune);
        frag.append(drift);
        motes.push({drift,rune,x,turn:id%2?1:-1,dx:0,dy:0,angle:0,side:0,last:''});
      }
    }
    sky.replaceChildren(frag);
  }
  let lastFlow=0;
  function clearCursor() {
    cursor=null;lastFlow=0;
    if (evadeFrame) cancelAnimationFrame(evadeFrame);
    clearTimeout(evadeTimer);evadeFrame=evadeTimer=0;
    for (const mote of motes) {
      if(mote.dx || mote.dy || mote.angle)mote.rune.style.transform='';
      mote.dx=mote.dy=mote.angle=mote.side=0;mote.last='';
    }
  }
  function repel(now) {
    evadeFrame=0;
    if (!motes.length || sky.hidden || app.hidden || document.hidden) {clearCursor();return;}
    const dt=lastFlow?Math.min(.045,Math.max(.001,(now-lastFlow)/1000)):1/60;
    lastFlow=now;
    const radius=145,changes=[];
    let flowing=false;
    // Measure only adjacent lanes. Offsets never feed back into the rising carrier.
    for (const m of motes) {
      const active=m.dx || m.dy || m.angle;
      let x=0,y=0,angle=0,weight=0;
      if(cursor && Math.abs(m.x-cursor.x)<radius+18){
        const box=m.drift.getBoundingClientRect();
        const dx=box.left+box.width/2-cursor.x,dy=box.top+box.height/2-cursor.y;
        const d2=dx*dx+dy*dy;
        if(d2<radius*radius){
          const edge=1-d2/(radius*radius);
          weight=edge*edge;
          // Keep a streamline through the centre, then let it dissolve downstream.
          if(!m.side)m.side=Math.abs(dx)>3?Math.sign(dx):m.turn;
          const side=Math.tanh(dx/43)*.63+m.side*.37;
          const ahead=Math.exp(-dx*dx/2200);
          x=weight*(48*side+ahead*(m.side*22+dy*.13));
          y=weight*(Math.tanh(dy/48)*26-13-8*ahead);
          angle=weight*(side*9-dy*.062);
          flowing=true;
        }
      }
      if(!weight)m.side=0;
      if(!active && !weight)continue;
      // Viscous drag, with no spring or scaling. Identical decay at 60 and 144 Hz.
      const blend=1-Math.exp(-dt/(weight ? .083 : .185));
      m.dx+=(x-m.dx)*blend;
      m.dy+=(y-m.dy)*blend;
      m.angle+=(angle-m.angle)*(1-Math.exp(-dt/.15));
      if(!weight && Math.abs(m.dx)+Math.abs(m.dy)+Math.abs(m.angle)<.045){
        m.dx=m.dy=m.angle=0;changes.push([m,'']);continue;
      }
      flowing=true;
      changes.push([m,'translate3d('+m.dx.toFixed(2)+'px,'+m.dy.toFixed(2)+'px,0) rotate('+m.angle.toFixed(2)+'deg)']);
    }
    for(const [m,transform] of changes)if(transform!==m.last){m.rune.style.transform=transform;m.last=transform;}
    if(flowing)evadeFrame=requestAnimationFrame(repel);
    else {
      lastFlow=0;
      if(cursor)evadeTimer=setTimeout(queueRepel,165);
    }
  }
  function queueRepel() {
    clearTimeout(evadeTimer);
    if (!evadeFrame) evadeFrame=requestAnimationFrame(repel);
  }
  app.addEventListener('pointermove',e=>{
    if (!motes.length || sky.hidden || e.pointerType!=='mouse') return;
    cursor={x:e.clientX,y:e.clientY};queueRepel();
  },{passive:true});
  app.addEventListener('pointerleave',()=>{cursor=null;if(!sky.hidden)queueRepel();});
  window.addEventListener('blur',clearCursor);

  // A still pointer puts the glass under tension. Build only one fracture,
  // after the pause. Re-arm on exit, never on a second pause on that cover.
  let dwell=null, playedOn=null;
  function clearGlass() {
    if (!dwell) return;
    clearTimeout(dwell.timer);
    dwell.layer?.remove();
    dwell.pieces?.remove();
    dwell.card.classList.remove('tremor');
    dwell=null;
  }
  function watchGlass(e) {
    if (playedOn===frame) return;
    if (e.buttons || e.target.closest('button')) { clearGlass(); return; }
    if (dwell && Math.hypot(mouseX-dwell.x,mouseY-dwell.y)<8) return;
    clearGlass();
    const spot={x:mouseX,y:mouseY,card:frame};
    dwell=spot;
    // Some engines skip :hover matching inside shadow trees. Test the
    // hit target too, so a menu or a scrolled poster cancels the impact.
    const aligned=()=>dwell===spot && frame===spot.card && frame.isConnected &&
      !document.hidden && (!root.elementFromPoint || frame.contains(root.elementFromPoint(mouseX,mouseY)));
    spot.timer=setTimeout(()=>{
      if (!aligned()) {
        clearGlass(); return;
      }
      const bounds=frame.getBoundingClientRect();
      const x=(spot.x-bounds.left)/bounds.width, y=(spot.y-bounds.top)/bounds.height;
      if (!(x>=0 && x<=1 && y>=0 && y<=1)) {clearGlass();return;}
      const layer=spot.layer=make('div','glass');
      layer.setAttribute('aria-hidden','true');
      layer.style.setProperty('--impact-x',(100*x)+'%');
      layer.style.setProperty('--impact-y',(100*y)+'%');
      const point=make('div','impact');
      point.append(make('i','strain'),make('i','spark'));
      layer.append(point);
      frame.append(layer);
      spot.timer=setTimeout(()=>{
        if (!aligned()) {clearGlass();return;}
        playedOn=frame;
        const {svg,rays}=fracture();
        point.append(svg);
        layer.classList.add('broken');
        spot.timer=setTimeout(()=>{
          if (dwell!==spot) return;
          frame.classList.add('tremor');
          spot.timer=setTimeout(()=>separateGlass(spot,rays,x,y),190);
        },365);
      },840);
    },510);
  }

  function fracture() {
    const svgNS='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(svgNS,'svg');
    svg.setAttribute('viewBox','-120 -120 240 240');
    svg.setAttribute('class','fracture');
    const draw=(cls,d)=>{
      const path=document.createElementNS(svgNS,'path');
      path.setAttribute('class',cls);
      path.setAttribute('d',d);
      svg.append(path);
    };
    const point=(angle,r)=>[Math.cos(angle)*r,Math.sin(angle)*r];
    const xy=p=>p.map(n=>n.toFixed(1)).join(' ');
    const line=pts=>'M'+pts.map(xy).join('L');
    // Irregular radial fissures, short side branches and a few translucent
    // slivers. All geometry is local, with no image processing or canvas.
    const phase=Math.random()*.65;
    const rays=[];
    let major='',minor='',facets='',chips='';
    for (let i=0;i<10;i++) {
      const a=phase+(i+Math.random()*.55)*Math.PI/5;
      const reach=(i%3===0?89:i%3===1?37:60)+Math.random()*22;
      const points=[point(a,2)];
      for (const f of [.07,.14,.24,.32,.46,.55,.73,.79,1]) {
        points.push(point(a+(Math.random()-.5)*.21,f*reach));
      }
      rays.push(points);
      major+=line(points);
      for (const at of [3,5,7]) {
        if (at===7 && i%2) continue;
        const fork=points[at],direction=a+(Math.random()<.5?-1:1)*(.38+Math.random()*.67);
        const size=reach*(.1+Math.random()*.26);
        const branch=[fork];
        for (const f of [.28,.42,.75,1]) {
          const offset=point(direction+(Math.random()-.5)*.26,f*size);
          branch.push([fork[0]+offset[0],fork[1]+offset[1]]);
        }
        minor+=line(branch);
      }
      const sliver=point(a+.13,reach*.24);
      facets+=line([points[1],points[2],points[3],points[4],sliver])+'Z';
      chips+=line([point(a,1),point(a+.3,3+Math.random()*6),point(a+.55,4)])+'Z';
    }
    for (let i=0;i<rays.length;i++) {
      const left=rays[i],right=rays[(i+1)%rays.length];
      const p=left[2],q=right[2];
      minor+=line([p,[(p[0]+q[0])*.63,(p[1]+q[1])*.55],q]);
      if (i%3!==0) minor+=line([left[4],right[3]]);
    }
    draw('facet',facets);
    draw('seam',major);
    draw('fissure',major);
    draw('vein',minor);
    draw('chip',chips);
    for (let i=0;i<7;i++) {
      const dust=document.createElementNS(svgNS,'path');
      const [x,y]=point(phase+i*.9,18+Math.random()*32);
      dust.setAttribute('d','M-1 0 1 -4 1 1Z');
      dust.setAttribute('class','shard');
      dust.style.cssText='--dx:'+x+'px;--dy:'+y+'px;--turn:'+(i*57)+'deg;animation-delay:'+(i*9)+'ms';
      svg.append(dust);
    }
    return {svg,rays};
  }

  function separateGlass(spot,rays,x,y) {
    if (dwell!==spot) return;
    const card=spot.card;
    card.classList.remove('tremor');
    const art=card.querySelector('.art.ready');
    if (!art || art.hidden || !art.naturalWidth || !card.clientWidth || !card.clientHeight) {clearGlass();return;}
    const pieces=spot.pieces=make('div','pieces');
    pieces.setAttribute('aria-hidden','true');
    pieces.style.setProperty('--x',x*100+'%');
    pieces.style.setProperty('--y',y*100+'%');
    // Project the same ten crack boundaries onto the decoded cover. Extend
    // each to the edge, then join adjacent pairs into a fitted glass pane.
    const ratio=card.clientWidth/card.clientHeight;
    // Paint from the loaded image, even with an empty HTTP cache. Bound
    // the temporary surfaces on large screens and match object-fit:cover.
    const width=Math.min(420,art.naturalWidth,Math.ceil(card.clientWidth*devicePixelRatio));
    const height=Math.round(width/ratio);
    const zoom=Math.max(width/art.naturalWidth,height/art.naturalHeight);
    const w=art.naturalWidth*zoom,h=art.naturalHeight*zoom;
    const project=([u,v])=>[x*100+u*.425,y*100+v*.425*ratio];
    const edges=rays.map(ray=>{
      const [u,v]=ray.at(-1),scale=700/Math.hypot(u,v);
      return [[0,0],...ray,[u*scale,v*scale]].map(project);
    });
    // A short, shuffled cascade. Every shard has its own return time.
    const turns=edges.map((_,i)=>i);
    for (let i=turns.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [turns[i],turns[j]]=[turns[j],turns[i]];
    }
    const firstHome=955, step=42, lastHome=firstHome+step*(turns.length-1);
    for (const [i,edge] of edges.entries()) {
      const next=edges[(i+1)%edges.length];
      const coords=edge.concat(next.slice().reverse());
      const pane=make('div','pane');
      pane.style.clipPath='polygon('+coords.map(([u,v])=>u.toFixed(2)+'% '+v.toFixed(2)+'%').join(',')+')';
      const face=document.createElement('canvas');
      face.width=width;
      face.height=height;
      const ctx=face.getContext('2d');
      if (!ctx) {clearGlass();return;}
      ctx.drawImage(art,(width-w)/2,(height-h)/2,w,h);
      pane.append(face);
      const from=edge.at(-1),to=next.at(-1);
      const direction=Math.atan2((from[1]+to[1]-y*200)/ratio,from[0]+to[0]-x*200);
      const impulse=5+(i*7)%6;
      pane.style.transformOrigin=(x*100)+'% '+(y*100)+'%';
      pane.style.setProperty('--tx',Math.cos(direction)*impulse+'%');
      pane.style.setProperty('--ty',Math.sin(direction)*impulse*ratio+'%');
      pane.style.setProperty('--spin',((i%2?1:-1)*(2.2+i%5))+'deg');
      pane.style.setProperty('--fold',(i%2?1:-1)*(11+i*7%16)+'deg');
      pane.style.setProperty('--return',(firstHome+turns[i]*step)+'ms');
      const rim=document.createElementNS('http://www.w3.org/2000/svg','svg');
      rim.setAttribute('viewBox','0 0 100 100');
      rim.setAttribute('preserveAspectRatio','none');
      const border=document.createElementNS(rim.namespaceURI,'polyline');
      border.setAttribute('points',coords.map(p=>p.join(',')).join(' '));
      rim.append(border); pane.append(rim);
      pieces.append(pane);
      const flake=make('i','flake');
      flake.style.setProperty('--fx',(Math.cos(direction+.32)*(60+i*7%45))+'px');
      flake.style.setProperty('--fy',(Math.sin(direction+.32)*(50+i*5))+'px');
      flake.style.setProperty('--spin',(i*67+54)+'deg');
      flake.style.setProperty('--delay',(i*31%87)+'ms');
      pieces.append(flake);
    }
    art.after(pieces);
    spot.layer.classList.add('scattered');
    spot.timer=setTimeout(()=>{
      if (dwell!==spot) return;
      pieces.remove();
      spot.layer.classList.add('restored');
      spot.timer=setTimeout(clearGlass,430);
    },lastHome+25);
  }

  // A single set of reflection layers follows the active cover.
  const sheen=make('div','sheen'), halo=make('div','halo'), glints=make('div','glints');
  for (const layer of [sheen,halo,glints]) layer.setAttribute('aria-hidden','true');
  glints.append(make('i',''),make('i',''),make('i',''));
  let frame=null, pointerFrame=0, mouseX=0, mouseY=0;
  function stopShine() {
    playedOn=null;
    clearGlass();
    if (pointerFrame) cancelAnimationFrame(pointerFrame);
    pointerFrame=0;
    if (frame) frame.style.removeProperty('transform');
    frame=null;
    sheen.remove();halo.remove();glints.remove();
  }
  function syncEffects() {
    const enabled=motionEnabled('effects');
    app.classList.toggle('still',!enabled);
    $('#effects').checked=enabled;
    $('#glass').checked=enabled && preferences.glass!=='off';
    $('#glass-setting').hidden=!enabled;
    $('#summon-setting').hidden=!enabled;
    $('#summon').checked=enabled && preferences.summon!=='off';
    if (!$('#summon').checked) {endSummon();endRelease();}
    app.classList.toggle('rune-light',enabled && motionEnabled('runes'));
    look.syncMotion();
    $('#clicks').checked=['on','allow'].includes(preferences.clicks);
    if (!enabled) {stopDial();endSummon();}
    $('#motion-info').hidden=!reduceMotion.matches;
    $('#motion-tip').hidden=!reduceMotion.matches || !!preferences.notice ||
      preferences.effects==='off' || enabled || motionEnabled('runes');
    if (!enabled) stopShine();
    else if (!$('#glass').checked) clearGlass();
    scheduleSky();
  }
  function setMotion(names,on) {
    const value=on?(reduceMotion.matches?'allow':'on'):'off';
    for (const name of names) preferences[name]=value;
    if (reduceMotion.matches) preferences.notice='seen';
    syncEffects();
    try {
      for (const name of names) localStorage.setItem(motionKeys[name],value);
      if (preferences.notice) localStorage.setItem(motionKeys.notice,preferences.notice);
    } catch { message(t('Saved for this page only','Yalnızca bu sayfa için geçerli')); }
  }
  function pointerLight(e,enter=false) {
    if (release && (state.focus || active?.contains(release.face))) return;
    if (drag?.preview || dial?.moving || (ritual && (state.focus || active?.contains(ritual.face)))) return;
    if (e.pointerType!=='mouse' || app.classList.contains('still') || grid.classList.contains('classic-list')) return;
    if (state.focus ? !e.target.closest('.slide[data-distance="0"]') : !active) return;
    mouseX=e.clientX; mouseY=e.clientY;
    if (enter && !frame) tilt();
    else if (!pointerFrame) pointerFrame=requestAnimationFrame(tilt);
    if (frame && $('#glass').checked && app.dataset.hover==='glass') watchGlass(e);
  }
  function tilt() {
    pointerFrame=0;
    const target=state.focus?$('.slide[data-distance="0"]'):active;
    if (!target) return;
    const rect=(state.focus?$('#reel'):target).getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (!frame) {
      frame=state.focus?target:target.querySelector('.frame');
      const image=frame.querySelector('.art');
      if (!state.focus && !image.hidden && image.src) {
        target.prepend(halo);
        target.append(glints);
      }
      frame.append(sheen);
    }
    const axis=n=>Math.min(1,Math.max(-1,2*n-1));
    const x=axis((mouseX-rect.left)/rect.width), y=axis((mouseY-rect.top)/rect.height);
    // Keep the tilted face in front of the carousel's hit plane, including
    // the far corner. Otherwise a resting pointer can generate a false exit.
    const lift=state.focus?'translateZ('+(rect.width*.14).toFixed(1)+'px) ':'';
    frame.style.transform=lift+'perspective(1050px) rotateX('+(-4.5*y).toFixed(2)+'deg) rotateY('+(6.8*x).toFixed(2)+'deg) scale(1.05)';
    sheen.style.transform='translate3d('+(x*19).toFixed(1)+'%,'+(y*18).toFixed(1)+'%,0)';
  }
  grid.addEventListener('pointermove',pointerLight,{passive:true});
  $('#reel').addEventListener('pointermove',pointerLight,{passive:true});
  function reveal(el,index) {
    if (active!==el) {
      hideActive();
      active=el;
      state.index=index;
      el.classList.add('active');
      el.querySelector('.info').scrollTop=0;
    }
  }
  function hideActive() {
    stopShine();
    active?.classList.remove('active');
    active=null;
    tap=null;
  }
  function ratingStyle(el,value) {
    el.dataset.rating=String(value);
    el.classList.toggle('top-rated',value>=Number(app.dataset.threshold));
    return el;
  }
  // Reuse the loaded rows and MAL links. No extra list fetch or separate sort state.
  function classicSummary(row) {
    const body=make('div','classic-data'),name=link(row,'classic-name');
    const sub=[row.type,row.year,...row.genres].filter(Boolean).join(' · ');
    name.title=row.title;name.append(make('b','',row.title),make('small','',sub));
    const status=row.again?t('Rewatching','Tekrar izleniyor'):labels[row.status]||'';
    const progress=make('span','classic-progress',row.watched+' / '+(row.episodes||'?'));
    const meter=make('span','classic-meter'),fill=make('i','');
    fill.style.width=(row.episodes?Math.min(100,100*row.watched/row.episodes):finished(row)?100:0)+'%';
    meter.append(fill);progress.append(meter);
    const score=make('strong','classic-score',row.score||'—'),mal=make('span','classic-mal',row.mal?row.mal.toFixed(2):'—');
    score.title=t('List owner’s score','Liste sahibinin puanı');mal.title=t('MAL score','MAL puanı');
    body.append(name,make('span','classic-state s'+row.status,status),progress,score,mal);
    return body;
  }
  let posterMode=setting('classicView')!=='rows';
  const classicHead=make('div','classic-head');
  if (match) {
    const toggle=action('',()=>{
      const edge=classicHead.getBoundingClientRect().bottom;
      const first=[...grid.children].find(card=>card.getBoundingClientRect().bottom>edge);
      const atTop=scroller.scrollTop===0;
      hideActive();endSummon();endRelease();
      posterMode=!posterMode;
      saveSetting('classicView',posterMode?'posters':'rows');
      syncClassic();
      if (!atTop && first) scroller.scrollTop+=first.getBoundingClientRect().top-classicHead.getBoundingClientRect().bottom-6;
      fillViewport();
    },'classic-toggle');
    const columns=make('div','classic-columns');
    const sortBy=(key,title)=>{
      const button=action(title,()=>setSort(key));
      button.dataset.order=key;
      return button;
    };
    columns.append(sortBy('name',t('Anime title','Anime adı')),make('span','',t('Status','Durum')),
      make('span','',t('Progress','İlerleme')),sortBy('personal',t('Score','Puan')),sortBy('score','MAL'));
    classicHead.append(columns,toggle);
    grid.before(classicHead);
  }
  function syncClassic() {
    if (!match) return;
    const visible=app.dataset.scene==='nostalgia'&&!state.focus&&!state.saved&&!state.duet&&!state.seed;
    const rows=visible&&!posterMode;
    classicHead.hidden=!visible||grid.hidden;
    grid.classList.toggle('classic-list',rows);
    grid.classList.toggle('classic-posters',visible&&posterMode);
    classicHead.classList.toggle('poster-sort',visible&&posterMode);
    if (!visible) return;
    classicHead.lastChild.textContent=rows?t('Posters','Afişler'):t('List view','Liste görünümü');
    for (const button of classicHead.querySelectorAll('[data-order]')) {
      button.setAttribute('aria-pressed',String(state.sort===button.dataset.order));
    }
    for (const card of grid.children) {
      if (!card.querySelector('.classic-data')) card.append(classicSummary(shown[Number(card.dataset.index)]));
    }
  }
  function makeCard(row,i) {
    const tile=make('div','tile');
    tile.dataset.id=row.id;
    const a=link(row,'poster');
    const view=make('div','frame');
    decorate(view,row);
    const image=poster(row,i<5);
    if (image.hidden) view.classList.add('missing');
    const info=details(row);
    info.id='info-'+row.id;
    a.setAttribute('aria-describedby',info.id);
    const arrow=make('div','go'); arrow.innerHTML=icon('out');
    const hint=make('span','hint','i'); hint.setAttribute('aria-hidden','true');
    view.append(make('div','fallback',row.title),image,arrow,hint,info);
    a.append(view);
    tile.onpointerenter=e=>{ if(!drag?.preview && e.pointerType==='mouse') {reveal(a,Number(tile.dataset.index));pointerLight(e,true);} };
    tile.onpointerleave=e=>{
      if (e.pointerType!=='mouse' || active!==a) return;
      if (a.matches(':focus-visible')) stopShine();
      else hideActive();
    };
    a.onfocus=()=>{ if(a.matches(':focus-visible')) reveal(a,Number(tile.dataset.index)); };
    tile.onfocusout=e=>{ if (active===a && !tile.contains(e.relatedTarget)) hideActive(); };
    let pointer='';
    a.onpointerdown=e=>{pointer=e.pointerType;};
    a.onclick=e=>{
      if (e.detail && (pointer==='touch'||pointer==='pen') && tap!==a && !grid.classList.contains('classic-list')) {
        e.preventDefault();
        reveal(a,Number(tile.dataset.index)); tap=a;
      }
    };
    const heart=make('button','like');
    heart.innerHTML=icon('heart');
    markHeart(heart,row);
    heart.onclick=()=>toggleFavorite(row);
    const similar=make('button','similar');
    similar.innerHTML=icon('similar');
    similarButton(similar,row);
    tile.append(a,heart,similar);
    if (match && !state.saved && !state.duet && ['1','true'].includes(document.body.dataset.owner) &&
        owner.toLowerCase()===match[1].toLowerCase()) {
      const edit=action('',()=>editEntry(row,owner,next=>{
        items.set(row.id,{...row,...next,updated:Math.floor(Date.now()/1000)});refresh();
      }),'edit-entry');
      edit.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m4 16 12-12 4 4-12 12H4zM14 6l4 4"/></svg>';
      edit.title=t('Edit my list','Listemi düzenle');
      edit.setAttribute('aria-label',edit.title+' · '+row.title);tile.append(edit);arrow.hidden=true;
    }
    if (state.seed || state.duet) {
      const name=link(row,'match-title');
      name.textContent=row.title; name.title=row.title; name.tabIndex=-1;
      tile.append(name);
    }
    if (state.duet) tile.append(pairScores(row));
    if (state.seed) {
      const reason=make('div','shared');
      reason.innerHTML=icon('similar');
      reason.append(make('span','',shared(row).join(' · ')));
      tile.append(reason);
    }
    return tile;
  }
  function more(reuse) {
    const frag=document.createDocumentFragment();
    const end=Math.min(shown.length,limit+40);
    for (;limit<end;limit++) {
      const row=shown[limit];
      const card=reuse?.get(row.id) || makeCard(row,limit);
      if (reuse?.has(row.id) && favorites.has(row.id)) rimObserver.observe(card.querySelector('.frame'));
      if (!classicHead.hidden&&!card.querySelector('.classic-data')) card.append(classicSummary(row));
      card.dataset.index=limit;
      frag.append(card);
    }
    grid.append(frag);
  }
  function fillViewport() {
    if (!state.focus && !app.hidden && limit<shown.length && scroller.scrollTop+scroller.clientHeight+900>=scroller.scrollHeight) {
      more(); requestAnimationFrame(fillViewport);
    }
  }
  function render(reset,previousRows=[]) {
    stopDial();endSummon();endRelease();
    if (reset) previews.close();
    hideActive();
    const y=reset?0:scroller.scrollTop;
    app.classList.toggle('large',state.large);
    app.classList.toggle('focus',state.focus);
    $('#stage').hidden=!state.focus || !shown.length;
    grid.hidden=state.focus || !shown.length;
    $('#mode').title=state.focus?t('Gallery view','Galeri görünümü'):t('Focus view','Odak görünümü');
    $('#mode').setAttribute('aria-label',$('#mode').title);
    $('#mode').innerHTML=icon(state.focus?'grid':'focus');
    drawShowcase();
    const previous=limit;
    const reuse=new Map();
    if (!reset && !state.focus && !state.saved) {
      for (const card of grid.children) {
        const id=Number(card.dataset.id);
        if (items.get(id)===previousRows[Number(card.dataset.index)]) reuse.set(id,card);
      }
    }
    rimObserver.disconnect();
    grid.replaceChildren(); limit=0;syncClassic();
    if (state.focus && shown.length) { showStage(); scroller.scrollTop=0; }
    else {
      $('#reel').replaceChildren();
      $('#caption').replaceChildren();
      do { more(reuse); } while (!reset && limit<Math.min(previous,shown.length));
      scroller.scrollTop=y;
      requestAnimationFrame(fillViewport);
    }
    scheduleSky();
  }
  // The storage notification can arrive before remove() resolves. Only the
  // face clicked in this tab should release its gold, never a synced change.
  const removing=new WeakSet();
  let release=null;
  function favoriteFace(id) {
    return state.focus?$('.slide[data-distance="0"][data-id="'+id+'"]'):$('.tile[data-id="'+id+'"] .frame');
  }
  function endRelease() {
    if (!release) return;
    const {face,canvas,frameId}=release;
    release=null;
    cancelAnimationFrame(frameId);
    canvas.remove();
    face.classList.remove('shedding','lit');
    face.querySelector('.rune-field')?.remove();
    face.querySelector('.filigree')?.remove();
    // The heart and counter changed immediately. The shelf keeps the poster
    // in its slot only while the gold is falling away.
    if (state.saved) queueMicrotask(()=>{
      if (state.saved && !release && shown.some(r=>!favorites.has(r.id))) refresh();
    });
  }
  function releaseGold(face,id) {
    if (!$('#summon').checked || document.hidden || app.hidden || !face.isConnected || face!==favoriteFace(id)) return;
    if (ritual?.face===face && !face.classList.contains('settling')) return;
    endSummon();endRelease();
    if (frame===face || active?.contains(face)) stopShine();
    if (state.saved) cancelDrag();
    const w=face.clientWidth,h=face.clientHeight;
    if (!w || !h) return;
    const canvas=make('canvas','gold-dust'),ctx=canvas.getContext('2d');
    if (!ctx) return;
    const pad=64,scale=Math.min(2,devicePixelRatio,920/(h+2*pad));
    canvas.width=Math.round((w+2*pad)*scale);canvas.height=Math.round((h+2*pad)*scale);
    canvas.setAttribute('aria-hidden','true');
    canvas.style.inset=-pad+'px';
    canvas.style.width='calc(100% + '+2*pad+'px)';
    canvas.style.height='calc(100% + '+2*pad+'px)';
    ctx.setTransform(scale,0,0,scale,pad*scale,pad*scale);
    const flecks=[];
    // Strands break at the midpoint of each edge. Small cut pieces from
    // the engraved corners linger a little longer than the fine dust.
    const gold=['#fff3be','#ffd473','#ed992d','#ffc14c','#fffade'];
    for (let edge=0;edge<4;edge++) {
      const horizontal=edge%2===0,sign=edge<2?-1:1;
      const count=Math.round(Math.min(78,(horizontal?w:h)/5))+12;
      for (let i=0;i<count;i++) {
        const corner=i<12;
        const u=corner?(i%2?1:0)+(i%2?-1:1)*Math.random()*.14:(i-12+Math.random())/(count-12);
        const inset=corner?2+Math.random()*.082*w:1;
        const x=horizontal?u*w:sign<0?inset:w-inset;
        const y=horizontal?(sign<0?inset:h-inset):u*h;
        const spread=8+Math.random()*35,drift=30*(Math.random()-.5);
        flecks.push({x,y,at:.03+.43*Math.abs(2*u-1)+Math.random()*.09,
          dx:horizontal?drift:sign*spread,dy:horizontal?sign*spread*.74:drift,
          life:.54+Math.random()*.4,turn:Math.random()*6.28,spin:Math.random()*7-3.5,
          tint:gold[i%gold.length],size:(corner?1.6:.65)+Math.random()*1.45,bright:i%9===0});
      }
    }
    face.classList.add('shedding');
    face.append(canvas);
    const effect=release={face,canvas,frameId:0};
    const start=performance.now();
    let last=-Infinity;
    function scatter(now) {
      if (release!==effect) return;
      const t=(now-start)/1000;
      if (t>=1.5 || !face.isConnected || document.hidden || app.hidden) {endRelease();return;}
      effect.frameId=requestAnimationFrame(scatter);
      if (now-last<11) return;
      last=now;
      ctx.clearRect(-pad,-pad,w+2*pad,h+2*pad);
      for (const p of flecks) {
        const u=(t-p.at)/p.life;
        if (u<0 || u>=1) continue;
        const motion=u*(2-u),glint=Math.sin(Math.PI*u);
        const x=p.x+p.dx*motion+glint*5*Math.sin(p.turn+u*4);
        const y=p.y+p.dy*motion-u*(12+13*glint);
        const angle=p.turn+p.spin*u, radius=p.size*(1-.67*u);
        const a=Math.cos(angle)*radius,b=Math.sin(angle)*radius;
        const alpha=Math.min(1,u*10)*(1-smooth((u-.28)/.72));
        ctx.globalAlpha=alpha;
        ctx.fillStyle=p.tint;
        ctx.beginPath();
        ctx.moveTo(x+a*1.8,y+b*1.8);ctx.lineTo(x-b*.74,y+a*.74);
        ctx.lineTo(x-a*1.8,y-b*1.8);ctx.lineTo(x+b*.74,y-a*.74);
        ctx.fill();
        if (p.bright) {
          ctx.globalAlpha=alpha*glint*.72;
          ctx.fillStyle='#ffe49b';
          ctx.fillRect(x-.48,y-4*radius,.96,8*radius);
          ctx.fillRect(x-2.6*radius,y-.48,5.2*radius,.96);
        }
      }
    }
    effect.frameId=requestAnimationFrame(scatter);
  }

  // A favorite burns away along a rough front, then reappears from the seal.
  // Only the small procedural mask is ever read. The cover stays write-only.
  // Seconds on one timeline. The corner strokes start while the last embers
  // are still tracing the cover, then the native poster takes over behind them.
  const burnTime=1.82, returnAt=2.12, inlayAt=2.78, settleAt=3.25, sealEnd=3.84;
  const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
  const sealGlyphs=sigils.map(path=>new Path2D(path));
  let ritual=null, prepared=null;
  function prepareFire() {
    if (!window.requestIdleCallback || prepared || !$('#summon').checked) return;
    requestIdleCallback(deadline=>{
      if (ritual || prepared || document.hidden || !$('#summon').checked || deadline.timeRemaining()<12) return;
      prepared=fireField(192,272);
    });
  }
  function endSummon() {
    if (!ritual) return;
    const {frame,canvas,face}=ritual;
    ritual=null;
    cancelAnimationFrame(frame);
    canvas.remove();
    face.classList.remove('summoning','inlay','settling');
    prepareFire();
  }
  function fireField(w,h) {
    const field=new Float32Array(w*h),turbulence=new Float32Array(w*h);
    const distance=new Float32Array(w*h);
    const seeds=Float32Array.from({length:16384},()=>Math.random()-.5);
    const at=(x,y)=>seeds[(x&127)+((y&127)<<7)];
    function noise(x,y) {
      const i=Math.floor(x),j=Math.floor(y);
      let a=x-i,b=y-j;
      a*=a*(3-2*a);b*=b*(3-2*b);
      return (1-b)*(at(i,j)*(1-a)+at(i+1,j)*a)+b*(at(i,j+1)*(1-a)+at(i+1,j+1)*a);
    }
    let low=Infinity,high=-Infinity;
    for (let k=0;k<w*h;k++) {
      const x=k%w,y=(k/w)|0,u=x/w,v=y/h;
      const grain=noise(x/29,y/35)*.19+noise(x/12,y/14)*.079+noise(x/4,y/6)*.034+at(x,y)*.012;
      const dx=u-.5,dy=(v-.5)*h/w;
      field[k]=.69*v+.28*Math.sqrt((u-.16)**2+(v*1.05)**2)+grain;
      distance[k]=Math.sqrt(dx*dx+dy*dy)+grain*.38;
      turbulence[k]=noise(x/10,y/24)+.54*noise(x/4,y/11)+.24*noise(x/2,y/4);
      low=Math.min(low,field[k]);high=Math.max(high,field[k]);
    }
    for (let k=0;k<field.length;k++) field[k]=(field[k]-low)/(high-low);
    return {field,turbulence,distance};
  }
  function drawSeal(ctx,w,h,t) {
    const strength=smooth((t-1.03)/.82)*(1-smooth((t-returnAt)/.96));
    if (!strength) return;
    const turn=Math.PI*2;
    const radius=w*(.31+.13*strength+.19*Math.max(0,t-returnAt));
    ctx.save();
    ctx.translate(w/2,h/2);
    ctx.scale(radius/100,radius/100);
    ctx.globalAlpha=strength;
    ctx.globalCompositeOperation='lighter';
    const aura=ctx.createRadialGradient(0,0,0,0,0,143);
    aura.addColorStop(0,'#ff972696');aura.addColorStop(.22,'#ff651737');
    aura.addColorStop(.63,'#ff831224');aura.addColorStop(1,'#e83a0000');
    ctx.fillStyle=aura;ctx.fillRect(-150,-150,300,300);
    ctx.rotate(.27*t);
    const stroke=(width,color)=>{ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();};
    ctx.beginPath();
    for (const r of [33,39,73,78,95,99]) {ctx.moveTo(r,0);ctx.arc(0,0,r,0,turn);}
    for (let i=0;i<72;i++) {
      ctx.rotate(turn/72);ctx.moveTo(0,99);ctx.lineTo(0,i%6?101:107);
    }
    stroke(3.2,'#ff6d112f');stroke(.78,'#ffc257');
    ctx.strokeStyle='#ffdf8a';
    for (let i=0;i<24;i++) {
      ctx.rotate(turn/24);
      ctx.save();ctx.translate(-4,-93);ctx.scale(.36,.38);
      ctx.lineWidth=2.6;ctx.stroke(sealGlyphs[i%sealGlyphs.length]);ctx.restore();
    }
    ctx.rotate(-t*.93);
    ctx.beginPath();
    for (let i=0;i<6;i++) {
      ctx.rotate(turn/6);
      ctx.moveTo(0,-73);ctx.lineTo(20,-28);ctx.lineTo(0,-16);ctx.lineTo(-20,-28);ctx.closePath();
      ctx.moveTo(0,-62);ctx.lineTo(53.69,31);ctx.moveTo(0,-72);ctx.lineTo(62.35,36);
      ctx.moveTo(3,-68);ctx.arc(0,-68,3,0,turn);
    }
    stroke(3.8,'#ff721138');stroke(.9,'#ffdb81');
    ctx.beginPath();ctx.moveTo(0,-22);ctx.lineTo(5,-5);ctx.lineTo(18,0);ctx.lineTo(5,5);
    ctx.lineTo(0,22);ctx.lineTo(-5,5);ctx.lineTo(-18,0);ctx.lineTo(-5,-5);ctx.closePath();
    ctx.fillStyle='#fff6c3';ctx.fill();ctx.restore();
  }
  function summonFavorite(id) {
    const face=favoriteFace(id);
    const art=face?.querySelector('.art.ready');
    if (!art?.naturalWidth || !$('#summon').checked || document.hidden || !face.clientWidth || !favorites.has(id)) return;
    endSummon();endRelease();
    const mode=app.dataset.summon;
    if(mode!=='ritual'){
      if (mode!=='off'&&!app.classList.contains('still')) {
        const mask=make('div','ws-reveal');face.append(mask);
        mask.addEventListener('animationend',()=>mask.remove(),{once:true});
        setTimeout(()=>mask.remove(),3900);
      }
      return;
    }
    stopShine();
    const canvas=make('canvas','summon-canvas'),ctx=canvas.getContext('2d');
    const buffer=document.createElement('canvas'),paint=buffer.getContext('2d');
    if (!ctx || !paint) return;
    const w=buffer.width=192,h=buffer.height=272;
    const glow=document.createElement('canvas'),soft=glow.getContext('2d');
    glow.width=w/8;glow.height=h/8;
    canvas.width=w*2;canvas.height=h*2;
    canvas.setAttribute('aria-hidden','true');
    const scale=Math.max(w/art.naturalWidth,h/art.naturalHeight);
    const iw=scale*art.naturalWidth,ih=scale*art.naturalHeight;
    const {field,turbulence,distance}=prepared || fireField(w,h);
    prepared=null;
    const mask=paint.createImageData(w,h),heat=paint.createImageData(w,h);
    const ash=Array.from({length:236},()=>{
      const k=Math.floor(Math.random()*field.length);
      return {x:k%w,y:k/w,at:field[k]*burnTime,home:returnAt+distance[k]*1.18,
        wind:Math.random()*36-18,life:.34+Math.random()*.54,r:Math.random()*.98+.28};
    });
    face.classList.add('summoning');
    face.append(canvas);
    const effect=ritual={face,canvas,frame:0};
    const start=performance.now();
    let last=-Infinity,inlay=false,settled=false;
    function draw(now) {
      if (ritual!==effect) return;
      const t=Math.max(0,(now-start)/1000);
      if (t>=sealEnd || !face.isConnected || art.hidden || app.hidden) {endSummon();return;}
      effect.frame=requestAnimationFrame(draw);
      if (settled || now-last<11) return;
      last=now;
      if (!inlay && t>=inlayAt) { inlay=true;face.classList.add('inlay'); }
      if (t>=settleAt) { settled=true;face.classList.add('settling'); }
      const burning=t<burnTime+.18, rise=t/burnTime;
      const front=burning ? rise*.86+smooth(rise)*.14 : (t-returnAt)/1.18;
      const drift=(Math.floor(t*127)%h)*w;
      const matte=mask.data,color=heat.data;
      for (let k=0,p=3;k<field.length;k++,p+=4) {
        const gap=burning?field[k]-front:front-distance[k];
        matte[p]=gap>0?Math.min(255,gap*18000):0;
        color[p]=0;
        if (gap>.055 || gap<-.17) continue;
        const swirl=turbulence[(k+drift)%field.length];
        if (burning && gap>.006) {
          color[p-3]=26;color[p-2]=11;color[p-1]=6;color[p]=Math.max(0,236-gap*4900);
          continue;
        }
        const fire=burning?.84-Math.abs(gap)*14+swirl*1.13+.25*turbulence[k]:.92-Math.abs(gap)*28+swirl*.32;
        if (fire<=0) continue;
        color[p-3]=155+fire*205;
        color[p-2]=burning?fire*fire*172:fire*180+72;
        color[p-1]=burning?fire*fire*fire*fire*62:fire*134+40;
        color[p]=Math.min(255,fire*389);
      }
      ctx.setTransform(2,0,0,2,0,0);
      ctx.clearRect(0,0,w,h);
      ctx.drawImage(art,(w-iw)/2,(h-ih)/2,iw,ih);
      paint.putImageData(mask,0,0);
      ctx.globalCompositeOperation='destination-in';ctx.drawImage(buffer,0,0);
      ctx.globalCompositeOperation='source-over';
      paint.putImageData(heat,0,0);ctx.drawImage(buffer,0,0);
      // A small light pass softens the edges without a full canvas blur.
      if (soft) {
        soft.clearRect(0,0,glow.width,glow.height);
        soft.drawImage(buffer,0,0,glow.width,glow.height);
        ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.46;
        ctx.drawImage(glow,0,0,w,h);ctx.restore();
      }
      drawSeal(ctx,w,h,t);
      ctx.save();
      ctx.globalCompositeOperation='lighter';
      for (const particle of ash) {
        const back=t>=particle.at+particle.life;
        const u=back?(t-particle.home+.42)/.54:(t-particle.at)/particle.life;
        if (u<0 || u>1) continue;
        const r=particle.r*(1-u*.68),spark=Math.sin(u*Math.PI);
        const curl=back?Math.sin(u*Math.PI)*particle.wind:0;
        const px=back?w/2+(particle.x-w/2)*u+curl:particle.x+particle.wind*u+Math.sin(10*u+particle.y)*3;
        const py=back?h/2+(particle.y-h/2)*u-curl:particle.y-u*(35+particle.r*44);
        ctx.globalAlpha=spark;
        ctx.fillStyle=back?'#ffe2a6':'#ffae48';
        ctx.fillRect(px,py,r,r*1.8);
        ctx.globalAlpha=spark*.15;
        ctx.fillStyle='#ff6919';
        ctx.fillRect(px-r,py-r,3*r,3.6*r);
      }
      ctx.restore();
    }
    draw(start);
  }
  // Distances are measured in poster widths. Keep the fractional displacement
  // between detents, so a second drag can pick up the moving reel in place.
  const reel=$('#reel'),ticks=$('#ticks');
  let dial=null, clickContext, clickBuffer;
  function prepareClicks() {
    if (!$('#clicks').checked || !window.AudioContext) return;
    try {
      if (!clickContext) {
        clickContext=new AudioContext();
        const rate=clickContext.sampleRate;
        clickBuffer=clickContext.createBuffer(1,Math.floor(rate*.026),rate);
        const wave=clickBuffer.getChannelData(0);
        // A short damped mechanical impulse. No audio file or network request.
        for (let i=0;i<wave.length;i++) {
          const t=i/rate;
          wave[i]=.11*Math.exp(-235*t)*(Math.sin(t*6000)+.44*Math.sin(t*14200)+.7*(Math.random()-.5));
        }
      }
      if (clickContext.state==='suspended') clickContext.resume().catch(()=>{});
    } catch { /* Audio is optional. */ }
  }
  function clickDial() {
    if (!clickBuffer || !$('#clicks').checked || clickContext.state!=='running') return;
    const node=clickContext.createBufferSource();
    node.buffer=clickBuffer;
    node.connect(clickContext.destination);
    node.start();
  }
  function placeSlide(card,d) {
    card.style.setProperty('--d',d);
    card.style.setProperty('--a',Math.abs(d));
    card.style.setProperty('--sign',Math.max(-1,Math.min(1,d)));
  }
  function clampDial(x) {
    return shown.length>=7?x:Math.min(shown.length-1,Math.max(0,x));
  }
  function turnDial(pos) {
    const p=dial.position=clampDial(pos);
    const step=Math.round(p),total=shown.length;
    const index=((step%total)+total)%total;
    if (index!==state.index) {
      state.index=index;
      showStage(true);
      clickDial();
    }
    const fraction=motionEnabled('effects')?p-step:0;
    const drift=fraction-.054*Math.sin(fraction*2*Math.PI);
    for (const slide of reel.children) placeSlide(slide,Number(slide.dataset.distance)-drift);
    ticks.style.setProperty('--tick',(-drift*24)+'px');
  }
  function stopDial() {
    if (!dial) return;
    const d=dial;dial=null;
    cancelAnimationFrame(d.raf);
    if (d.pointer!=null && reel.hasPointerCapture(d.pointer)) reel.releasePointerCapture(d.pointer);
    if (!d.moving) return;
    for (const slide of reel.children) placeSlide(slide,Number(slide.dataset.distance));
    ticks.style.removeProperty('--tick');
    reel.classList.remove('turning');
    if (state.focus && shown[state.index]) $('.sr').textContent=shown[state.index].title;
  }
  function releaseDial(e) {
    if (!dial || dial.pointer!==e.pointerId) return;
    const d=dial;
    if (!d.moving || !motionEnabled('effects')) {stopDial();return;}
    d.pointer=null;
    const start=d.position;
    const velocity=d.velocity*Math.exp(-Math.max(0,e.timeStamp-d.last-32)/48);
    const target=Math.round(clampDial(start+Math.max(-10,Math.min(10,velocity*.53))));
    const distance=Math.abs(target-start);
    if (distance<.005) {stopDial();return;}
    const duration=distance<.65?210:Math.min(2050,420+Math.sqrt(distance)*430);
    const then=performance.now();
    const coast=now=>{
      if (dial!==d) return;
      const u=Math.min(1,Math.max(0,(now-then)/duration));
      turnDial(target+(start-target)*Math.pow(1-u,2.24));
      if (u===1) stopDial();
      else d.raf=requestAnimationFrame(coast);
    };
    d.raf=requestAnimationFrame(coast);
  }
  $('#stage').addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0 || e.ctrlKey || e.metaKey || e.altKey || shown.length<2) return;
    if (!e.target.closest('#reel,#ticks')) {stopDial();return;}
    previews.close();
    const regrab=!!dial?.moving,pos=dial?.position??state.index;
    if (dial) cancelAnimationFrame(dial.raf);
    dial={pointer:e.pointerId,initial:pos,position:pos,x:e.clientX,y:e.clientY,last:e.timeStamp,
      width:Math.max(1,reel.clientWidth),velocity:0,moving:regrab};
    prepareClicks();
    if (regrab) {suppressClick=true;reel.setPointerCapture(e.pointerId);}
  });
  reel.addEventListener('dragstart',e=>e.preventDefault());
  window.addEventListener('pointermove',e=>{
    const d=dial;
    if (!d || e.pointerId!==d.pointer) return;
    const dx=d.x-e.clientX;
    if (!d.moving) {
      if (Math.abs(dx)<6) return;
      if (Math.abs(e.clientY-d.y)>Math.abs(dx)) {stopDial();return;}
      stopShine();endSummon();
      d.moving=true;
      suppressClick=true;
      reel.setPointerCapture(e.pointerId);
      reel.classList.add('turning');
    }
    const position=clampDial(d.initial+dx/d.width);
    const dt=Math.max(4,e.timeStamp-d.last);
    const speed=(position-d.position)*1000/dt;
    d.velocity+=(speed-d.velocity)*(1-Math.exp(-dt/36));
    d.last=e.timeStamp;
    turnDial(position);
  },true);
  window.addEventListener('pointerup',releaseDial,true);
  window.addEventListener('pointercancel',stopDial,true);
  // A child image loses its implicit touch capture when the reel takes over.
  reel.addEventListener('lostpointercapture',e=>{if (e.target===reel && dial?.pointer===e.pointerId) stopDial();});
  for (const event of ['blur','resize']) window.addEventListener(event,stopDial);
  document.addEventListener('visibilitychange',stopDial);
  function showStage(turning=false) {
    if (!turning) stopDial();
    endSummon();endRelease();
    ticks.hidden=shown.length<2;
    const row=shown[state.index];
    if (!row) return;
    stopShine();
    previews.close();
    const focusPoster=reel.contains(root.activeElement);
    const keep=new Set();
    const total=shown.length;
    const start=total>=7?-3:Math.max(-3,-state.index);
    const end=total>=7?3:Math.min(3,total-1-state.index);
    for (let d=start;d<=end;d++) {
      const item=shown[(state.index+d+total)%total];
      let card=reel.querySelector('[data-id="'+item.id+'"]');
      if (!card) {
        card=link(item,'slide');
        card.dataset.id=item.id;
        decorate(card,item);
        card.onpointerenter=e=>pointerLight(e,true);
        card.onpointerleave=()=>{if (frame===card || card.dataset.distance==='0') stopShine();};
        const image=poster(item);
        image.loading='eager';
        if (image.hidden) card.classList.add('missing');
        card.append(make('div','fallback',item.title),image);
        card.onclick=e=>{
          if (item.id!==shown[state.index].id) {
            e.preventDefault();
            move(Number(card.dataset.distance));
          }
        };
        reel.append(card);
      }
      if (favorites.has(item.id)) rimObserver.observe(card);
      keep.add(card);
      const wrap=Math.abs(Number(card.dataset.distance)-d)>3;
      card.style.transition=wrap?'none':'';
      card.dataset.distance=d;
      card.tabIndex=d===0?0:-1;
      card.setAttribute('aria-label',item.title+(d===0?t(' · Open on MAL',' · MAL sayfasını aç'):t(' · Bring to front',' · Öne getir')));
      placeSlide(card,d);
    }
    for (const child of [...reel.children]) if (!keep.has(child)) {
      rimObserver.unobserve(child);
      child.remove();
    }
    if (focusPoster) reel.querySelector('[data-distance="0"]').focus({preventScroll:true});
    const caption=$('#caption');
    const meta=make('div','cinemeta');
    const star=make('strong',''); star.innerHTML=scoreStar(row);
    star.append(row.mal?row.mal.toFixed(2):'—');
    meta.append(star,[row.type,row.year || '',row.episodes?row.episodes+t(row.episodes===1?' episode':' episodes',' bölüm'):'',row.genres.slice(0,3).join(' · ')].filter(Boolean).join('　·　'));
    const title=link(row,'cinename'); title.textContent=row.title;
    const watching=[row.again?t('Rewatching','Tekrar izleniyor'):labels[row.status],row.watched+' / '+(row.episodes || '?')+t(row.episodes===1?' episode':' episodes',' bölüm'),row.score && !state.duet?owner+'　'+row.score+'/10':''];
    const sub=row.savedAt?t('My favorites','Favorilerim'):watching.filter(Boolean).join('　·　');
    const statusLine=make('div','watching',sub);
    if (finished(row)) statusLine.prepend(laurel());
    caption.replaceChildren(meta,title,statusLine);
    if (state.duet) caption.append(pairScores(row));
    if (state.discover) caption.append(make('div','discovery-note',discoveryNote(row)));
    if (state.seed) caption.append(make('div','match-note',t('Shared genres','Ortak türler')+' · '+shared(row).join(' · ')));
    similarButton($('#stage-similar'),row);
    markHeart($('#stage-heart'),row);
    $('#stage-heart').onclick=()=>toggleFavorite(row);
    $('.step span').textContent=fmt.format(state.index+1)+' / '+fmt.format(shown.length);
    $('#prev').disabled=total<7 && state.index===0;
    $('#next').disabled=total<7 && state.index===total-1;
    if (!turning) $('.sr').textContent=row.title;
  }
  function move(delta) {
    if (!shown.length) return;
    const next=shown.length>=7 ? (state.index+delta+shown.length)%shown.length : Math.min(shown.length-1,Math.max(0,state.index+delta));
    if (next===state.index) return;
    state.index=next;
    showStage();
  }
  function switchView() {
    if (!state.focus && !active && !state.saved) {
      const top=scroller.getBoundingClientRect().top;
      const i=Array.from(grid.children).findIndex(el=>el.getBoundingClientRect().bottom>top+60);
      if (i>=0) state.index=i;
    }
    if (state.saved && !state.focus && !active) state.index=featureIndex;
    if (state.saved && state.focus) featureIndex=state.index;
    state.focus=!state.focus;
    render(true);
    if (!state.focus && shown.length) {
      while (limit<=state.index) more();
      const target=grid.children[state.index];
      target.scrollIntoView({block:'center'});
      target.querySelector('.poster').focus({preventScroll:true});
      previews.close();
    }
  }
  function searchBox(open) {
    search.hidden=!open;
    $('#find').setAttribute('aria-expanded',String(open));
    if (open) { $('#find-anime').href=animeSearchLink(input.value);input.focus(); input.select(); }
    else {
      if (state.query) { input.value=state.query=''; refresh(true); }
      $('#find').focus();
    }
  }
  function options(open) {
    if (open) showStats(false);
    panel.hidden=!open;
    if(!open)look.collapse();
    $('#options').setAttribute('aria-expanded',String(open));
  }
  function resetAll() {
    if (!fixedOrder() && state.sort==='custom') persistOrder(layout(),{...layout().value,enabled:false});
    Object.assign(state,{tab:7,query:'',sort:defaultSort(),genre:'',type:'',length:'',discover:'',large:false});
    input.value=''; $('#large').checked=false; $('#sort').value=state.sort;
    options(false); search.hidden=true; $('#find').setAttribute('aria-expanded','false');
    refresh(true);
    (state.duet?$('#return'):state.saved?$('#saved'):$('#status-select').getClientRects().length?$('#status-select'):tabs.get(7)).focus();
  }
  // Start only after a real mouse drag. Taps, middle clicks and the poster
  // buttons keep their native behavior. The grid itself never moves mid-drag.
  let drag=null, suppressClick=false;
  function cancelDrag() {
    if (!drag) return;
    const d=drag;
    drag=null;
    cancelAnimationFrame(d.tick);
    d.preview?.remove();
    d.tile.classList.remove('lifted');
    d.over?.classList.remove('landing');
    grid.classList.remove('sorting');
    if (grid.hasPointerCapture(d.pointer)) grid.releasePointerCapture(d.pointer);
  }
  function aimDrag(d) {
    const tile=root.elementFromPoint(d.x,d.y)?.closest('.tile');
    const over=tile!==d.tile && grid.contains(tile)?tile:null;
    if (over!==d.over) {
      d.over?.classList.remove('landing');
      d.over=over;
      over?.classList.add('landing');
      d.label.textContent=over?'#'+fmt.format(Number(over.dataset.index)+1):'';
    }
  }
  function scrollDrag() {
    const d=drag;
    if (!d?.preview) return;
    d.tick=0;
    const {top,bottom}=scroller.getBoundingClientRect();
    const delta=Math.max(-20,Math.min(20,(Math.max(0,d.y-bottom+64)-Math.max(0,top+64-d.y))*.3));
    if (delta) {
      const before=scroller.scrollTop;
      scroller.scrollTop+=delta;
      if (scroller.scrollTop!==before) d.tick=requestAnimationFrame(scrollDrag);
    }
    aimDrag(d);
  }
  function startDrag(d) {
    endSummon();endRelease();hideActive();
    suppressClick=true;
    grid.setPointerCapture(d.pointer);
    d.preview=make('div','carry');
    d.preview.setAttribute('aria-hidden','true');
    const img=d.tile.querySelector('.art');
    if (img.naturalWidth) {
      const face=document.createElement('canvas');
      face.width=168;face.height=Math.round(168*img.naturalHeight/img.naturalWidth);
      face.getContext('2d')?.drawImage(img,0,0,face.width,face.height);
      d.preview.append(face);
    } else d.preview.textContent=d.tile.querySelector('h2').textContent;
    d.label=make('b','');
    d.preview.append(d.label);
    app.append(d.preview);
    grid.classList.add('sorting');
    d.tile.classList.add('lifted');
  }
  root.addEventListener('pointerdown',e=>{
    suppressClick=false;
    if (!e.isPrimary || e.pointerType!=='mouse' || e.button!==0 || e.altKey || e.ctrlKey || e.metaKey) return;
    const tile=e.target.closest('.poster')?.closest('.tile');
    if (!tile || fixedOrder() || shown.length<2 || (state.saved && release)) return;
    drag={tile,pointer:e.pointerId,x:e.clientX,y:e.clientY,over:null};
  },true);
  root.addEventListener('click',e=>{
    if (!suppressClick || !e.detail) return;
    suppressClick=false;e.preventDefault();e.stopImmediatePropagation();
  },true);
  grid.addEventListener('dragstart',e=>{if (e.target.closest('.poster') && !state.seed) e.preventDefault();});
  window.addEventListener('pointermove',e=>{
    const d=drag;
    if (!d || e.pointerId!==d.pointer) return;
    if (!(e.buttons&1)) {cancelDrag();return;}
    if (!d.preview) {
      if (Math.hypot(e.clientX-d.x,e.clientY-d.y)<8) return;
      startDrag(d);
    }
    d.x=e.clientX;d.y=e.clientY;
    d.preview.style.transform='translate3d('+d.x+'px,'+d.y+'px,0) translate(-50%,-50%) rotate(-4deg)';
    if (!d.tick) d.tick=requestAnimationFrame(scrollDrag);
  },true);
  window.addEventListener('pointerup',e=>{
    const d=drag;
    if (!d || e.pointerId!==d.pointer) return;
    if (d.preview) {d.x=e.clientX;d.y=e.clientY;aimDrag(d);}
    cancelDrag();
    if (d.preview && d.over) movePoster(Number(d.tile.dataset.index),Number(d.over.dataset.index));
  },true);
  grid.addEventListener('lostpointercapture',cancelDrag);
  window.addEventListener('pointercancel',cancelDrag,true);
  window.addEventListener('blur',cancelDrag);
  window.addEventListener('resize',cancelDrag);
  document.addEventListener('visibilitychange',cancelDrag);
  function navigateGrid(tile,key,reorder) {
    const columns=grid.classList.contains('classic-list')?1:getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const i=Number(tile.dataset.index);
    let target=i+({ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns})[key];
    if (key==='ArrowDown' && Math.floor(i/columns)<Math.floor((shown.length-1)/columns)) target=Math.min(target,shown.length-1);
    if (target<0 || target>=shown.length) return;
    while (limit<=target) more();
    if (reorder && !fixedOrder()) {movePoster(i,target,true);return;}
    const poster=grid.children[target].querySelector('.poster');
    poster.focus({preventScroll:true});
    poster.scrollIntoView({block:'nearest'});
  }
  function keydown(e) {
    if ($('.intro-screen')) return;
    if (root.querySelector('dialog[open]')) return;
    if (dial?.moving) {
      stopDial();
      if (e.key==='Escape') {e.preventDefault();e.stopPropagation();return;}
    }
    if (drag?.preview) {
      if (e.key==='Escape') {cancelDrag(); e.preventDefault();e.stopPropagation();}
      return;
    }
    if (app.hidden || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    if (e.key==='Escape' && previews.escape()) {e.preventDefault();e.stopPropagation();return;}
    if (root.activeElement?.closest('.quick-view')) return;
    const tag=root.activeElement?.tagName;
    const tile=root.activeElement?.closest('.tile');
    const index=state.focus?state.index:tile?Number(tile.dataset.index):active?state.index:state.saved?featureIndex:-1;
    if (e.key==='Escape') {
      if (!prompt.hidden) { closeLookup(); compareButton.focus(); }
      else if (!stats.hidden) { showStats(false); $('#insights').focus(); }
      else if (!panel.hidden) { options(false); $('#options').focus(); }
      else if (!search.hidden && (!state.focus || tag==='INPUT')) searchBox(false);
      else if (state.focus) switchView();
      else if (fixedOrder()) goBack();
      else if (active) { hideActive(); }
      else if (state.saved) goBack();
      else return;
    } else if (tag==='INPUT'||tag==='SELECT') return;
    else if (e.key.toLowerCase()==='u' && !e.repeat && !undo.hidden) undo.click();
    else if (e.key.toLowerCase()==='r' && !e.repeat && shown.length) surprise();
    else if (e.key.toLowerCase()==='s' && !e.repeat && !state.seed && shown[index]) openView(shown[index]);
    else if (e.key.toLowerCase()==='f' && !e.repeat && shown.length) {
      if (!state.focus && index>=0) focusAt(index);
      else switchView();
      if (state.focus) $('.slide[data-distance="0"]').focus({preventScroll:true});
    }
    else if (e.key==='/') { options(false); searchBox(true); }
    else if (state.focus && ['ArrowRight','ArrowLeft'].includes(e.key)) move(e.key==='ArrowRight'?1:-1);
    else if (tile && /^Arrow(Left|Right|Up|Down)$/.test(e.key)) navigateGrid(tile,e.key,e.shiftKey);
    else if (state.saved && !state.focus && root.activeElement?.closest('#showcase') && ['ArrowRight','ArrowLeft'].includes(e.key)) stepFeature(e.key==='ArrowRight'?1:-1);
    else return;
    e.preventDefault(); e.stopPropagation();
  }

  let previousOverflow,previousPriority,wasInert,requested=true;
  // Yield to the site consent dialog until the visitor has made a choice.
  let portal=null;
  function syncVisibility() {
    const blocked=hasDialog();
    const open=requested && !blocked;
    quietPage(requested && blocked);
    $('#resume').hidden=requested || blocked;
    if (open===!app.hidden) return;
    const style=document.documentElement.style;
    if (open) {
      previousOverflow=style.getPropertyValue('overflow');
      previousPriority=style.getPropertyPriority('overflow');
      wasInert=document.body.inert;
      style.setProperty('overflow','hidden','important');
      document.body.inert=true;
    } else {
      style.setProperty('overflow',previousOverflow,previousPriority);
      document.body.inert=wasInert;
      hideActive();
    }
    app.hidden=!open;
    if(open)look.enter();
    opening.visible(open,blocked);
    if (open) portal?.show(); else portal?.hide();
    if (!open) {previews.close();cancelDrag();stopDial();endSummon();endRelease();}
    scheduleSky();
    if(open) { scroller.focus({preventScroll:true}); if (match) requestAnimationFrame(fillViewport); }
    else if (!blocked) $('#resume').focus({preventScroll:true});
  }
  function mount() {
    requested=!nativeFirst;
    syncEffects();
    prepareFire();
    reduceMotion.addEventListener('change',syncEffects);
    for (const name of ['effects','glass','clicks','summon']) $('#'+name).onchange=e=>setMotion([name],e.target.checked);
    $('#enable-motion').onclick=()=>setMotion(['effects','runes'],true);
    $('#keep-still').onclick=()=>setMotion([],false);
    window.addEventListener('resize',scheduleSky);
    document.addEventListener('visibilitychange',scheduleSky);
    window.addEventListener('blur',clearGlass);
    window.addEventListener('resize',clearGlass);
    document.addEventListener('visibilitychange',clearGlass);
    document.addEventListener('visibilitychange',endSummon);
    document.addEventListener('visibilitychange',endRelease);
    scroller.addEventListener('scroll',clearGlass,{passive:true});
    for (const opt of $('#sort').options) {
      if (['native','personal','recent','match','duet'].includes(opt.value)) continue;
      const copy=opt.cloneNode(true);copy.hidden=false;$('#shelf-sort').append(copy);
    }
    similarOption.hidden=similarOption.disabled=true;
    window.addEventListener('pagehide',closeLookup);
    $('#forget-order').onclick=forgetOrder;
    $('#shelf-sort').onchange=e=>setSort(e.target.value);
    $('#sort').onchange=e=>setSort(e.target.value);
    $('#related-back').onclick=goBack;
    $('#export').onclick=exportFavorites;
    $('#import').onclick=e=>{if(e.isTrusted) $('#backup-file').click();};
    $('#backup-file').onchange=importFavorites;
    $('#sort').value=state.sort;
    $('#owner b').textContent=owner;
    $('#owner').href=location.origin+'/profile/'+match[1];
    $('#owner').title=owner+t(' · MyAnimeList profile',' · MyAnimeList profili');
    const language=$('#language');
    language.value=host.lang;
    language.onchange=()=>{
      try {
        localStorage.setItem(languageKey,language.value);
        location.reload();
      } catch {
        language.value=host.lang;
        $('#storage-error').hidden=false;
      }
    };
    $('#status-select').onchange=e=>{state.tab=Number(e.target.value);refresh(true);};
    compareButton.onclick=()=>{
      if (state.duet) goBack();
      else if (prompt.hidden) beginComparison();
      else closeLookup();
    };
    prompt.onsubmit=e=>{e.preventDefault();beginComparison(username.value.trim());};
    $('#compare-cancel').onclick=()=>{closeLookup();compareButton.focus();};
    for (const [group,label] of Object.entries(groupLabels)) {
      const btn=make('button','tab',label);
      btn.dataset.group=group;
      btn.append(make('b',''));
      btn.onclick=()=>{
        state.group=group;
        state.sort='duet';
        refresh(true);
      };
      $('#duet-groups').append(btn);
    }
    $('#saved').onclick=switchSaved;
    $('#return').onclick=goBack;
    $('#random').onclick=surprise;
    $('#insights').onclick=()=>showStats(stats.hidden);
    $('#feature-prev').onclick=()=>stepFeature(-1);
    $('#feature-next').onclick=()=>stepFeature(1);
    $('#stack').onclick=$('#feature-open').onclick=()=>focusAt(featureIndex);
    paintFavorites();
    loadFavorites();
    $('#find').onclick=()=>searchBox(search.hidden);
    $('#clear').onclick=()=>searchBox(false);
    input.oninput=()=>{ state.query=input.value; $('#find-anime').href=animeSearchLink(input.value);refresh(true); };
    $('#mode').onclick=switchView;
    $('#options').onclick=()=>options(panel.hidden);
    for (const key of [...filterKeys,'large']) {
      const el=$('#'+key);
      el.onchange=()=>{state[key]=key==='large'?el.checked:el.value;refresh(true);};
    }
    for (const el of root.querySelectorAll('.reset')) el.onclick=resetAll;
    $('#mal').onclick=()=>{closeLookup();requested=false;syncVisibility();};
    $('#resume').onclick=()=>{requested=true;syncVisibility();};
    $('#retry').onclick=()=>{closeLookup();loadMore();};
    $('#prev').onclick=()=>move(-1);
    $('#next').onclick=()=>move(1);
    scroller.onscroll=fillViewport;
    window.addEventListener('resize',fillViewport);
    window.addEventListener('keydown',keydown,true);
    root.addEventListener('click',e=>{
      if (!stats.hidden && !stats.contains(e.target) && !$('#insights').contains(e.target)) showStats(false);
      if (!panel.hidden && !panel.contains(e.target) && !$('#options').contains(e.target)) options(false);
      if (tap && !tap.contains(e.target)) hideActive();
    });
    let touch;
    $('#showcase').ontouchstart=e=>{touch=e.touches.length===1?e.touches[0]:null;};
    $('#showcase').ontouchend=e=>{
      if (!touch) return;
      const dx=e.changedTouches[0].clientX-touch.clientX;
      if (Math.abs(dx)>38 && Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-touch.clientY)) stepFeature(dx<0?1:-1);
      touch=null;
    };
    refresh(true);
    attachGallery();
  }
  function attachGallery() {
    app.hidden=true;
    document.documentElement.append(host);
    let pending=false;
    const observer=new MutationObserver(changes=>{
      if (!changes.some(c=>c.type==='childList' || c.attributeName!=='class' && c.attributeName!=='style' ||
        c.target.closest('#qc-cmp2-container, #qc-cmp2-main, .qc-cmp-cleanslate, .fc-consent-root, dialog'))) return;
      // Restore the gallery before the first paint after consent dismissal.
      if (requested && app.hidden && backdrop?.isConnected) {syncVisibility();return;}
      if (!pending) {
        pending=true;
        requestAnimationFrame(()=>{pending=false;syncVisibility();});
      }
    });
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','role','hidden','aria-hidden','style','class']});
    syncVisibility();
  }
  // Native pages are untrusted. Read only the sections MAL owns and build
  // new links from lists of permitted paths instead of copying markup.
  const text=node=>node?.textContent?.replace(/\s+/g,' ').trim() || '';
  function malURL(a) {
    const href=a?.getAttribute('href');
    if (!href) return null;
    try {
      const url=new URL(href,location.origin);
      if (url.origin===location.origin && !url.username && !url.password) return url;
    } catch { /* Ignore malformed links. */ }
    return null;
  }
  const safePath=a=>malURL(a)?.pathname || '';
  const anchor=(path,label,cls='')=>{
    const a=make('a',cls,label);
    a.href=location.origin+path;
    return a;
  };
  function account(doc=document) {
    const names=new Map();
    const fromMenu=a=>!a.closest('#content, .content-container, .user-profile, .user-comments, .profile-about-user, .widget-container');
    if ([...doc.querySelectorAll('a#malLogin, .header-menu-login a.btn-login, a.btn-login[href*="/login.php"], .header-menu .header-info a[href*="/login.php"]')].some(fromMenu)) return '';
    for (const a of doc.querySelectorAll('a.header-profile-link[href], .header-profile a[href], #header-profile-dropdown a[href]')) {
      if (!fromMenu(a)) continue;
      const name=safePath(a).match(/^\/profile\/([A-Za-z0-9_-]+)\/?$/)?.[1];
      if (name) names.set(name.toLowerCase(),name);
    }
    return names.size===1 ? [...names.values()][0] : '';
  }
  function picture(image,kind) {
    if (!image) return [];
    for (const src of [image.dataset.src,image.dataset.bg,image.getAttribute('src')]) {
      if (!src) continue;
      try {
        const url=new URL(src,location.origin);
        if (url.origin!=='https://cdn.myanimelist.net' || url.username || url.password) continue;
        if (kind==='anime') {
          const versions=covers(url.href);
          if (versions.length) return versions;
        } else if (/^\/(?:r\/\d+x\d+\/)?(?:images\/(?:userimages|badge|manga|characters|people|company|anime)|s\/common\/(?:userimages|uploaded_files))\//.test(url.pathname)) return [url.href];
      } catch { /* Try the fallback source. */ }
    }
    return [];
  }
  function entry(a,kind) {
    const parts=safePath(a).match(/^\/(anime|manga|character|people|anime\/producer)\/(\d+)(?:\/|$)/);
    if (!parts || parts[1]!==kind || !Number.isSafeInteger(+parts[2]) || +parts[2]<1) return null;
    const image=a.querySelector('img');
    const title=str(a.closest('.btn-fav')?.title) || text(a.querySelector('.title')) || str(image?.alt) ||
      text(a.parentElement?.querySelector('.data > a')) || str(a.title) || text(a);
    const path=safePath(a).replace(/\/$/,'');
    const base=kind==='anime' && /^\/anime\/[1-9]\d*\/[^/]+$/.test(path)?path:'';
    return {id:+parts[2],base,kind,url:'/'+kind+'/'+Number(parts[2]),title:title || '#'+parts[2],images:picture(image,kind),sub:text(a.querySelector('.users'))};
  }
  function profileBlocks(doc,name) {
    const pane=doc.querySelector('#content > .content-container');
    const left=pane?.querySelector(':scope > .container-left > .user-profile');
    const right=pane?.querySelector(':scope > .container-right');
    if (!left || !right) return null;
    const available=['anime','manga'].filter(kind=>[...left.querySelectorAll('.user-button a[href]')].some(a=>
      safePath(a).replace(/\/$/,'').toLowerCase()===('/'+kind+'list/'+name).toLowerCase()));
    if (!available.length) return null;
    const groups=[];
    for (const [key,kind,label] of [
      ['anime','anime','Anime'],['manga','manga','Manga'],['character','character',t('Characters','Karakterler')],
      ['person','people',t('People','Kişiler')],['company','anime/producer',t('Studios','Stüdyolar')]
    ]) {
      const group=right.querySelector(':scope > #'+key+'_favorites, :scope > .favmore > #'+key+'_favorites');
      const unique=new Map();
      for (const a of group?.querySelectorAll('.fav-slide > li.btn-fav > a[href]') || []) {
        const row=entry(a,kind);
        if (row && !unique.has(row.url)) unique.set(row.url,{...row,category:label});
      }
      if (unique.size) groups.push({label,rows:[...unique.values()]});
    }
    const stats=kind=>right.querySelector(':scope > .stats.'+kind+', :scope > #statistics .stats.'+kind);
    const total=text(stats('anime')?.querySelector('.stats-data li')?.lastElementChild).replace(/,/g,'');
    return {left,right,available,groups,stats,total:/^\d+$/.test(total)?Number(total):null};
  }
  function setting(key,fallback='') {
    if (sessionSettings.has(key)) return sessionSettings.get(key);
    try { return localStorage.getItem('mpg.'+key) ?? fallback; } catch { return fallback; }
  }
  function saveSetting(key,value) {
    try { localStorage.setItem('mpg.'+key,value);sessionSettings.delete(key);return true; }
    catch { sessionSettings.set(key,value);return false; }
  }
  function action(label,fn,cls='') {
    const btn=make('button',cls,label);
    btn.type='button';btn.onclick=fn;
    return btn;
  }
  function compactCover(row,cls='mini-cover') {
    const link=anchor(row.url,'',cls);
    link.title=row.title;link.setAttribute('aria-label',row.title);
    link.append(poster(row));
    if (!row.images.length) link.classList.add('missing');
    return link;
  }
  function profileDuet(slot,blocks,reader,taste) {
    const manual=make('form','pair-form');
    const input=make('input','');
    input.type='text';input.autocomplete='off';input.maxLength=64;
    input.placeholder=t('Your MAL username','MAL kullanıcı adın');
    input.setAttribute('aria-label',input.placeholder);
    const go=make('button','warm',t('Compare','Karşılaştır'));
    const note=make('span','pair-tip');
    note.setAttribute('role','status');
    manual.append(note,input,go);
    const summary=make('div','duet-summary');
    const left=make('div','duet-core'),right=make('div','shared-favorites');
    const results=make('section','duet-results');
    results.hidden=summary.hidden=true;
    summary.append(left,right);slot.append(manual,summary,results);
    let task,paired,selected='',last='',ready=false,shared=null;
    function ask(message='') {
      manual.hidden=false;summary.hidden=results.hidden=true;
      note.textContent=message || t('Compare your taste with ','Zevkini karşılaştır · ')+owner;
    }
    function cancel() {
      task?.abort();task=null;taste?.waiting(false);
    }
    function clear() {
      cancel();last=selected=input.value='';ready=false;paired=shared=null;
      slot.querySelector('.pair-options')?.remove();
      left.replaceChildren();right.replaceChildren();results.replaceChildren();ask();
    }
    function resetUser() {clear();input.focus();}
    function inspect(group,source) {
      const rows=group==='shared'?shared:paired?.groups[group];
      const open=selected!==group && !!rows?.length;
      selected=open?group:'';
      for (const el of summary.querySelectorAll('[data-pair]')) el.setAttribute('aria-expanded',String(el.dataset.pair===selected));
      results.hidden=!open;
      results.replaceChildren();
      if (!open) return;
      const label=group==='shared'?t('Shared MAL favorites','Ortak MAL favorileri'):group==='planned'?t('Plan to watch together','Birlikte izlenecekler'):groupLabels[group];
      const heading=make('div','section-head');
      const close=action(t('Close','Kapat'),()=>{inspect(group);source.focus();},'profile-all');
      heading.append(make('h3','',label+' · '+fmt.format(rows.length)),close);
      const list=make('div','duet-list');
      const more=action(t('Show more','Daha fazla'),fill,'more-pairs');
      let i=0;
      function fill() {
        for (const row of rows.slice(i,i+12)) {
          const a=anchor(row.url,'','duet-row'),copy=make('span','');
          copy.append(make('b','',row.title));
          if (group==='shared') copy.append(make('small','',row.category));
          else if (group==='planned') copy.append(make('small','',[row.type,row.episodes?t(row.episodes+' eps',row.episodes+' bölüm'):'',row.mal?'MAL ★ '+row.mal.toFixed(2):''].filter(Boolean).join(' · ')));
          else {
            const yours=row.peer.score || '—', theirs=row.score || '—';
            const line=make('small','');
            line.append(make('span','mint',group==='picks'?(row.peer.planned?t('Planned','Planlandı'):t('Not on your list','Listende yok')):last+' '+yours),
              document.createTextNode('   ·   '+owner+' '+theirs));
            copy.append(line);
            if (group==='gaps') a.append(make('strong','gap-number','Δ '+Math.abs(yours-theirs)));
          }
          a.prepend(poster(row),copy);list.append(a);i++;
        }
        more.hidden=i===rows.length;
      }
      results.append(heading,list,more);fill();
    }
    function groupButton(group,label,rows) {
      const btn=action(label,()=>inspect(group,btn),'pair-button');
      btn.dataset.pair=group;btn.setAttribute('aria-expanded',String(selected===group));
      btn.disabled=!rows.length;
      btn.append(make('b','',fmt.format(rows.length)));
      return btn;
    }
    function showShared(rows) {
      shared=rows;
      right.replaceChildren();
      if (!rows) {
        right.append(make('span','',t('MAL favorites unavailable','MAL favorilerine ulaşılamıyor')));
        return;
      }
      const choice=groupButton('shared',t('Shared favorites','Ortak favoriler'),rows);
      const pictures=make('div','shared-covers');
      for (const row of rows.slice(0,5)) pictures.append(compactCover(row));
      if (rows.length===1) {
        const label=make('span','single-shared');
        label.append(make('b','',rows[0].title),make('small','',rows[0].category));
        pictures.append(label);
      }
      right.append(choice,pictures,make('small','',t('From the two MAL profiles','İki MAL profilinde görünenler')));
    }
    function showPairs(data) {
      paired=data;
      const score=data.rated>=5?Math.round(100*data.close/data.rated):null;
      const seal=make('div','taste-seal');
      seal.style.setProperty('--match',String(score || 0));
      seal.innerHTML='<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54"/><circle class="gauge" cx="60" cy="60" r="54" pathLength="100"/><circle cx="60" cy="60" r="48"/></svg>';
      seal.append(make('strong','sync-value',score==null?'—':score+'%'),make('small','',t('Taste match','Zevk uyumu')));
      const body=make('div','duet-info'),buttons=make('div','duet-actions');
      const heading=make('h2','',last+' & '+owner);
      const proof=score==null?t('Rate 5 shows in common to see your match.','Uyum için 5 ortak puan gerekiyor.')+' ('+data.rated+'/5)':
        t(data.close+' of '+data.rated+' shared ratings within one point',data.rated+' ortak puanın '+data.close+' tanesinde fark en fazla bir');
      for (const [key,label] of Object.entries({...groupLabels,planned:t('Both planned','İkiniz de planladınız')})) {
        buttons.append(groupButton(key,label,data.groups[key]));
      }
      body.append(heading,make('p','',proof),buttons);
      left.replaceChildren(seal,body);
    }
    async function start(name) {
      if (!/^[a-z0-9_-]{1,64}$/i.test(name)) return ask(t('Check the username.','Kullanıcı adını kontrol et.'));
      if (name.toLowerCase()===owner.toLowerCase()) return ask(t('Choose a different MAL username.','Başka bir MAL kullanıcı adı seç.'));
      cancel();
      const job=task=new AbortController(),signal=job.signal;
      last=name;ready=false;manual.hidden=true;summary.hidden=false;
      paired=shared=null;selected='';results.hidden=true;results.replaceChildren();
      taste?.waiting(true);
      left.replaceChildren(taste?make('span','loading-text',t('Comparing both anime lists…','Anime listeleri karşılaştırılıyor…')):
        make('p','',t('Only favorites are available for this profile.','Bu profil için yalnızca favorilere bakılabilir.')));
      right.replaceChildren(make('span','loading-text',t('Checking MAL favorites…','MAL favorilerine bakılıyor…')));
      const pending=make('div','pair-options');
      const reset=action(t('Cancel','İptal'),resetUser,'profile-all');
      pending.append(reset);slot.querySelector('.pair-options')?.remove();slot.append(pending);
      // The profile and list comparison fail independently. Never publish a
      // percentage based on a partial list or assume a private shelf is empty.
      const ownProfile=requestMAL('/profile/'+name,signal,'text').then(html=>{
        const doc=document.createElement('template');doc.innerHTML=html;
        const mine=profileBlocks(doc.content,name);
        if (!mine) throw new Error('Profile unavailable');
        const keys=new Set(mine.groups.flatMap(g=>g.rows.map(r=>r.url)));
        if (job===task) showShared(blocks.groups.flatMap(g=>g.rows).filter(r=>keys.has(r.url)));
        return mine.total;
      }).catch(()=>{if(job===task) showShared(null);return null;});
      const lists=new AbortController();
      signal.addEventListener('abort',()=>lists.abort(),{once:true});
      const pair=taste?Promise.all([readPeer(owner,lists.signal,true),readPeer(name,lists.signal,true)]).catch(()=>{
        lists.abort();return null;
      }):null;
      const [totals,both]=await Promise.all([ownProfile,pair]);
      if (job!==task) return;
      if (taste && both && (blocks.total==null || blocks.total===both[0].size) && (totals==null || totals===both[1].size)) {
        const [other,mine]=both;
        taste.draw(other);
        const data=compareLists(name,mine,other);
        data.groups.planned=[...other.values()].filter(r=>r.status===6 && !seen(r) && mine.get(r.id)?.status===6 && !seen(mine.get(r.id))).sort(compare.score);
        showPairs(data);
      } else if (taste) left.replaceChildren(make('p','',t('Couldn’t read both complete lists. One may be private or unavailable.','Tam listeler okunamadı. Liste gizli olabilir veya bağlantı kesilmiş olabilir.')));
      taste?.waiting(false);task=null;ready=true;
      pending.replaceChildren();
      if ((taste && !paired) || !shared) pending.append(action(t('Retry','Yeniden dene'),()=>start(name),'profile-all'));
      pending.append(action(t('Change user','Kullanıcı değiştir'),resetUser,'profile-all'));
    }
    manual.onsubmit=e=>{e.preventDefault();start(input.value.trim());};
    ask();
    return {
      show(){
        if (ready || task || !reader || setting('autoCompare')==='off') return;
        start(reader);
      },
      hide(){if (!ready && task) clear();},
      clear
    };
  }
  // Build a read-only profile from MAL's own markup. Keep the original page
  // intact for account actions, custom bios, messages and comments.
  function community(blocks,bio,links) {
    const {left,right}=blocks;
    const section=make('section','community');
    const base='/profile/'+owner+'/';
    const names={reviews:t('Reviews','İncelemeler'),recommendations:t('Recommendations','Öneriler'),
      stacks:t('Interest stacks','Seçkiler'),clubs:t('Clubs','Kulüpler')};
    const numbers=make('div','creator-links'),meta=make('span','member-since');
    const headings=new Map([...left.querySelectorAll('h4 a')].map(a=>[safePath(a).toLowerCase(),text(a).match(/[\d,]+/)?.[0]]));
    for (const el of left.querySelectorAll('.user-status li')) {
      const a=el.querySelector('a[href]'),path=safePath(a);
      const name=text(el.querySelector('.user-status-title'));
      const value=text(el.querySelector('.user-status-data'));
      if (!a) {
        if (name==='Joined' && value) meta.append(make('span','',t('Joined ','Katılım · ')+value));
        continue;
      }
      const tab=Object.keys(names).find(k=>path.toLowerCase()===(base+k).toLowerCase());
      let label=names[tab],href=base+tab;
      if (path.toLowerCase()===('/blog/'+owner).toLowerCase()) {label=t('Blog posts','Blog yazıları');href=path;}
      if (path==='/forum/search' && malURL(a)?.searchParams.get('u')?.toLowerCase()===owner.toLowerCase()) {
        label=t('Forum posts','Forum yazıları');href='/forum/search?u='+owner+'&q=&uloc=1&loc=-1';
      }
      if (!label || !/^[\d,]+$/.test(value) || !Number(value.replace(/,/g,''))) continue;
      const jump=anchor(href,label);
      jump.append(make('b','',value));numbers.append(jump);
    }
    const linkToNative=(label,el)=>action(label,()=>{
      requested=false;syncVisibility();
      if (!app.hidden) return;
      requestAnimationFrame(()=>el.scrollIntoView({block:'start'}));
    },'native-jump');
    const comments=right.querySelector(':scope > .user-comments');
    if (comments) numbers.append(linkToNative(t('Comments','Yorumlar'),comments));
    const copy=right.querySelector(':scope > .user-profile-about');
    if (copy) {
      const about=make('div','profile-bio');
      const title=make('div','section-head');
      title.append(make('h2','',t('About ','Hakkında · ')+owner),linkToNative(t('Original layout','Özgün tasarım'),copy));
      about.append(title);
      // The native About block can contain arbitrary tables and third-party
      // embeds. Use a text excerpt, leaving interactive markup in its own page.
      const parts=[];
      const walker=document.createTreeWalker(copy,NodeFilter.SHOW_TEXT);
      for (let n=walker.nextNode();n;n=walker.nextNode()) {
        if (n.parentElement.closest('script,style,noscript,button,[hidden],[aria-hidden="true"],[class*="spoiler" i],[style*="display:none" i],[style*="display: none" i]')) continue;
        const piece=text(n);
        if (piece) parts.push(piece);
      }
      const content=parts.join(' ');
      if (content) {
        const p=make('p','about-copy');
        let expanded=false;
        const expand=action('',()=>{expanded=!expanded;draw();},'expand-bio');
        function draw() {
          p.textContent=expanded || content.length<=330?content:content.slice(0,330).trimEnd()+'…';
          expand.textContent=expanded?t('Show less','Daralt'):t('Read more','Devamını oku');
          expand.setAttribute('aria-expanded',String(expanded));
        }
        draw();about.append(p);if (content.length>330) about.append(expand);
      } else about.append(linkToNative(t('View the custom profile on MAL','MAL’daki özel profili aç'),copy));
      section.append(about);
    }
    if (numbers.childElementCount) {
      const activity=make('div','contributions');
      activity.append(make('h2','',t('Community','Topluluk')),numbers);
      section.append(activity);
    }
    for (const kind of ['friends','badges']) {
      const entries=make('div',kind+'-row');
      const count=headings.get((base+kind).toLowerCase());
      const people=kind==='friends';
      if (people) {
        if (count) meta.append(anchor(base+kind,t(count+' friends',count+' arkadaş')));
        for (const friend of left.querySelectorAll('.user-friends a[href]')) {
          const name=safePath(friend).match(/^\/profile\/([A-Za-z0-9_-]+)\/?$/)?.[1];
          if (!name || entries.childElementCount>=24) continue;
          const a=anchor('/profile/'+name,'','friend-link');
          const portrait=make('i','',name.slice(0,1).toUpperCase());
          const images=picture(friend);
          if (images.length) portrait.append(poster({images}));
          a.title=name;a.append(portrait,make('span','',name));entries.append(a);
        }
      } else {
        for (const node of left.querySelectorAll('.user-badges .user-badge')) {
          const images=picture(node);
          const label=str(node.title) || text(node);
          if (!images.length || entries.childElementCount>=24) continue;
          const img=poster({images});img.alt=img.title=label;img.classList.add('badge-art');entries.append(img);
        }
      }
      if (!entries.childElementCount && !count) continue;
      const heading=make('div','section-head'),group=make('div','social-group');
      heading.append(make('h2','',people?t('Friends','Arkadaşlar'):t('Badges','Rozetler')),
        anchor(base+kind,t('View all','Tümü')+(count?' · '+count:''),'profile-all'));
      group.append(heading,entries);section.append(group);
    }
    if (meta.childElementCount) bio.insertBefore(meta,links);
    if (section.childElementCount) {
      links.append(action(t('More','Daha fazla'),()=>{
        section.scrollIntoView({block:'start',behavior:motionEnabled('effects')?'smooth':'instant'});
        section.focus({preventScroll:true});
      },'jump-details'));
      section.tabIndex=-1;
    }
    return section;
  }

  function openPortal(reader) {
    app.classList.add('profile-view');
    app.append(toast);
    if (explore) app.classList.add('anime-view');
    if (home) app.classList.add('home-view');
    const caption=reading?t('Community','Topluluk'):catalog?t('Discover','Keşfet'):anime?t('Anime details','Anime ayrıntıları'):home?t('MyAnimeList home','MyAnimeList ana sayfası'):t('MyAnimeList profile','MyAnimeList profili');
    app.setAttribute('aria-label',caption);
    const head=make('div','profile-head');
    const logo=anchor('/','','portal-brand');
    logo.setAttribute('aria-label',t('MAL Poster Gallery home','MAL Poster Gallery ana sayfası'));
    logo.innerHTML='<strong>'+icon('logo')+'<span>MAL Poster Gallery</span></strong>';
    const browse=make('div','portal-nav');
    const menu=action('',()=>panel(browse.classList.contains('open')?null:browse));
    menu.id='portal-menu';menu.innerHTML=icon('menu');
    menu.setAttribute('aria-label',t('Navigation','Gezinme'));
    browse.id='portal-links';menu.setAttribute('aria-controls',browse.id);
    browse.setAttribute('role','navigation');
    if (!home) browse.append(anchor('/',t('Home','Ana sayfa')));
    browse.append(anchor('/anime/season',t('Season','Sezon')),anchor('/topanime.php',t('Top anime','En iyi animeler')));
    browse.append(anchor('/forum/',t('Forums','Forumlar')),anchor('/reviews.php',t('Reviews','İncelemeler')));
    if (reader) {
      const mine=anchor('/animelist/'+reader,t('My list','Listem'));
      mine.className='my-list';browse.append(mine);
    }
    const searchLabel=t('Search MAL (/)','MAL’da ara (/)');
    const original=explore?t('Original page','Orijinal sayfa'):home?t('Original home','Orijinal sayfa'):t('Original profile','Orijinal profil');
    const native=action(original,()=>{requested=false;syncVisibility();});
    native.id='profile-native';native.insertAdjacentHTML('beforeend',icon('out'));
    const actions=make('div','portal-tools');
    actions.innerHTML=button('portal-find','search',searchLabel)+button('customize','filters',t('Customize','Özelleştir'));
    const accountLink=reader?anchor('/profile/'+reader,reader,'user-link'):anchor('/login.php',t('Log in','Giriş yap'),'user-link');
    accountLink.title=accountLink.textContent;
    const accountShortcut=accountLink.cloneNode(true);
    accountShortcut.className='mobile-profile';browse.append(accountShortcut);
    actions.append(accountLink,native);head.append(logo,menu,browse,actions);
    $('header').replaceChildren(head);
    const page=make('div','profile-page');
    scroller.replaceChildren(page);
    const find=make('form','portal-search');
    find.hidden=true;
    const field=make('input','');field.type='search';field.autocomplete='off';field.required=true;
    field.placeholder=t('Search MyAnimeList','MyAnimeList’te ara');
    field.setAttribute('aria-label',field.placeholder);
    const scope=make('select','');
    scope.setAttribute('aria-label',t('Search in','Arama alanı'));
    for (const [val,label] of [['all',t('All','Tümü')],['anime','Anime'],['manga','Manga'],['profile',t('MAL username','MAL kullanıcı adı')]]) {
      const opt=make('option','',label);opt.value=val;scope.append(opt);
    }
    scope.value='anime';
    const lookup=latestSearch();
    const filters=anchor('/anime.php',t('Anime search & filters →','Anime arama ve filtreler →'),'finder-jump');
    const submit=make('button','warm',t('Search','Ara'));
    const results=make('div','instant-results');
    const source=new Map();
    find.append(scope,field,submit,results,filters);$('header').append(find);
    const searchButton=$('#portal-find'),settingsButton=$('#customize');
    const prefs=make('aside','portal-prefs');
    prefs.hidden=true;
    const title=t('Customize','Özelleştir');
    prefs.setAttribute('aria-label',title);
    const top=make('div','section-head');
    top.innerHTML='<h2>'+title+'</h2>'+button('prefs-close','close',t('Close','Kapat'));
    prefs.append(top);$('header').append(prefs);
    settingsButton.append(make('span','',title));
    function panel(which,focus=false) {
      browse.classList.toggle('open',which===browse);
      menu.setAttribute('aria-expanded',String(which===browse));
      find.hidden=which!==find;prefs.hidden=which!==prefs;
      if(prefs.hidden)look.collapse();
      searchButton.setAttribute('aria-expanded',String(!find.hidden));
      settingsButton.setAttribute('aria-expanded',String(!prefs.hidden));
      if (!find.hidden) {field.focus();suggestions();} else lookup.cancel();
      if (!prefs.hidden) {prefs.scrollTop=0;$('#prefs-close').focus();}
      if (focus) focus.focus();
    }
    panel(null);
    searchButton.onclick=()=>panel(find.hidden?find:null);
    settingsButton.onclick=()=>panel(prefs.hidden?prefs:null);
    $('#prefs-close').onclick=()=>panel(null,settingsButton);
    app.addEventListener('pointerdown',e=>{if (!e.target.closest('header')) panel(null);});
    find.onsubmit=e=>{
      e.preventDefault();
      const query=field.value.trim();
      if (!query) return;
      if (scope.value==='profile') {
        if (!/^[a-z0-9_-]{1,64}$/i.test(query)) {
          field.setCustomValidity(t('Enter a MAL username.','MAL kullanıcı adını gir.'));field.reportValidity();return;
        }
        location.assign('/profile/'+query);return;
      }
      if (scope.value==='anime') {location.assign(animeSearchLink(query));return;}
      const path=scope.value==='all'?'/search/all':'/'+scope.value+'.php';
      location.assign(path+'?q='+encodeURIComponent(query));
    };
    function suggestions() {
      lookup.cancel();field.setCustomValidity('');results.replaceChildren();
      const value=field.value.trim(),q=fold(value);
      filters.href=animeSearchLink(value);filters.hidden=!['anime','all'].includes(scope.value);
      if (!q || scope.value==='profile' || find.hidden) return;
      const shown=new Map();
      for (const row of source.values()) {
        if (scope.value!=='all' && !row.url.startsWith('/'+scope.value+'/')) continue;
        if (!(row.search || fold(row.title)).includes(q)) continue;
        shown.set(row.url,row);if (shown.size===6) break;
      }
      function draw(rows) {
        results.replaceChildren();
        for (const row of rows) {
          const a=anchor(row.url,'','quick-match'),caption=make('span','');
          caption.append(make('b','',row.title));
          const info=[row.mal?'★ '+Number(row.mal).toFixed(2):'',row.type||row.group,row.year||''].filter(Boolean).join(' · ');
          if (info) caption.append(make('small','',info));
          a.append(poster(row),caption);results.append(a);
        }
      }
      draw(shown.values());
      if (scope.value!=='anime' || value.length<2 || app.hidden) return;
      lookup.run(240,'/search/prefix.json?type=anime&keyword='+encodeURIComponent(value),'json',data=>{
        if (find.hidden || app.hidden) return;
        const rows=new Map(shown);
        for (const row of prefixRows(data)) rows.set(row.url,row);
        draw([...rows.values()].slice(0,8));
        if (!rows.size) results.append(make('small','',t('No suggestions. Try a full search.','Öneri yok. Tam aramayı dene.')));
      },()=>{if (!shown.size) results.append(make('small','',t('Suggestions unavailable. Press Enter to search.','Önerilere ulaşılamadı. Aramak için Enter’a bas.')));});
    }
    scope.onchange=suggestions;
    field.oninput=e=>{if (!e.isComposing) suggestions();};
    field.oncompositionend=suggestions;
    field.onkeydown=e=>{
      if (e.key==='ArrowDown' && results.querySelector('a')) {e.preventDefault();results.querySelector('a').focus();}
    };
    results.onkeydown=e=>{
      if (!['ArrowDown','ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      (e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling||field)?.focus();
    };
    const refreshMotion=()=>{
      app.classList.toggle('still',!motionEnabled('effects'));scheduleSky();
    };
    reduceMotion.addEventListener('change',refreshMotion);
    window.addEventListener('resize',scheduleSky);
    document.addEventListener('visibilitychange',scheduleSky);
    window.addEventListener('hashchange',()=>{requested=false;syncVisibility();});
    window.addEventListener('pagehide',()=>portal?.hide());
    window.addEventListener('pageshow',()=>{if(!app.hidden)portal?.show();});
    window.addEventListener('keydown',e=>{
      if (app.hidden || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || root.querySelector('dialog[open]')) return;
      if (e.key==='Escape') {
        e.preventDefault();
        if (previews.escape() || portal?.escape?.()) return;
        if (browse.classList.contains('open')) panel(null,menu);
        else if (!find.hidden || !prefs.hidden) panel(null,find.hidden?settingsButton:searchButton);
        else if (app.querySelector('.duet-results:not([hidden])')) app.querySelector('.duet-results button').click();
        else native.click();
      } else if (e.key==='/' && !root.activeElement?.matches('input,select,textarea')) {
        e.preventDefault();panel(find);
      }
    });
    $('#resume').lastChild.textContent=reading?t(' Reading view',' Okuma görünümü'):catalog?t(' Poster view',' Afiş görünümü'):anime?t(' Anime details',' Anime ayrıntıları'):home?t(' Poster home',' Afişli ana sayfa'):t(' Poster profile',' Afişli profil');
    $('#resume').onclick=()=>{requested=true;syncVisibility();};
    const index=rows=>{for (const r of rows) source.set(r.url,r);};
    return {page,prefs,index,reindex:rows=>{source.clear();index(rows);suggestions();},refreshMotion};
  }
  function showPortal(ctx) {
    requested=!nativeFirst;
    attachGallery();ctx.refreshMotion();
    if (explore && !finderRoute) rememberSpot(ctx.page);
  }
  function homeContent() {
    const content=document.querySelector('#content');
    if (!content || location.hash || location.search) return null;
    const widgets=key=>[...content.querySelectorAll('.widget-container > .widget.'+key)];
    const rows=(key,selector)=>{
      const found=new Map();
      for (const block of widgets(key)) for (const li of block.querySelectorAll(selector)) {
        const a=li.querySelector('a[href*="/anime/"]');
        const row=entry(a,'anime');
        if (!row || found.has(row.id)) continue;
        if (!row.images.length) row.images=picture(li.querySelector('img') || li.querySelector('[data-bg]'),'anime');
        const raw=text(li.querySelector('.data'));
        row.mal=Number(raw.match(/scored\s+(\d+(?:\.\d+)?)/i)?.[1])||0;
        row.episodes=Number(raw.match(/(\d+)\s+eps?/i)?.[1])||0;
        row.type=raw.match(/\b(TV Special|TV|ONA|Movie|Special|OVA|Music),/i)?.[1] || '';
        if (key==='latest_episode_video') row.sub=text(li.querySelector('a[href*="/episode/"]')).replace(/^Episode /,t('Episode ','Bölüm '));
        row.original=row.title;row.eng='';row.format=row.type;row.year=0;row.members=0;row.genres=[];row.rawGenres=[];
        found.set(row.id,row);
      }
      return [...found.values()];
    };
    const seasonal=widgets('seasonal')[0];
    const seasonTitle=text(seasonal?.querySelector('.widget-header h2')).match(/\b(Winter|Spring|Summer|Fall)\s+(\d{4})/i);
    const names={Winter:'Kış',Spring:'İlkbahar',Summer:'Yaz',Fall:'Sonbahar'};
    const season=seasonTitle?(tr?seasonTitle[2]+' '+names[seasonTitle[1]]:seasonTitle[0]):t('This season','Bu sezon');
    const channels={
      airing:{label:t('Top airing','Yayındaki en iyiler'),url:'/topanime.php?type=airing',rows:rows('airing_ranking','.ranking-unit')},
      season:{label:season,url:'/anime/season',rows:rows('seasonal','li.btn-anime')},
      upcoming:{label:t('Upcoming','Yakında'),url:'/topanime.php?type=upcoming',rows:rows('upcoming_ranking','.ranking-unit')},
      popular:{label:t('Most popular','En popüler'),url:'/topanime.php?type=bypopularity',rows:rows('popular_ranking','.ranking-unit')},
      episodes:{label:t('Latest episodes','Yeni bölümler'),url:'/watch/episode',rows:rows('latest_episode_video','li.btn-anime')}
    };
    const stories=[];
    for (const key of ['news','featured']) for (const block of widgets(key)) {
      for (const li of block.querySelectorAll('.news-unit')) {
        const a=li.querySelector('.title a'),path=safePath(a);
        if (!/^\/(?:news|featured)\/\d+(?:\/|$)/.test(path) || !text(a)) continue;
        stories.push({url:path,title:text(a),images:picture(li.querySelector('img')),sub:key==='news'?t('News','Haber'):t('Feature','Yazı')});
      }
    }
    if (!Object.values(channels).some(c=>c.rows.length) && !stories.length &&
        !(content.querySelector('.widget-container') && document.querySelector('#topSearchText') && account())) return null;
    return {channels,stories,content};
  }
  function stripControls(strip) {
    const arrows=make('div','strip-controls');
    const prev=action('',()=>move(-1)),next=action('',()=>move(1));
    prev.innerHTML=icon('left');next.innerHTML=icon('right');
    prev.setAttribute('aria-label',t('Previous','Önceki'));next.setAttribute('aria-label',t('Next','Sonraki'));
    function move(dir) {
      const card=strip.firstElementChild;
      if (!card) return;
      const step=(strip.children[1]?.offsetLeft-card.offsetLeft) || card.offsetWidth;
      strip.scrollBy({left:dir*step*Math.max(1,Math.floor((strip.clientWidth+5)/step)),
        behavior:motionEnabled('effects')?'smooth':'instant'});
    }
    function sync() {
      prev.disabled=strip.scrollLeft<=1;
      next.disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-1;
      arrows.hidden=prev.disabled && next.disabled;
    }
    strip.addEventListener('scroll',sync,{passive:true});
    new ResizeObserver(sync).observe(strip);
    arrows.append(prev,next);requestAnimationFrame(sync);return arrows;
  }
  function channelRail(c,key) {
    const section=make('section','home-rail');
    section.dataset.section=key;
    const head=make('div','section-head'),strip=make('div','home-strip');
    head.append(make('h2','',c.label));
    if (c.url) head.append(anchor(c.url,t('View all','Tümü'),'profile-all'));
    head.append(stripControls(strip));
    for (const [i,r] of c.rows.slice(0,32).entries()) {
      const a=anchor(r.url,'','shelf-link'),face=make('div','cover-face');
      if (r.images.length) face.append(poster(r));
      else face.classList.add('missing');
      if (['airing','upcoming','popular'].includes(key)) face.append(make('span','rank-number',String(i+1).padStart(2,'0')));
      if (r.mal) face.append(ratingStyle(make('small','rating-tag','★ '+r.mal.toFixed(2)),r.mal));
      if (r.watched && r.episodes) {
        const bar=make('i','rail-progress');bar.style.width=Math.min(100,r.watched/r.episodes*100)+'%';face.append(bar);
      }
      a.title=r.title;
      a.append(face,make('b','',r.title));if (r.sub) a.append(make('small','',r.sub));
      strip.append(a);
    }
    section.append(head,strip);return section;
  }
  function spotlight(channels) {
    const stage=make('section','spotlight'),info=make('div','spot-copy');
    const sources=make('div','spot-sources'),title=make('h1','spot-title'),facts=make('p','spot-facts');
    const gallery=make('div','spot-frames');
    const line=make('div','spot-actions'),go=anchor('',t('View on MAL','MAL’da aç'),'warm');
    const prev=action('',()=>step(-1)),next=action('',()=>step(1)),count=make('span','spot-index');
    const shuffle=action('',()=>step(1+Math.floor(Math.random()*(current().length-1))),'spin-spot');
    go.insertAdjacentHTML('beforeend',icon('out'));
    prev.id='spot-prev';next.id='spot-next';
    for (const [btn,key,label] of [[prev,'left',t('Previous pick','Önceki öneri')],[next,'right',t('Next pick','Sonraki öneri')],[shuffle,'random',t('Random pick','Rastgele seç')]]) {
      btn.innerHTML=icon(key);btn.title=label;btn.setAttribute('aria-label',label);
    }
    const heart=action('',()=>toggleFavorite(current()[index]),'spot-heart');
    heart.innerHTML=icon('heart');heart.id='spot-heart';
    line.append(go,prev,count,next,shuffle,heart);
    const readout=make('div','spot-readout');readout.setAttribute('aria-live','polite');readout.append(title,facts);
    info.append(sources,readout,line);stage.append(gallery,info);
    let key='',index=0,drag=null,locked=false;
    const current=()=>channels[key]?.rows || [];
    function select(k) {key=k;index=0;locked=true;draw();}
    function step(dir) {
      const size=current().length;if (size<2) return;
      index=(index+dir+size)%size;locked=true;draw();
    }
    function draw() {
      const rows=current(),r=rows[index];
      if (!r) {
        stage.hidden=true;gallery.replaceChildren();
        title.textContent=title.title=facts.textContent=count.textContent=heart.title='';
        go.removeAttribute('href');delete heart.dataset.favorite;
        heart.removeAttribute('aria-label');heart.removeAttribute('aria-pressed');
        return;
      }
      stage.hidden=false;
      for (const b of sources.children) b.setAttribute('aria-pressed',String(b.dataset.source===key));
      title.textContent=r.title;title.title=r.title;
      title.classList.toggle('long-name',r.title.length>33);
      const episodes=r.status===1 && (!r.episodes || r.watched<r.episodes)?
        t('Next episode ','Sıradaki bölüm ')+(r.watched+1)+(r.episodes?' / '+r.episodes:''):
        r.episodes?t(r.episodes+' episodes',r.episodes+' bölüm'):'';
      facts.textContent=[r.mal?'★ '+r.mal.toFixed(2):'',r.type,episodes,r.year,...(r.genres||[]).slice(0,2)].filter(Boolean).join('   ·   ') || channels[key].label;
      go.href=location.origin+r.url;markHeart(heart,r);
      count.textContent=(index+1)+' / '+rows.length;
      prev.hidden=next.hidden=shuffle.hidden=count.hidden=rows.length<=1;
      // Keep decoded images across steps. Animate between measured positions
      // so the same poster can cross from a side panel into the spotlight.
      const moving=stage.isConnected && motionEnabled('effects');
      const old=new Map([...gallery.children].map(el=>[el.dataset.work,{
        art:el.firstElementChild,box:moving?el.getBoundingClientRect():null
      }]));
      const fragment=document.createDocumentFragment();
      const isFan=app.dataset.layout==='reel';
      // A single show in progress still has neighboring posters. Each
      // neighbor switches to its own source without changing watch history.
      const frames=rows.length<7?rows.map((row,i)=>({row,source:key,at:i})):null;
      const need=isFan?7:3;
      if (frames && frames.length<need) for (const source of ['planned','airing','season','upcoming','popular']) {
        for (const [at,row] of (channels[source]?.rows || []).entries()) {
          if (frames.length>=need) break;
          if (!frames.some(f=>f.row.id===row.id)) frames.push({row,source,at});
        }
        if (frames.length>=need) break;
      }
      const len=frames?Math.min(frames.length,need):need;
      const start=isFan?-Math.floor((len-1)/2):0;
      for(let d=start;d<start+len;d++) {
        const nth=(index+d+rows.length)%rows.length;
        const {row:item,source,at}=frames?frames[(index+d+frames.length)%frames.length]:{row:rows[nth],source:key,at:nth};
        const cover=d===0?anchor(item.url,'','blade lead'):action('',()=>{
          key=source;index=at;locked=true;draw();
        },'blade');
        cover.setAttribute('aria-label',item.title);cover.title=item.title;cover.tabIndex=-1;
        cover.style.setProperty('--i',d);cover.style.setProperty('--level',Math.abs(d));
        cover.dataset.work=item.url;
        const before=old.get(item.url);
        const inner=before?.art || make('span','blade-art');
        if (!before) {
          if (item.images.length) inner.append(poster(item,d===0));
          else inner.append(make('b','',item.title));
        }
        cover.append(inner);fragment.append(cover);
      }
      gallery.replaceChildren(fragment);
      if (moving) {
        const frameBoxes=[...gallery.children].map(c=>[c,c.getBoundingClientRect()]);
        for (const [el,box] of frameBoxes) {
          const from=old.get(el.dataset.work)?.box;
          const dx=from?from.x+from.width/2-box.x-box.width/2:0;
          const slide=from?.width && box.width && Math.abs(dx)<gallery.clientWidth*.74;
          if (slide && Math.abs(dx)<1 && Math.abs(from.width-box.width)<1) continue;
          const x=slide?dx:34, z=slide?Math.min(1.25,Math.max(.78,from.width/box.width)):.96;
          el.animate([{translate:x+'px 0',scale:String(z),opacity:slide?1:.15},{translate:'0 0',scale:'1',opacity:1}],
            {duration:slide?445:300,easing:'cubic-bezier(.19,.8,.25,1)'});
        }
        for (const active of readout.getAnimations()) active.cancel();
        readout.animate([{opacity:.58,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:290,easing:'ease-out'});
      }
    }
    function refresh() {
      const modes=['watching','planned','airing','season','upcoming','popular','episodes','saved'].filter(k=>channels[k]?.rows.length);
      if (!modes.includes(key) || !locked) key=modes[0] || '';
      if (index>=current().length) index=0;
      sources.replaceChildren();
      for (const k of modes) {
        const b=action(channels[k].label,()=>select(k));b.dataset.source=k;sources.append(b);
      }
      draw();
    }
    stage.addEventListener('keydown',e=>{
      if (e.key==='ArrowLeft' || e.key==='ArrowRight') {e.preventDefault();step(e.key==='ArrowRight'?1:-1);}
    });
    gallery.onpointerdown=e=>{
      if (!e.isPrimary || e.button || e.ctrlKey || e.metaKey) return;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,block:false,started:e.timeStamp};
    };
    gallery.ondragstart=e=>e.preventDefault();
    gallery.onpointermove=e=>{
      if (!drag || e.pointerId!==drag.id) return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if (!drag.block && Math.abs(dy)>Math.abs(dx)+8) {drag=null;return;}
      if (Math.abs(dx)<12 && !drag.block) return;
      if (!drag.block) gallery.setPointerCapture(e.pointerId);
      drag.block=true;
      if (motionEnabled('effects')) gallery.style.setProperty('--pull',Math.max(-55,Math.min(55,dx*.25))+'px');
    };
    gallery.onpointerup=e=>{
      if (drag?.id!==e.pointerId) return;
      const dx=e.clientX-drag.x;
      gallery.style.removeProperty('--pull');
      if (drag.block && Math.abs(dx)>32) {
        const distance=Math.abs(dx),speed=distance/Math.max(1,e.timeStamp-drag.started);
        const width=gallery.querySelector('.lead')?.offsetWidth || 240;
        const extra=app.dataset.layout==='reel' && speed>.8 && motionEnabled('effects')?1:0;
        const steps=Math.max(1,Math.min(4,current().length-1,Math.max(1,Math.round(distance/width))+extra));
        step(dx<0?steps:-steps);
      }
      drag=null;
    };
    gallery.onlostpointercapture=gallery.onpointercancel=()=>{drag=null;gallery.style.removeProperty('--pull');};
    refresh();
    return {stage,refresh,draw};
  }
  function tonight(watching,planned,rows) {
    const panel=make('section','tonight');
    const controls=make('div','night-controls'),buttons=make('div','profile-tabs');
    const pick=make('div','night-pick');pick.setAttribute('aria-live','polite');
    const reroll=action('',choose,'night-reroll');reroll.id='reroll';reroll.innerHTML=icon('random');
    reroll.title=t('Another pick','Başka bir seçim');reroll.setAttribute('aria-label',reroll.title);
    const ready=planned.filter(r=>r.airing!==3 && !seen(r));
    const source=[
      ['next',t('Continue','Devam et'),watching.filter(r=>!r.episodes || r.watched<r.episodes)],
      ['finish',t('1–3 left','Son 1–3'),watching.filter(r=>r.episodes>r.watched && r.episodes-r.watched<=3)],
      ['plan',t('From my plans','Planlarımdan'),ready],
      ['film',t('Movie','Film'),ready.filter(r=>r.format==='Movie')],
      ['short',t('Up to 13 eps','En çok 13 bölüm'),ready.filter(r=>r.format!=='Movie' && r.episodes && r.episodes<=13)]
    ].filter(([, ,list])=>list.length);
    if (!source.length) {panel.hidden=true;return panel;}
    const tastes=new Map();
    for (const r of rows) if (seen(r) && scoreOf(r)>=8) for (const genre of r.genres) tastes.set(genre,(tastes.get(genre)||0)+1);
    const affinity=r=>r.genres.reduce((best,g)=>Math.max(best,tastes.get(g)||0),0);
    let key,queue=[],previous;
    function choose() {
      const options=source.find(s=>s[0]===key)[2];
      if (!queue.length) {
        queue=options.map(r=>({r,w:Math.random()*(1+Math.log2(1+affinity(r))*.28)})).sort((a,b)=>b.w-a.w).map(x=>x.r);
        if (queue[0]===previous && queue.length>1) queue.push(queue.shift());
      }
      const r=previous=queue.shift();
      const link=anchor(r.url,'','night-link'),copy=make('span','');
      const left=r.episodes-r.watched;
      const genre=r.genres.find(g=>tastes.get(g)===affinity(r));
      const hint=r.status===1?[t('Next · Episode ','Sıradaki · Bölüm ')+(r.watched+1),left>0?t(left+' left',left+' kaldı'):'']:
        [r.type,r.episodes>1?t(r.episodes+' eps',r.episodes+' bölüm'):'',genre?t(genre+' · '+tastes.get(genre)+' rated 8+',genre+' · '+tastes.get(genre)+' yapıma 8+ verdin'):''];
      copy.append(make('b','',r.title),make('small','',hint.filter(Boolean).join(' · ')));
      link.append(poster(r),copy);
      if (pick.firstElementChild) pick.firstElementChild.replaceWith(link);else pick.append(link,reroll);
      reroll.hidden=options.length<2;
      if (motionEnabled('effects')) link.animate([{opacity:.5,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:290});
    }
    function switchTo(chosen) {
      key=chosen;queue=[];
      for (const btn of buttons.children) btn.setAttribute('aria-pressed',String(btn.dataset.pick===key));
      choose();
    }
    for (const [id,label] of source) {
      const btn=action(label,()=>switchTo(id));btn.dataset.pick=id;buttons.append(btn);
    }
    controls.append(make('h2','',t('What to watch tonight','Bu akşam ne izlesem?')),buttons);
    switchTo(watching.length===1 && ready.length?'plan':source[0][0]);panel.append(controls,pick);return panel;
  }
  // All requested tags are mandatory. Learn companion tags and format from
  // the local history once per selection, then score each incoming title once.
  function genreRanker(required,list,watched){
    const library=list?[...list.values()]:[],picks=new Map();
    const matches=tags=>required.every(g=>tags.includes(g));
    const rated=library.filter(r=>seen(r)&&scoreOf(r));
    const mean=(rated.reduce((n,r)=>n+r.score,0)+28)/(rated.length+4);
    const taste=new Map(),seeds=new Map();
    const extra=tags=>tags.filter(g=>!required.includes(g));
    const feature=(key,value,weight)=>{
      const stats=taste.get(key)||{sum:0,n:0};
      stats.sum+=value*weight;stats.n+=weight;taste.set(key,stats);
    };
    const affinity=k=>{
      const v=taste.get(k);
      return v?v.sum/(v.n+3):0;
    };
    const format=r=>r.format||r.group||'';
    for(const r of library){
      if(!seen(r)&&r.status!==4)continue;
      const hit=required.filter(g=>r.rawGenres.includes(g)).length;
      const favorite=favorites.has(r.id),rating=scoreOf(r);
      if(!favorite&&!rating&&r.status!==4)continue;
      const weight=hit===required.length?1:hit ? .5 : .16;
      const vote=r.status===4?-2:favorite?2:Math.max(-2,Math.min(2,rating-mean));
      if(format(r))feature('format:'+format(r),vote,weight);
      const tags=extra(r.rawGenres);
      for(const g of tags)feature(g,vote,weight);
      if(!hit||!tags.length||r.status===4||!(favorite||rating>=8&&rating>=mean))continue;
      const strength=(favorite?1.2:rating/10)*weight;
      const key=tags.slice().sort().join('|');
      if((seeds.get(key)?.strength||0)<strength)seeds.set(key,{tags,title:r.title,strength});
    }
    const related=new Map();
    function preference(tags){
      const key=tags.slice().sort().join('|');
      if(related.has(key))return related.get(key);
      let best=0,reason='';
      for(const seed of seeds.values()){
        const shared=tags.filter(tag=>seed.tags.includes(tag)).length;
        const match=2*shared/(tags.length+seed.tags.length)*seed.strength;
        if(match>best){best=match;reason=seed.title;}
      }
      const value=tags.reduce((s,g)=>s+affinity(g),0)/Math.sqrt(tags.length||1);
      const result={key,bonus:Math.max(-1.3,Math.min(1.15,value))+best*.95,reason:best>=.45?reason:''};
      related.set(key,result);return result;
    }
    function add(candidate){
      if(picks.has(candidate.id))return;
      const local=list?.get(candidate.id);
      if(seen(local)!==watched)return;
      // Use the catalog's verified tags if list columns are missing.
      const row=local&&candidate!==local?{...candidate,...local,rawGenres:candidate.rawGenres,
        mal:local.mal||candidate.mal,members:local.members||candidate.members}:candidate;
      if(!matches(row.rawGenres)||!watched&&(row.status===4||row.airing===3))return;
      const tags=extra(row.rawGenres),fit=preference(tags);
      const confidence=row.members?row.members/(row.members+12000):.7;
      // Popularity sets confidence, never a popularity bonus.
      const quality=row.mal?6.65+(row.mal-6.65)*confidence:5.5;
      let score=quality+(favorites.has(row.id) ? .95 : 0),why='';
      if(watched){
        if(scoreOf(row)){score+=(row.score-mean)*1.5;why=t('Your score ','Puanın ')+row.score+'/10';}
        if(row.status===4)score-=4;
      }else{
        score+=fit.bonus+.32*affinity('format:'+format(row));
        if(local?.status===6){score+=.28;why=t('On your plan list','Planlarında');}
        if(fit.reason)why=t('Like ','Benzeri · ')+fit.reason;
        if(favorites.has(row.id))why=t('In your favorites','Favorilerinde');
      }
      if(!why)why=[...tags,...required].slice(0,2).map(g=>tr?genreNames[g]||g:g).join(' · ');
      const family=fold((row.original||row.title).split(/[:：]|\s+(?:movie|film|ova|special|season|part)\b/i)[0]);
      picks.set(row.id,{row:{...row,sub:why},score,key:fit.key,reason:fit.reason,family});
    }
    for(const row of library)add(row);
    function ranked(){
      const sorted=[...picks.values()].sort((a,b)=>b.score-a.score||compare.score(a.row,b.row)||a.row.id-b.row.id);
      // Diversify only near-ties. Never bury a strong match behind the long tail.
      if(!watched){
        const groups=new Map(),reasons=new Map(),families=new Set();
        for(let i=0;i<Math.min(48,sorted.length);i++){
          if(i%16===0)families.clear();
          let at=i,best=-Infinity;
          for(let j=i;j<Math.min(sorted.length,i+48);j++){
            const p=sorted[j];
            const penalty=(families.has(p.family)?2.5:0)+Math.min(.55,(groups.get(p.key)||0)*.14+(reasons.get(p.reason)||0)*.11);
            if(p.score-penalty>best){best=p.score-penalty;at=j;}
          }
          const [p]=sorted.splice(at,1);sorted.splice(i,0,p);
          families.add(p.family);
          groups.set(p.key,(groups.get(p.key)||0)+1);
          if(p.reason)reasons.set(p.reason,(reasons.get(p.reason)||0)+1);
        }
      }
      return sorted.map(p=>p.row);
    }
    return {add,ranked,size:()=>picks.size};
  }

  function genreCatalog(html,genre,path,page){
    const temp=document.createElement('template');temp.innerHTML=html;
    const content=temp.content.querySelector('#content');
    if(!content||nativeGate(temp.content))throw Error('Unknown catalog');
    // MAL shows a moving range of page links. The last visible link isn't
    // necessarily the last page. Never follow arbitrary links from markup.
    let end=page;
    for(const link of content.querySelectorAll('.pagination a[href]')){
      const u=new URL(link.getAttribute('href'),location.origin+path);
      const n=u.searchParams.get('page');
      if(u.origin!==location.origin||u.pathname!==path||!/^[1-9]\d{0,4}$/.test(n))continue;
      if(link.classList.contains('current')&&Number(n)!==page)throw Error('Unexpected catalog page');
      end=Math.max(end,+n);
    }
    const count=text(content.querySelector('.js-btn-sort-order.selected input[name="genre[]"] + p')).match(/\(([\d,]+)\)/);
    const total=count?Math.ceil(Number(count[1].replaceAll(',',''))/100):0;
    const rows=[],ids=new Set();
    for(const el of content.querySelectorAll('.seasonal-anime,.js-seasonal-anime')){
      const row=seasonCard(el);
      if(!row||ids.has(row.id)||!row.genres.includes(genre))continue;
      ids.add(row.id);
      if(/not yet aired|upcoming/i.test(text(el.querySelector('.info'))))continue;
      // Explicit plans can still include sequels. Skip obvious follow-ups in new discoveries.
      if(/\b(?:season|part|cour)\s*(?:[2-9]\d*|1\d+|II+|IV|V)\b|\b(?:\d+(?:nd|rd|th)\s+season|final season|II|III|IV)\b|(?:^|\s)[2-9]$/i.test(row.title))continue;
      row.rawGenres=row.genres;
      row.group=text(el.querySelector('.info .item')).split(',')[0].trim();
      delete row.search;
      rows.push(row);
    }
    if(!ids.size)throw Error('Missing genre labels');
    return {rows,signature:[...ids].join(','),more:end>page||total>page,total};
  }

  // A short-lived public catalog cache. No HTML, account, ratings from the
  // viewer, watch state or chosen combination is persisted. Storage is optional.
  function genreCache(){
    let pending;
    function database(){
      return pending ||= new Promise(resolve=>{
        const req=indexedDB.open('mpg-public-genres',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('pages');
        req.onerror=req.onblocked=()=>resolve(null);
        req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result);};
      });
    }
    async function access(key,data){
      try{
        const db=await database();
        if(!db)return;
        const store=db.transaction('pages',data?'readwrite':'readonly').objectStore('pages');
        if(data){store.put({...data,expires:Date.now()+12*3600000},key);return;}
        return await new Promise(resolve=>{
          const req=store.get(key);
          req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve();
        });
      }catch{ /* Private browsing or storage limit. */ }
    }
    async function read(key,genre){
      let timer;
      try{
        const page=await Promise.race([access(key),new Promise(resolve=>timer=setTimeout(resolve,600))]);
        if(!page||!Number.isFinite(page.expires)||page.expires<Date.now()||typeof page.more!=='boolean'||
          !Number.isSafeInteger(page.total)||typeof page.signature!=='string'||!Array.isArray(page.rows)||page.rows.length>100)return;
        // Site storage is untrusted. Rebuild links and allow only MAL cover URLs.
        const rows=page.rows.map(r=>{
          if(!Number.isSafeInteger(r.id)||r.id<=0||!str(r.title)||!Array.isArray(r.rawGenres)||
             !r.rawGenres.includes(genre)||!r.rawGenres.every(g=>str(g)))throw Error('Bad cache');
          const url='/anime/'+r.id;
          const base=animePath(str(r.base));
          return {id:r.id,url,kind:'anime',title:r.title,rawGenres:r.rawGenres,genres:r.rawGenres,
            base:base.startsWith(url+'/')&&base.split('/').length===4?base:'',
            images:covers(str(r.images?.[0])),group:str(r.group),mal:num(r.mal)<=10?num(r.mal):0,
            members:num(r.members),episodes:num(r.episodes),minutes:num(r.minutes),summary:str(r.summary),
            studio:str(r.studio),hasTrailer:r.hasTrailer===true};
        });
        return {...page,rows};
      }catch{return;}finally{clearTimeout(timer);}
    }
    return {read,write:access};
  }

  function genrePicks(){
    // Prefer smaller source catalogs for intersections. Coverage is identical:
    // a match must occur in every one of the selected genres.
    const ids={'Award Winning':46,Gourmet:47,Suspense:41,Horror:14,Sports:30,Mystery:7,'Avant Garde':5,
      'Slice of Life':36,Supernatural:37,Romance:22,Drama:8,'Sci-Fi':24,Adventure:2,Action:1,Fantasy:10,Comedy:4};
    const section=make('section','home-rail genre-picks'),head=make('div','genre-head');
    const title=make('h2','',t('Find by genre','Türe göre keşfet'));
    const filters=make('div','genre-filters'),chips=make('div','genre-chips'),select=make('select','');
    const clear=action(t('Clear','Temizle'),()=>{selected.clear();edit();},'genre-clear');
    const selected=new Set(),label=g=>tr?genreNames[g]||g:g;
    select.id='pick-genre';select.setAttribute('aria-label',title.textContent);
    const options=Object.keys(ids).sort((a,b)=>collator.compare(label(a),label(b)));
    function edit(){
      chips.replaceChildren();select.replaceChildren();
      const prompt=make('option','',selected.size?t('+ Add genre','+ Tür ekle'):t('Choose genre','Tür seç'));
      prompt.value='';select.append(prompt);
      for(const key of selected){
        const remove=action(label(key),()=>{selected.delete(key);edit();select.focus({preventScroll:true});});
        remove.setAttribute('aria-label',t('Remove ','Kaldır · ')+label(key));
        remove.append(make('span','','×'));chips.append(remove);
      }
      for(const key of options)if(!selected.has(key)){
        const option=make('option','',label(key));option.value=key;select.append(option);
      }
      clear.hidden=selected.size<2;select.hidden=selected.size===options.length;
      reset();
    }
    select.onchange=()=>{if(select.value){selected.add(select.value);edit();}};
    filters.append(chips,select,clear);
    const tabs=make('div','profile-tabs'),status=make('div','genre-status'),results=make('div','genre-results');
    const note=make('span','genre-note'),progress=make('span','genre-progress'),actions=make('div','genre-actions');
    note.setAttribute('role','status');
    const unseen=action(t('Unwatched','İzlemediklerim'),()=>change(false));
    const history=action(t('Watched','İzlediklerim'),()=>change(true));
    tabs.append(unseen,history);tabs.hidden=true;
    head.append(title,filters,tabs);section.append(head,status,results);
    const cache=genreCache(),catalogs=new Map();
    let list=null,watched=false,model,source,job,timer,offset=0,ranked=[],pending=false,paused=false,failed=false;
    let lastRequest=-1000;
    const retry=action(t('Retry','Yeniden dene'),()=>{failed=false;resume();},'genre-retry');
    const pause=action('',()=>{paused=!paused;paused?cancel():resume();report();},'genre-pause');
    const refresh=action(t('Update picks','Önerileri güncelle'),()=>{offset=0;display(true);},'genre-refresh');
    const more=action('',()=>{offset=offset+16>=ranked.length?0:offset+16;display(true);},'genre-more');
    const back=action(t('Previous','Önceki'),()=>{offset=Math.max(0,offset-16);display(true);},'genre-back');
    const position=make('span','genre-position');
    actions.append(retry,pause,refresh,back,position,more);
    function report(){
      const busy=source&&!source.done;
      const pages=busy?source.page-1:0;
      const count=model.size();
      const summary=watched?t('From your watch history','İzleme geçmişinden'):
        list?t('Based on your list and MAL scores','Listene ve MAL puanlarına göre'):t('Ranked by MAL score','MAL puanına göre');
      const none=t('No titles match all selected genres.','Seçili türlerin tümüne uyan anime yok.');
      const message=failed?t('Catalog interrupted','Tarama kesildi'):!count&&!busy?none:
        count?fmt.format(count)+t(' matches',' eşleşme')+' · '+summary:t('Checking MAL…','MAL taranıyor…');
      if(note.textContent!==message)note.textContent=message;
      progress.textContent=busy?t('Page ','Sayfa ')+pages+(source.total>=source.page?' / '+source.total:''):'';
      retry.hidden=!failed;pause.hidden=!busy||failed;
      pause.textContent=paused?t('Resume','Sürdür'):t('Pause','Duraklat');
      refresh.hidden=!pending;more.hidden=ranked.length<=16;
      back.hidden=!offset;position.hidden=more.hidden;
      position.textContent=(offset/16+1)+' / '+Math.ceil(ranked.length/16);
      more.textContent=offset+16<ranked.length?t('More picks','Daha fazla'):t('Top picks','İlk öneriler');
    }
    function display(force=false){
      // Do not move a poster while someone is reading, scrolling or using the keyboard.
      const strip=results.firstElementChild;
      if(!force&&strip&&(offset||strip.scrollLeft>1||strip.matches(':hover,:focus-within'))){
        pending=true;report();return;
      }
      // Keep paging through the same order as long as additional matches are arriving.
      if(!offset||!pending){pending=false;ranked=model.ranked();}
      if(offset>=ranked.length)offset=0;
      const batch=ranked.slice(offset,offset+16),key=batch.map(r=>r.id).join();
      if(key!==results.dataset.batch){
        results.dataset.batch=key;
        results.replaceChildren();actions.querySelector('.strip-controls')?.remove();
        if(batch.length){
          const caption=[...selected].map(label).join(' + ');
          const rail=channelRail({label:caption,rows:batch},'picks');
          const posters=rail.querySelector('.home-strip');
          posters.setAttribute('aria-label',caption);
          results.append(posters);actions.append(rail.querySelector('.strip-controls'));
        }
      }
      report();
    }
    function cancel(){
      clearTimeout(timer);job?.abort();job=null;
    }
    function resume(){
      if(!source||source.done||job||failed||paused||app.hidden||document.hidden||section.closest('.omitted'))return;
      const task=job=new AbortController(),current=source;
      const schedule=ms=>{timer=setTimeout(step,ms);};
      async function step(){
        if(job!==task)return;
        const {page,path,genre}=current;
        const key=path+(page>1?'?page='+page:'');
        try{
          let data=await cache.read(key,genre);
          if(job!==task)return;
          if(data&&current.signatures.has(data.signature))data=null;
          if(!data){
            const delay=lastRequest+1000-performance.now();
            if(delay>0){schedule(delay);return;}
            lastRequest=performance.now();
            const html=await requestMAL(key,task.signal,'text');
            if(job!==task)return;
            data=genreCatalog(html,genre,path,page);
            if(!current.signatures.has(data.signature))cache.write(key,data);
          }
          if(current.signatures.has(data.signature))throw Error('Repeated page');
          current.signatures.add(data.signature);
          const before=model.size();
          for(const row of data.rows){
            if(current.rows.has(row.id))continue;
            current.rows.set(row.id,row);model.add(row);
          }
          current.total=data.total||current.total;
          current.page++;current.done=!data.more&&current.page>current.total;
          if(before!==model.size()&&(!ranked.length||current.done||performance.now()-current.paint>1700)){
            current.paint=performance.now();display();
          }else if(current.done)display();else report();
          if(current.done)job=null;else schedule(25);
        }catch{
          if(job!==task)return;
          job=null;failed=true;display();
        }
      }
      schedule(240);
    }
    function reset(){
      cancel();failed=paused=pending=false;offset=0;ranked=[];source=null;
      results.replaceChildren();delete results.dataset.batch;
      actions.querySelector('.strip-controls')?.remove();
      status.replaceChildren();
      if(!selected.size)return;
      status.append(note,progress,actions);
      model=genreRanker([...selected],list,watched);
      if(!watched){
        const pool=Object.keys(ids).filter(g=>selected.has(g));
        const genre=pool.find(g=>catalogs.get(g)?.done)||pool.find(g=>catalogs.get(g)?.page>1)||pool[0];
        source=catalogs.get(genre)||{genre,path:'/anime/genre/'+ids[genre]+'/'+genre.replaceAll(' ','_'),
          page:1,total:0,done:false,paint:0,rows:new Map(),signatures:new Set()};
        catalogs.delete(genre);catalogs.set(genre,source);
        if(catalogs.size>2)catalogs.delete(catalogs.keys().next().value);
        for(const row of source.rows.values())model.add(row);
      }
      display(true);resume();
    }
    function change(value){
      watched=value;
      unseen.setAttribute('aria-pressed',String(!watched));history.setAttribute('aria-pressed',String(watched));
      reset();
    }
    document.addEventListener('visibilitychange',()=>document.hidden?cancel():resume());
    window.addEventListener('pagehide',cancel);
    window.addEventListener('pageshow',resume);
    edit();
    return {section,update(rows){list=rows;tabs.hidden=!list;change(!!list&&watched);},
      pause:cancel,resume};
  }

  function personalHome(reader,ctx,channels,spot,groups) {
    const library=make('section','personal-block'),saved=make('section','local-shelf');
    const pending=make('div','list-note');
    const picks=genrePicks();
    if(reader){
      library.append(picks.section);groups.set('library',library);
    }else ctx.page.append(picks.section);
    groups.set('saved',saved);
    const layout=configurePortal(ctx,groups,spot);
    const empty=make('section','home-fallback');
    empty.append(make('p','',t('No shelves to show. Try another section in Customize or open MyAnimeList.',
      'Gösterilecek raf yok. Özelleştir’den başka bir bölüm seçebilir veya MyAnimeList’i açabilirsin.')),
      action(t('Original home','Orijinal ana sayfa'),()=>$('#profile-native').click(),'warm'));
    ctx.page.append(empty);
    function refreshEmpty() {
      empty.hidden=!spot.stage.hidden || [...groups.values()].some(el=>!el.classList.contains('omitted') && el.querySelector('a,.list-note'));
    }
    refreshEmpty();
    let userTask=null,loaded=false,readingShelf=false;
    function sync() {
      ctx.reindex(Object.values(channels).flatMap(c=>c.rows));
      spot.refresh();refreshEmpty();
    }
    function clear() {
      userTask?.abort();userTask=null;loaded=false;
      if(reader){picks.update(null);library.replaceChildren(picks.section);}
      delete channels.watching;delete channels.planned;
      $('.portal-search input').value='';sync();
    }
    async function load() {
      if (!reader || loaded || userTask || app.hidden || setting('autoList')==='off') return;
      const job=userTask=new AbortController();
      pending.textContent=t('Reading your watchlist…','İzleme listen yükleniyor…');library.replaceChildren(pending,picks.section);refreshEmpty();
      try {
        const list=await readPeer(reader,job.signal,true);
        if (job!==userTask) return;
        const rows=[...list.values()];
        const watching=rows.filter(r=>r.status===1).sort(compare.recent),planned=rows.filter(r=>r.status===6).sort(compare.score);
        for (const r of watching) r.sub=t('Episode ','Bölüm ')+r.watched+(r.episodes?' / '+r.episodes:'');
        const base='/animelist/'+reader+'?status=';
        channels.watching={label:t('Watching','İzleniyor'),url:base+'1',rows:watching};
        channels.planned={label:t('Planned','Planlandı'),url:base+'6',rows:planned};
        picks.update(list);
        library.replaceChildren(tonight(watching,planned,rows),picks.section);
        if (watching.length>1) library.append(channelRail(channels.watching,'watching'));
        else if (!watching.length && planned.length) library.append(channelRail(channels.planned,'planned'));
        loaded=true;sync();
      } catch {
        if (job!==userTask) return;
        pending.replaceChildren(make('span','',t('Your watchlist is unavailable.','İzleme listene ulaşılamıyor.')),
          action(t('Retry','Yeniden dene'),load,'profile-all'));
      } finally {if (job===userTask) userTask=null;}
    }
    function updateShelf() {
      const rows=[...favorites.values()].sort(compare.saved);
      saved.replaceChildren();
      if (layout.hidden.has('saved')) delete channels.saved;
      else {
        channels.saved={label:t('Local favorites','Yerel favoriler'),rows};
        saved.append(rows.length?channelRail(channels.saved,'saved'):make('p','list-note',t('Use the heart on a poster to save it here.','Buraya eklemek için afişteki kalbe dokun.')));
      }
      sync();
    }
    ctx.changed=()=>{updateShelf();library.classList.contains('omitted')?picks.pause():picks.resume();};
    return {
      show(){
        if (!readingShelf) {readingShelf=true;loadFavorites();}
        picks.resume();load();
      },
      hide(){
        picks.pause();
        if (!loaded) {userTask?.abort();userTask=null;}
      },
      clear,shelf:updateShelf
    };
  }
  function homeCommunity(content,groups) {
    const recs=make('section','home-rail'),pairs=make('div','rec-feed'),seenPairs=new Set();
    for (const row of content.querySelectorAll('.widget-container > .widget.recommendations .borderClass tr')) {
      const pair=[...row.querySelectorAll('td')].slice(0,2).map(td=>entry(td.querySelector('a[href*="/anime/"]'),'anime'));
      if (pair.length!==2 || pair.some(r=>!r) || pair[0].id===pair[1].id) continue;
      const key=pair.map(r=>r.id).sort().join('-');
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      const line=make('div','rec-row');
      for (const [i,r] of pair.entries()) {
        const a=compactCover(r,'rec-cover');
        const copy=make('span','');
        copy.append(make('small','',i?t('Try','Bunu dene'):t('If you liked','Bunu sevdiysen')),make('b','',r.title));
        a.append(copy);line.append(a);
      }
      pairs.append(line);
      if (pairs.childElementCount===6) break;
    }
    if (pairs.childElementCount) {
      const head=make('div','section-head');
      head.append(make('h2','',t('From fellow fans','Anime hayranlarından')),
        anchor('/recommendations.php?s=recentrecs&t=anime',t('All recommendations','Tüm öneriler'),'profile-all'));
      recs.append(head,pairs);groups.set('recs',recs);
    }
    const forum=make('section','home-rail'),topics=make('div','topic-list');
    for (const a of content.querySelectorAll('.widget-container > .widget.anime_discussions .discussions_h3 a[href]')) {
      const url=malURL(a),id=url?.searchParams.get('topicid');
      if (!id || !/^\/forum\/?$/.test(url.pathname) || !/^\d+$/.test(id) || !text(a)) continue;
      const jump=anchor('/forum/?topicid='+id,text(a),'topic-link');jump.insertAdjacentHTML('beforeend',icon('out'));topics.append(jump);
    }
    if (topics.childElementCount) {
      const head=make('div','section-head');
      head.append(make('h2','',t('Recent discussions','Son tartışmalar')),anchor('/forum/',t('Open forum','Foruma git'),'profile-all'));
      forum.append(head,topics);groups.set('topics',forum);
    }
  }

  function mountHome() {
    const data=homeContent();
    if (!data) return;
    const reader=account(),ctx=openPortal(reader);
    const {channels,stories}=data;
    const spot=spotlight(channels);
    const stage=spot.stage;
    const groups=new Map();
    for (const key of ['season','airing','upcoming','popular','episodes']) {
      const c=channels[key];
      if (c.rows.length) {groups.set(key,channelRail(c,key));ctx.index(c.rows);}
    }
    if (stories.length) {
      const news=make('section','news-feed'),head=make('div','section-head'),list=make('div','story-list');
      head.append(make('h2','',t('Anime & manga news','Anime ve manga haberleri')),anchor('/news',t('View all','Tümü'),'profile-all'));
      for (const row of stories) {
        const a=compactCover(row,'recent-link'),copy=make('span','');
        copy.append(make('small','',row.sub),make('b','',row.title));a.append(copy);list.append(a);
      }
      news.append(list);const block=make('section','home-rail');block.append(head,news);block.dataset.section='news';groups.set('news',block);
    }
    homeCommunity(data.content,groups);
    ctx.page.append(stage);
    portal=personalHome(reader,ctx,channels,spot,groups);
    showPortal(ctx);
  }

  function configurePortal(ctx,sections,spot=null) {
    const {prefs,page}=ctx;
    const hint=make('p','pref-alert');
    hint.setAttribute('role','status');
    const save=(key,value)=>{
      if (!saveSetting(key,value)) hint.textContent=t('Changes only apply to this page.','Değişiklikler yalnızca bu sayfa için geçerli.');
    };
    const prefKey=reading?'readingLayout':catalog?'catalogLayout':anime?'animeLayout':home?'homeLayout':'profileLayout';
    const saved=decode(setting(prefKey)) || {};
    const sectionNames={
      cast:t('Characters & voices','Karakterler ve sesler'),similar:t('Similar anime','Benzer animeler'),related:t('Related entries','Bağlantılı eserler'),
      guide:t('Episode guide','Bölüm rehberi'),facts:t('Production','Yapım bilgileri'),
      season:t('Season','Sezon'),airing:t('Top airing','Yayındaki en iyiler'),upcoming:t('Upcoming','Yakında'),
      popular:t('Most popular','En popüler'),episodes:t('Latest episodes','Yeni bölümler'),news:t('News','Haberler'),
      favorites:t('MAL favorites','MAL favorileri'),updates:t('Recent activity','Son etkinlikler'),social:t('About & community','Tanıtım ve topluluk'),
      library:t('My watchlist','İzleme listem'),taste:t('Taste profile','Zevk profili'),topics:t('Discussions','Tartışmalar'),
      recs:t('Recommendations','Öneriler'),saved:t('Local favorites','Yerel favoriler')
    };
    const allowed=catalog?[]:anime?['cast','similar','related','guide','facts']:home?['library','season','airing','upcoming','popular','episodes','recs','news','topics','saved']:['favorites','updates','taste','social'];
    const hidden=new Set(Array.isArray(saved.hidden)?saved.hidden.filter(k=>allowed.includes(k)):['saved','topics']);
    const order=[...new Set([...(Array.isArray(saved.order)?saved.order:[]),...allowed].filter(k=>allowed.includes(k)))];
    const layouts={wide:t('Wide','Geniş'),compact:t('Compact','Yoğun'),reel:t('Reel','Makara')};
    const sizes={small:t('Small','Küçük'),medium:t('Medium','Orta'),large:t('Large','Büyük')};
    let mode=Object.hasOwn(layouts,saved.mode)?saved.mode:'wide';
    let size=Object.hasOwn(sizes,saved.size)?saved.size:'medium';
    const choices=(name,values,attr,onchange)=>{
      const section=make('div','pref-row'),group=make('div','pref-choices');
      for (const [key,title] of Object.entries(values)) {
        const btn=action(title,()=>{onchange(key);apply();});btn.dataset[attr]=key;group.append(btn);
      }
      section.append(make('span','',name),group);prefs.append(section);return group;
    };
    const layoutBtns=home?choices(t('Showcase','Vitrin'),layouts,'layoutChoice',key=>mode=key):null;
    const sizeBtns=choices(reading?t('Text size','Yazı boyutu'):t('Poster size','Afiş boyutu'),sizes,'sizeChoice',key=>size=key);
    function toggle(id,label,on,change) {
      const control=make('label','pref-row'),check=make('input','');
      check.type='checkbox';check.id=id;check.checked=on;check.onchange=()=>change(check.checked);
      control.append(make('span','',label),check);prefs.append(control);return check;
    }
    const title=make('div','pref-row');
    const list=make('div','order-list');
    const reset=action(t('Reset layout','Düzeni sıfırla'),()=>{
      order.splice(0,order.length,...allowed);hidden.clear();hidden.add('saved');hidden.add('topics');mode='wide';size='medium';
      apply();scroller.scrollTop=0;
    },'profile-all');
    reset.id='reset-portal';
    title.append(make('b','',t('Sections','Bölümler')),reset);
    if (sections.size) prefs.append(title,list);
    function arrange() {
      const valid=order.filter(k=>sections.has(k));
      list.replaceChildren();
      for (const [i,k] of valid.entries()) {
        const row=make('div','order-line');row.dataset.place=k;
        const label=make('label',''),check=make('input','');
        check.type='checkbox';check.checked=!hidden.has(k);
        check.onchange=()=>{
          if (check.checked) hidden.delete(k);else hidden.add(k);
          apply();list.querySelector('[data-place="'+k+'"] input')?.focus();
        };
        label.append(check,make('span','',sectionNames[k]));row.append(label);
        for (const dir of [-1,1]) {
          const other=valid[i+dir];
          const move=action('',()=>{
            if (!other) return;
            const a=order.indexOf(k),b=order.indexOf(other);
            [order[a],order[b]]=[order[b],order[a]];
            apply();
            const el=list.querySelector('[data-place="'+k+'"]');
            (el.querySelector('[data-move="'+move.dataset.move+'"]:enabled') || el.querySelector('input')).focus();
          });
          move.disabled=!other;move.dataset.move=dir<0?'up':'down';
          move.setAttribute('aria-label',sectionNames[k]+(dir<0?t(' · Move up',' · Yukarı taşı'):t(' · Move down',' · Aşağı taşı')));
          move.innerHTML=icon(dir<0?'left':'right');row.append(move);
        }
        list.append(row);
      }
    }
    function apply(persist=true) {
      if (app.dataset.layout!==mode) {app.dataset.layout=mode;spot?.draw();}
      app.dataset.covers=size;
      for (const btn of layoutBtns?.children || []) btn.setAttribute('aria-pressed',String(btn.dataset.layoutChoice===mode));
      for (const btn of sizeBtns.children) btn.setAttribute('aria-pressed',String(btn.dataset.sizeChoice===size));
      for (const key of order) {
        const el=sections.get(key);
        if (!el) continue;
        el.dataset.section=key;
        el.classList.toggle('omitted',hidden.has(key));
        page.append(el);
      }
      if (!home && $('.jump-details')) $('.jump-details').hidden=hidden.has('social');
      if (persist) {
        save(prefKey,JSON.stringify({order,hidden:[...hidden],mode,size}));
        ctx.changed?.(hidden);
      }
      arrange();
    }
    apply(false);
    prefs.append(make('h3','pref-sub',t('Experience','Deneyim')));
    if (home) toggle('auto-home',t('Open poster home by default','Afişli ana sayfayla başla'),setting('autoHome')!=='off',
      on=>save('autoHome',on?'on':'off'));
    if (reading) toggle('auto-reading',t('Use reading view','Okuma görünümünü kullan'),setting('autoReading')!=='off',
      on=>save('autoReading',on?'on':'off'));
    else if (catalog) toggle('auto-catalog',t('Poster view for charts and cast','Sıralama ve kadroda afiş görünümü'),setting('autoCatalog')!=='off',
      on=>save('autoCatalog',on?'on':'off'));
    else if (anime) toggle('auto-anime',t('Open anime in poster view','Animeleri afiş görünümünde aç'),setting('autoAnime')!=='off',
      on=>save('autoAnime',on?'on':'off'));
    else toggle('auto-compare',t('Compare profiles automatically','Profilleri otomatik karşılaştır'),setting('autoCompare')!=='off',on=>{
      save('autoCompare',on?'on':'off');
      if (profile && !ctx.self) {if (on) portal?.show();else portal?.clear?.();}
    });
    if (home || ctx.self) toggle('auto-list',t('Use my MAL watchlist','MAL izleme listemi kullan'),setting('autoList')!=='off',on=>{
      save('autoList',on?'on':'off');
      if (on) portal?.show();else portal?.clear?.();
    });
    const motion=(name,on)=>{
      preferences[name]=on?(reduceMotion.matches?'allow':'on'):'off';
      save(motionKeys[name].slice(4),preferences[name]);ctx.refreshMotion();
    };
    const effects=toggle('portal-effects',t('Motion effects','Hareket efektleri'),motionEnabled('effects'),on=>motion('effects',on));
    reduceMotion.addEventListener('change',()=>{effects.checked=motionEnabled('effects');});
    prefs.firstElementChild.after(look.menu('portal-runes',on=>motion('runes',on)));
    const lang=make('label','pref-row'),select=make('select','');
    for(const [key,label] of [['en','English'],['tr','Türkçe']]) {
      const option=make('option','',label);option.value=key;option.selected=key===host.lang;select.append(option);
    }
    select.onchange=()=>{
      try {localStorage.setItem(languageKey,select.value);location.reload();}
      catch {hint.textContent=t('Language setting could not be saved.','Dil ayarı kaydedilemedi.');}
    };
    lang.append(make('span','',t('Language','Dil')),select);
    const version=make('small','pref-version','MAL Poster Gallery · 3.4.1');
    version.append(feedbackLink());prefs.append(lang,hint,version);
    return {apply,hidden};
  }

  function tasteMap(blocks) {
    const section=make('section','taste-map');
    const heading=make('div','section-head');
    const label=make('h2','',t('Anime taste','Anime zevki'));
    const body=make('div','taste-content');
    heading.append(label);section.append(heading,body);
    let job=null,ready=false,comparing=false;
    function prompt(error=false) {
      const btn=action(error?t('Try again','Tekrar dene'):t('Explore genres and ratings','Türleri ve puanları keşfet'),load,'profile-all');
      const message=error?t('The complete list isn’t available.','Listenin tamamına ulaşılamıyor.'):t('Based on watched anime.','İzlenen animelere göre.');
      body.replaceChildren(make('span','',message),btn);
    }
    function hide() {
      if (!job) return;
      job.abort();job=null;
      if (!ready) prompt();
    }
    function reading() {
      body.replaceChildren(make('span','',t('Reading the anime list…','Anime listesi okunuyor…')));
    }
    function waiting(on) {
      if (comparing===on) return;
      comparing=on;
      if (ready) return;
      if (on) {hide();reading();} else prompt();
    }
    async function load() {
      if (job || ready || comparing || app.hidden) return;
      const task=job=new AbortController();
      reading();
      try {
        const rows=await readPeer(owner,task.signal,true);
        if (task!==job) return;
        if (blocks.total!=null && blocks.total!==rows.size) throw new Error('Incomplete list');
        draw(rows);
      } catch {
        if (task===job) {job=null;prompt(true);}
      }
    }
    function draw(rows) {
      if (ready) return;
      hide();ready=true;
      const watched=[...rows.values()].filter(seen).sort(compare.personal);
      const scored=watched.filter(scoreOf),genres=new Map(),scores=Array.from({length:10},()=>[]);
      for (const r of watched) {
        for (const genre of r.genres) {
          if (!genres.has(genre)) genres.set(genre,[]);
          genres.get(genre).push(r);
        }
        if (scoreOf(r)) scores[r.score-1].push(r);
      }
      const top=[...genres.entries()].sort((a,b)=>b[1].length-a[1].length || collator.compare(a[0],b[0])).slice(0,6);
      const count=make('small','',fmt.format(watched.length)+t(' watched',' izlendi')+' · '+fmt.format(scored.length)+t(' rated',' puanlandı'));
      heading.replaceChildren(label,count);
      const tags=make('div','taste-tags'),chart=make('div','score-chart'),examples=make('div','taste-samples');
      function inspect(btn,name,titles) {
        const active=btn.getAttribute('aria-pressed')==='true';
        for (const b of section.querySelectorAll('button[aria-pressed]')) b.setAttribute('aria-pressed','false');
        examples.replaceChildren();
        if (active) return;
        btn.setAttribute('aria-pressed','true');
        const head=make('div','section-head'),list=make('div','duet-list');
        const close=action(t('Close','Kapat'),()=>{inspect(btn,name,titles);btn.focus();},'profile-all');
        head.append(make('h3','',name+' · '+fmt.format(titles.length)),close);
        const more=action(t('Show more','Daha fazla'),fill,'more-pairs');
        let offset=0;
        function fill() {
          for (const r of titles.slice(offset,offset+9)) {
            const a=anchor(r.url,'','duet-row'),copy=make('span','');
            const info=[scoreOf(r)?'★ '+r.score+'/10':'',r.year,r.type].filter(Boolean);
            copy.append(make('b','',r.title),make('small','',info.join(' · ')));
            a.append(poster(r),copy);list.append(a);offset++;
          }
          more.hidden=offset>=titles.length;
        }
        examples.append(head,list,more);fill();
      }
      if (top.length) {
        tags.append(make('h3','',t('Most watched genres','En çok izlenen türler')));
        for (const [genre,list] of top) {
          const key=action('',()=>inspect(key,genre,list),'genre-key');
          key.setAttribute('aria-pressed','false');key.dataset.count=list.length;
          key.style.setProperty('--amount',(100*list.length/top[0][1].length)+'%');
          key.append(make('span','',genre),make('i',''),make('b','',fmt.format(list.length)));tags.append(key);
        }
      }
      if (scored.length) {
        chart.append(make('h3','',t('Score distribution','Puan dağılımı')));
        const max=Math.max(...scores.map(v=>v.length));
        for (const [i,list] of scores.entries()) {
          const key=action('',()=>inspect(key,(i+1)+'/10',list),'rating-key');
          key.setAttribute('aria-pressed','false');key.dataset.rating=i+1;
          key.disabled=!list.length;
          key.title=(i+1)+'/10 · '+fmt.format(list.length)+t(' titles',' yapım');
          key.setAttribute('aria-label',key.title);
          const col=make('i','');
          col.style.height=(list.length?Math.max(2,112*list.length/max):1)+'px';
          key.append(make('small','',list.length?fmt.format(list.length):''),col,make('b','',i+1));chart.append(key);
        }
      }
      section.classList.add('analyzed');
      body.replaceChildren();
      if (top.length) body.append(tags);
      if (scored.length) body.append(chart);
      if (!body.childElementCount) body.append(make('p','',t('No genres or ratings for watched shows yet.','İzlenen yapımlarda henüz tür veya puan yok.')));
      body.append(examples);
    }
    prompt();
    return {section,draw,hide,waiting,clear(){hide();ready=comparing=false;section.classList.remove('analyzed');heading.replaceChildren(label);prompt();},
      show(){if (setting('autoList')!=='off' && !section.classList.contains('omitted')) load();}};
  }
  // Anime pages are an enhancement over MAL's original document. Resolve the
  // title once, then let each optional shelf fail independently.
  function animePath(raw) {
    try {
      const u=new URL(raw,location.origin);
      if (!['myanimelist.net','www.myanimelist.net'].includes(u.host) || u.protocol!=='https:' || u.username || u.password) return '';
      return u.pathname.replace(/\/$/,'');
    } catch {return '';}
  }
  function animeArt(img) {
    const src=picture(img)[0] || img?.dataset.src || img?.getAttribute('src');
    if (!src) return [];
    try {
      const u=new URL(src,location.origin);
      const m=u.pathname.match(/^\/(?:r\/\d+x\d+\/)?(images\/(?:characters|voiceactors|people|manga)\/\d+\/\d+[a-z]?\.(?:jpg|webp|png))$/i);
      if (m && u.origin==='https://cdn.myanimelist.net' && !u.username && !u.password) return [...new Set([u.origin+'/'+m[1],u.href])];
    } catch { /* Missing portrait. */ }
    return [];
  }
  function animeCast(doc) {
    const found=new Map();
    const scopes=doc.querySelectorAll('.detail-characters-list, .js-anime-character-table, [data-section="characters"], #characters + div, [itemprop="actor"], .character-list');
    const blocks=scopes.length?scopes:[...doc.querySelectorAll('h2,h3')].filter(h=>/^Characters (?:&|and) Voice Actors$/i.test(text(h)))
      .map(h=>h.nextElementSibling || h.parentElement?.nextElementSibling).filter(Boolean);
    for (const box of blocks) for (const link of box.querySelectorAll('a[href*="/character/"]')) {
      const row=entry(link,'character');
      if (!row || found.has(row.id)) continue;
      const block=link.closest('table,article,li,[itemprop="actor"]') || link.parentElement;
      if (block.querySelectorAll('a[href*="/character/"]').length>5 && !block.matches('.js-anime-character-table')) continue;
      const img=block.querySelector('a[href*="/character/"] img');
      row.images=animeArt(img);
      row.title=text(block.querySelector('h3')) || str(img?.alt) || row.title;
      row.role=text(block.querySelector('td:nth-child(2) small,.js-anime-character-role,.role'));
      if (!row.role) row.role=[...block.querySelectorAll('td:nth-child(2) > .spaceit_pad')].map(text).find(s=>/^(Main|Supporting)$/.test(s)) || '';
      row.voices=[];
      const seen=new Set();
      for(const a of block.querySelectorAll('a[href*="/people/"]')) {
        const actor=entry(a,'people');
        if (!actor || !text(a)) continue;
        const line=a.closest('tr,li') || a.parentElement;
        const lang=text(line.querySelector('.js-anime-character-language,small,.language')) || '—';
        if (seen.has(lang+actor.id)) continue;
        seen.add(lang+actor.id);
        actor.images=animeArt(line.querySelector('a[href*="/people/"] img'));actor.lang=lang;
        row.voices.push(actor);
      }
      found.set(row.id,row);
    }
    return [...found.values()];
  }
  function animeTrailers(doc) {
    const clips=new Map();
    for (const a of doc.querySelectorAll('.video-promotion a[href],a.video-unit.promotion,.promotional-video a[href],a[itemprop="trailer"]')) {
      let u;
      try {u=new URL(a.getAttribute('href'));} catch {continue;}
      if (!['https://www.youtube-nocookie.com','https://www.youtube.com'].includes(u.origin) || u.username || u.password) continue;
      const id=u.pathname.match(/^\/embed\/([\w-]{11})$/)?.[1];
      if (id) clips.set(id,{id,title:text(a.querySelector('.title')) || str(a.querySelector('img')?.dataset.title) || t('Trailer','Fragman')});
    }
    return [...clips.values()];
  }
  function animeRecommendations(doc,id) {
    const rows=new Map();
    for (const a of doc.querySelectorAll('#anime_recommendation a[href],.anime-recommendations a[href],a[href*="/recommendations/anime/"]')) {
      const m=safePath(a).match(/^\/recommendations\/anime\/(\d+)-(\d+)\/?$/);
      let row;
      if (m) {
        const peer=+m[1]===id?+m[2]:+m[2]===id?+m[1]:0;
        const title=text(a.querySelector('.title')) || str(a.closest('li')?.title) || str(a.querySelector('img')?.alt);
        if (!peer || !Number.isSafeInteger(peer) || !title) continue;
        row={id:peer,url:'/anime/'+peer,title,images:picture(a.querySelector('img'),'anime')};
      } else row=entry(a,'anime');
      if (!row || row.id===id || rows.has(row.id)) continue;
      const votes=text(a.querySelector('.users')).match(/[\d,]+/)?.[0];
      row.sub=votes?t(votes+' recommended',votes+' kişi önerdi'):'';
      rows.set(row.id,row);
    }
    return [...rows.values()];
  }
  function animeRelations(doc,id) {
    const found=new Map();
    for(const a of doc.querySelectorAll('.entries-tile .entry a[href],.entries-table .entries a[href],.anime_detail_related_anime a[href]')) {
      const row=entry(a,'anime') || entry(a,'manga');
      if (!row || row.kind==='anime' && row.id===id || found.has(row.url)) continue;
      const tile=a.closest('.entry'),line=a.closest('tr');
      row.title=text(tile?.querySelector('.title a')) || row.title;
      row.sub=text(tile?.querySelector('.relation') || line?.querySelector('td')).replace(/:$/,'') || row.kind;
      const image=tile?.querySelector('img');
      row.images=row.kind==='anime'?picture(image,'anime'):animeArt(image);
      found.set(row.url,row);
    }
    return [...found.values()];
  }
  // Read the same small set of fields used by MAL's quick editor. A missing
  // entry is different from an unrecognized page, which must never trigger Add.
  function listSnapshot(doc,id,reader) {
    if (!reader || account(doc).toLowerCase()!==reader.toLowerCase() || nativeGate(doc)) return null;
    const blocks=doc.querySelectorAll('#addtolist, .js-anime-addtolist-block');
    const candidates=blocks.length?blocks:doc.querySelectorAll('.js-user-status-block');
    const box=candidates.length===1?candidates[0]:null;
    if (!box || box.querySelector('#myinfo_anime_id')?.value!==String(id)) return null;
    for (const key of ['anime_id','curstatus','status','score','watchedeps'])
      if (box.querySelectorAll('#myinfo_'+key).length>1) return null;
    const val=k=>box.querySelector('#myinfo_'+k)?.value;
    const current=val('curstatus'),status=val('status'),score=val('score'),watched=val('watchedeps');
    const add=!!box.querySelector('.js-anime-add-button,.js-form-user-status-btn');
    const edit=!!box.querySelector('.js-anime-update-button');
    const total=text(box.querySelector('#curEps')).replaceAll(',','');
    if (!/^(?:10|[0-9])$/.test(score) || !/^\d{0,6}$/.test(watched) ||
        !['1','2','3','4','6'].includes(status)) return null;
    if (add ? (edit || !['','0',undefined].includes(current) || +watched || +score) :
        ((current!==status && !(edit && !current)) || watched==='')) return null;
    return {status:add?0:+status,watched:+watched,score:+score,total:/^\d{1,6}$/.test(total)?Number(total):0};
  }
  async function getEntry(id,reader,signal) {
    const html=await requestMAL('/anime/'+id,signal,'text');
    const temp=document.createElement('template');
    temp.innerHTML=html;
    const doc=temp.content,entry=listSnapshot(doc,id,reader);
    const tokens=doc.querySelectorAll('meta[name="csrf_token"]');
    if (!entry || tokens.length!==1 || !tokens[0].content) throw Error('Cannot verify MAL entry');
    return {entry,token:tokens[0].content};
  }
  const sameEntry=(a,b)=>a.score===b.score && a.status===b.status && a.watched===b.watched;
  function editEntry(row,reader,updated) {
    if (root.querySelector('.list-editor') || !reader || !Number.isSafeInteger(row.id) || row.id<1) return;
    const dlg=make('dialog','list-editor'),controller=new AbortController();
    let busy=false;
    dlg.setAttribute('aria-labelledby','mpg-edit-title');
    const close=action('×',()=>dlg.close(),'edit-close');
    close.setAttribute('aria-label',t('Close','Kapat'));
    const heading=make('div','edit-name'),title=make('h2','',row.original||row.title);
    title.id='mpg-edit-title';
    heading.append(make('span','',reader+'  /  '+t('My list','Listem')),title);
    const head=make('div','edit-top'),note=make('div','edit-msg',t('Checking your MAL list…','MAL listen kontrol ediliyor…'));
    head.append(poster(row,true),heading,close);
    note.setAttribute('role','status');
    dlg.append(head,note);
    dlg.oncancel=e=>{if (busy) e.preventDefault();};
    dlg.onclose=()=>{controller.abort();dlg.remove();};
    app.append(dlg);dlg.showModal();
    const cannot=t('Could not verify this entry. Check your MAL login or reopen the editor.','Kayıt doğrulanamadı. MAL oturumunu kontrol et veya düzenleyiciyi yeniden aç.');
    function fail(msg) {
      note.classList.add('edit-error');note.textContent=msg;
      const link=anchor('/ownlist/anime/'+row.id+'/edit',t('Advanced edit on MAL ↗','MAL’da ayrıntılı düzenle ↗'),'profile-all');
      link.target='_blank';link.rel='noopener noreferrer';
      if (match || dlg.dataset.mode==='edit') note.append(' ',link);
      close.disabled=busy=false;close.focus();
    }
    getEntry(row.id,reader,controller.signal).then(({entry:before})=>{
      if (!dlg.open) return;
      if (match && !before.status) return fail(cannot);
      dlg.dataset.mode=before.status?'edit':'add';
      const total=before.total||row.episodes||0;
      const form=make('div','edit-fields'),status=make('select',''),eps=make('input','');
      const caption=make('label','',t('Status','Durum'));
      status.id='mpg-status';caption.htmlFor=status.id;
      for (const id of states.slice(1)) status.append(new Option(labels[id],String(id)));
      status.value=String(before.status||1);
      const line=make('div','edit-line');line.append(caption,status);
      const minus=action('−',()=>step(-1)),plus=action('+',()=>step(1)),counter=make('div','edit-counter');
      plus.id='mpg-plus';minus.setAttribute('aria-label',t('One fewer episode','Bir bölüm azalt'));
      plus.setAttribute('aria-label',t('One more episode','Bir bölüm artır'));
      eps.id='mpg-episodes';eps.type='number';eps.min='0';eps.max=String(total||999999);eps.value=String(before.watched);
      const progress=make('label','',t('Episodes watched','İzlenen bölüm'));progress.htmlFor=eps.id;
      counter.append(minus,eps,make('span','','/ '+(total||'?')),plus);
      const count=make('div','edit-line');count.append(progress,counter);
      const meter=make('div','edit-bar'),fill=make('i','');meter.append(fill);
      let rating=before.score;
      const rate=make('div','edit-rating'),legend=make('div','edit-line');
      const clear=action(t('Clear','Temizle'),()=>{rating=0;sync();});
      legend.append(make('span','',t('Your score','Puanın')),clear);
      for(let i=1;i<=10;i++){
        const b=action(String(i),()=>{rating=i;sync();});b.dataset.rating=i;
        b.setAttribute('aria-label',i+' / 10');rate.append(b);
      }
      const save=action(before.status?t('Save to MAL','MAL’a kaydet'):t('Add to my list','Listeme ekle'),submit,'edit-save');
      save.id='mpg-save';
      const done=action(t('Mark completed','Tamamlandı işaretle'),()=>{
        status.value='2';if(total)eps.value=String(total);sync();
      },'edit-done');
      const changes=()=>({status:Number(status.value),score:rating,watched:eps.valueAsNumber});
      function sync() {
        const data=changes(),n=data.watched,ok=eps.validity.valid && /^\d+$/.test(eps.value);
        eps.setAttribute('aria-invalid',String(!ok));
        minus.disabled=!ok||n===0;plus.disabled=!ok||n>=+eps.max;
        clear.disabled=!rating;
        for(const b of rate.children){
          b.setAttribute('aria-pressed',String(+b.dataset.rating===rating));
          b.classList.toggle('rated',+b.dataset.rating<rating);
        }
        meter.hidden=!total;fill.style.width=(ok&&total?100*n/total:0)+'%';
        done.hidden=!total||!ok||n!==total||data.status===2;
        note.textContent=ok?'':t('Enter a whole number from 0 to ','0 ile ')+eps.max+t('.',' arasında tam sayı gir.');
        save.disabled=!ok||sameEntry(before,data);
      }
      function step(delta){eps.value=String(eps.valueAsNumber+delta);sync();}
      eps.oninput=status.onchange=sync;
      form.append(line,count,meter,done,legend,rate);
      note.before(form);dlg.append(save);sync();
      async function submit(event) {
        if (!event.isTrusted || busy || save.disabled || !dlg.open || app.hidden) return;
        const next=changes();
        if (!states.slice(1).includes(next.status) || !Number.isInteger(next.watched) || next.watched<0 || next.watched>(total||999999)) return;
        form.inert=busy=close.disabled=save.disabled=true;
        note.textContent=t('Saving to MAL…','MAL’a kaydediliyor…');
        let fresh;
        try { fresh=await getEntry(row.id,reader,controller.signal); }
        catch {return fail(cannot);}
        if (!dlg.open || app.hidden || !sameEntry(before,fresh.entry) || before.total!==fresh.entry.total)
          return fail(t('This entry changed. Reopen to see the latest values.','Bu kayıt değişti. Güncel değerler için tekrar aç.'));
        // MAL's quick add/edit endpoints accept the same four numeric fields
        // and CSRF token. Never retry a write or forward a redirect.
        const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),12000);
        try {
          await fetch(location.origin+'/ownlist/anime/'+(before.status?'edit':'add')+'.json',{
            method:'POST',mode:'same-origin',credentials:'same-origin',redirect:'error',signal:abort.signal,
            headers:{'Content-Type':'application/json','X-Requested-With':'XMLHttpRequest','Accept':'application/json'},
            body:JSON.stringify({anime_id:row.id,status:next.status,score:next.score,num_watched_episodes:next.watched,csrf_token:fresh.token})
          });
        } catch { /* Even a timed-out write may have reached MAL. Read back once. */ }
        finally {clearTimeout(timer);}
        let actual;
        try { actual=(await getEntry(row.id,reader,controller.signal)).entry; } catch { /* Unconfirmed. */ }
        if (!actual || !sameEntry(actual,next)) return fail(t('Save not confirmed. Reopen to check MAL before trying again.','Kayıt doğrulanamadı. Tekrar denemeden önce MAL’daki değerleri kontrol et.'));
        busy=false;dlg.close();updated(next);
        message(t('Saved to MyAnimeList','MyAnimeList’e kaydedildi'));
      }
    }).catch(()=>{if(dlg.open)fail(cannot);});
  }
  function nativeGate(doc=document) {
    return !!doc.querySelector(gateSelector);
  }
  function animeInfo(doc=document,id=Number(anime[1])) {
    const canonical=doc.querySelector('link[rel~="canonical"]')?.getAttribute('href');
    const meta=k=>str(doc.querySelector('meta[property="og:'+k+'"]')?.content);
    const identity=[canonical,meta('url')].filter(Boolean).map(animePath);
    const valid=p=>new RegExp('^/anime/'+id+'(?:/[^/]+)?$').test(p);
    if (!identity.every(valid)) return null;
    if (nativeGate(doc)) return null;
    const content=doc.querySelector('#content') || doc.querySelector('main') || doc.body || doc;
    const sidebar=content.querySelector('.leftside') || content;
    const titleNode=doc.querySelector('h1.title-name,[itemprop="name"] h1,.h1-title h1');
    const schema=[...doc.querySelectorAll('script[type="application/ld+json"]')].flatMap(el=>{
      const obj=decode(el.textContent);
      return obj?.['@graph'] || obj || [];
    }).find(o=>['Movie','TVSeries','TVSeason','CreativeWork','Product'].includes(o?.['@type']) && valid(animePath(o.url)));
    const title=text(titleNode) || str(schema?.name) || meta('title') || text(doc.querySelector('h1'));
    const cover=picture(sidebar.querySelector('img[itemprop="image"]') || content.querySelector('a[href$="/pics"] img'),'anime')[0] ||
      meta('image') || str(schema?.image?.url) || str(schema?.image);
    const desc=content.querySelector('[itemprop="description"],.synopsis,.anime-description');
    const summary=(text(desc) || str(schema?.description) || meta('description')).replace(/\s*\[Written by MAL Rewrite\]$/i,'');
    if (!title || !summary && !covers(cover).length) return null;
    if (!identity.length && !schema && !(titleNode && desc && sidebar.querySelector('img[itemprop="image"]'))) return null;
    if (!schema && !desc && !sidebar.querySelector('img[itemprop="image"],a[href$="/pics"] img,[itemprop="ratingValue"]')) return null;
    const tab=[...content.querySelectorAll('a[href*="/characters"],a[href*="/video"]')]
      .map(a=>safePath(a).replace(/\/(?:characters|video)\/?$/,'')).find(p=>valid(p) && p.split('/').length===4);
    const base=identity.find(p=>p.split('/').length===4) || tab || (doc===document?animePath(location.href):'');
    const fields=new Map();
    for (const tag of sidebar.querySelectorAll('.dark_text,dt')) {
      const key=text(tag).replace(/:$/,'');
      const value=tag.tagName==='DT'?text(tag.nextElementSibling):text(tag.parentElement).slice(text(tag).length).trim();
      if (key && value && value.length<220 && !fields.has(key)) fields.set(key,value);
    }
    const field=k=>fields.get(k) || '';
    const rawGenres=[...new Set([...sidebar.querySelectorAll('[itemprop="genre"]')].map(text).filter(Boolean))];
    if (!rawGenres.length) rawGenres.push(...[...new Set([...sidebar.querySelectorAll('a[href*="/anime/genre/"]')].map(text).filter(Boolean))]);
    const rating=Number(text(content.querySelector('[itemprop="ratingValue"],.stats-block .score-label')) || schema?.aggregateRating?.ratingValue);
    const year=(field('Premiered')+' '+field('Aired')+' '+str(schema?.datePublished)).match(/\b(?:19|20)\d{2}\b/)?.[0];
    const members=field('Members') || text(content.querySelector('.numbers.members strong'));
    const row=normalize({anime_id:id,anime_title:title,anime_title_eng:text(doc.querySelector('.title-english')),
      anime_image_path:cover,anime_score_val:rating>0 && rating<=10?rating:0,anime_season:{year},anime_num_episodes:field('Episodes'),
      anime_media_type_string:field('Type'),genres:rawGenres.map(name=>({name})),anime_total_members:members.replace(/,/g,'')});
    const ranked=text(content.querySelector('.numbers.ranked strong')) || field('Ranked').split(/\s/)[0];
    const parse=fn=>{try{return fn(content,id);}catch{return [];}};
    return {row,base,summary,field,ranked,cast:parse(animeCast),clips:parse(animeTrailers),
      similar:parse(animeRecommendations),related:parse(animeRelations)};
  }
  // Keep a reading position for this history entry only. Never override state
  // owned by MAL or persist list data, search text or account information.
  function rememberSpot(page) {
    const saved=history.state?.mpgScroll;
    if (saved && typeof saved.top==='number' && performance.getEntriesByType('navigation')[0]?.type==='back_forward') {
      requestAnimationFrame(()=>{
        if (scroller.scrollTop) return;
        const rail=[...page.querySelectorAll('.home-strip')][saved.rail];
        const target=rail?.children[saved.child];
        if (target && saved.section===rail.closest('[data-section]')?.dataset.section) {
          rail.scrollLeft=saved.left;
          scroller.scrollTop+=target.getBoundingClientRect().top-saved.y;
          target.focus({preventScroll:true});
        } else scroller.scrollTop=saved.top;
      });
    }
    page.addEventListener('click',e=>{
      const a=e.target.closest('a[href]');
      if (!a || a.target==='_blank' || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.origin!==location.origin) return;
      try {
        if (history.state!=null && Object.keys(history.state).join()!=='mpgScroll') return;
        const strip=a.closest('.home-strip'),section=a.closest('[data-section]')?.dataset.section;
        const filters=[...page.querySelectorAll('.catalog-filter select')].map(s=>s.selectedIndex);
        const size=page.querySelector('.catalog-grid')?.childElementCount;
        history.replaceState({mpgScroll:{filters,size,top:scroller.scrollTop,rail:[...page.querySelectorAll('.home-strip')].indexOf(strip),
          child:strip?[...strip.children].indexOf(a):-1,left:strip?.scrollLeft,section,y:a.getBoundingClientRect().top}},'');
      } catch { /* Native history still works if state cannot be stored. */ }
    });
  }
  function seasonCard(el){
    const row=entry(el.querySelector('h2 a[href],a.link-title'),'anime');
    if(!row)return null;
    row.images=picture(el.querySelector('.image img,img[data-src]'),'anime');
    row.group=text(el.closest('.seasonal-anime-list')?.querySelector('.anime-header'));
    row.genres=[...el.querySelectorAll('.genre')].map(text).filter(Boolean);
    row.sub=[text(el.querySelector('.info .item')),row.genres.slice(0,2).join(' · ')].filter(Boolean).join(' · ');
    catalogExtras(row,el,el.querySelector('h2 a[href],a.link-title'));
    const score=Number(text(el.querySelector('.js-score,.score-label')));
    row.mal=score>0 && score<=10?score:0;
    return row;
  }
  function catalogData(content) {
    const rows=[],links=new Map(),voices=[],seen=new Set();
    let title='',portrait,sub='';
    if (person) {
      const type=person[1],id=person[2],actor=type==='people';
      const canonical=animePath(document.querySelector('link[rel~="canonical"]')?.getAttribute('href'));
      if (!new RegExp('^/'+type+'/'+id+'(?:/[^/]+)?$').test(canonical)) return null;
      const pic=content.querySelector('a[href$="/pics"] img');
      title=text(document.querySelector('h1')) || str(pic?.alt);
      if (!title) return null;
      portrait={images:animeArt(pic),title};
      const scan=actor?'.js-table-people-character tr.js-people-character, tr.js-people-character':'.picSurround a[href*="/anime/"],.picSurround a[href*="/people/"],tr > td > a[href*="/anime/"],tr > td > a[href*="/people/"]';
      for (const target of content.querySelectorAll(scan)) {
        const tr=target.closest('tr');
        if (!tr || tr.querySelector('tr') || tr.closest('.spoiler,.spoiler_content,.review-element,.comment')) continue;
        const read=kind=>{
          const items=[...tr.querySelectorAll('a[href*="/'+kind+'/"]')].filter(a=>safePath(a).startsWith('/'+kind+'/'));
          const item=items.find(a=>text(a)) || items[0],row=item && entry(item,kind);
          if (!row) return null;
          const img=items.find(a=>a.querySelector('img'))?.querySelector('img');
          row.images=kind==='anime'?picture(img,'anime'):animeArt(img);
          return row;
        };
        const row=read('anime');
        if (row) {
          const role=actor?read('character'):null,key=row.url+(role?.url || '');
          if (seen.has(key) || actor && !role) continue;
          const reach=Number(text(tr.querySelector('.js-people-favorites'))) || 0;
          seen.add(key);rows.push({...row,role,reach,sub:role?.title || ''});
        } else if (!actor) {
          const voice=read('people');
          if (!voice || seen.has(voice.url)) continue;
          seen.add(voice.url);voice.sub=text(tr.querySelector('small'));voices.push(voice);
        }
      }
      sub=actor?t('Voice acting roles','Seslendirdiği roller'):t('Character','Karakter');
    } else if (ranking) {
      for (const a of content.querySelectorAll('#horiznav_nav a[href],.link-blue-box[href]')) {
        let url;
        try {url=new URL(a.getAttribute('href'),location.href);} catch {continue;}
        if (!rankingUrl(url) || !text(a)) continue;
        links.set(url.pathname+url.search,text(a));
      }
      const type=new URLSearchParams(location.search).get('type');
      const current=links.get(type?'/topanime.php?type='+type:'/topanime.php');
      title=current || text(document.querySelector('h1')) || t('Top anime','En iyi animeler');
      for (const el of content.querySelectorAll('.ranking-list,.top-ranking-table tr')) {
        const row=entry(el.querySelector('h3 a[href],.title a[href*="/anime/"]'),'anime');
        const rank=+text(el.querySelector('.rank'));
        if (!row || seen.has(row.url) || !Number.isSafeInteger(rank) || rank<=0) continue;
        const info=text(el.querySelector('.information'));
        const score=Number(text(el.querySelector('.score .score-label,.score')));
        row.mal=score>0&&score<=10?score:0;
        row.images=picture(el.querySelector('img'),'anime');row.rank=rank;
        row.group=info.split(' (')[0].slice(0,18);
        catalogExtras(row,el,el.querySelector('h3 a[href],.title a[href*="/anime/"]'));
        row.sub=info.match(/^[^)]*\)/)?.[0]?.replace(' (? eps)','') || '';
        rows.push(row);seen.add(row.url);
      }
    } else {
      title=text(content.querySelector('.season_nav .on')) || text(document.querySelector('.season_nav .on')) || t('Seasonal anime','Sezon animeleri');
      for (const a of content.querySelectorAll('a[href*="/anime/season"]')) {
        const link=safePath(a);
        if (/^\/anime\/season(?:\/(?:later|\d{4}\/(?:winter|spring|summer|fall)))?\/?$/.test(link) && text(a) && text(a)!=='...') links.set(link,text(a));
      }
      for (const el of content.querySelectorAll('.seasonal-anime,.js-seasonal-anime')) {
        const row=seasonCard(el);
        if(!row||seen.has(row.url))continue;
        rows.push(row);seen.add(row.url);
      }
    }
    return rows.length || voices.length?{title,sub,portrait,rows,links,voices}:null;
  }
  function creditHighlights(header,rows,voices,choose) {
    const actor=person[1]==='people';
    const from=animePath(document.referrer).match(/^\/(anime|character|people)\/(\d+)(?:\/|$)/);
    const ref=from?'/'+from[1]+'/'+Number(from[2]):'';
    const head=header.querySelector('.catalog-caption');
    const linked=ref && [...rows,...voices].filter(r=>r.url===ref || r.role?.url===ref);
    if (linked?.length) {
      const multiple=actor && linked.length>1;
      const pick=linked[0],origin=multiple && pick.role?.url===ref?pick.role:pick;
      const trail=multiple?action('',()=>choose(linked,origin.title),'credit-trail'):anchor(pick.url,'','credit-trail');
      if (origin.images.length) trail.append(poster(origin));
      const line=make('span','');
      if (multiple) {
        trail.setAttribute('aria-pressed','false');
        line.append(make('small','',linked.length+t(' matching roles',' eşleşen rol')));
      } else if (pick.role) line.append(make('small','',pick.role.title));
      line.append(make('b','',origin.title));trail.append(line);trail.insertAdjacentHTML('beforeend',icon(multiple?'filters':'out'));
      head.append(trail);
    }
    // Give recurring roles one portrait each, keeping all appearances in the list.
    const selected=new Map(),wall=make('div','credit-wall');
    for (const r of [...rows].sort((a,b)=>b.reach-a.reach)) {
      const cover=r.role || r;
      if (!cover.images.length || selected.has(cover.url)) continue;
      selected.set(cover.url,cover);
      if (selected.size===4) break;
    }
    if (selected.size<2) return;
    for(const r of selected.values()) {
      const a=compactCover(r,'wall-item');
      a.append(make('span','',r.title));wall.append(a);
    }
    wall.setAttribute('aria-label',actor?t('Notable roles','Öne çıkan roller'):t('Anime appearances','Yer aldığı animeler'));
    header.append(wall);
  }
  // Only reconstruct text and a small subset of BBCode. Never mount a post's
  // HTML, signature, scripts, external tracking images or embedded players.
  function readingBody(source,target,level=0) {
    if (level>22) return;
    for (const n of source.childNodes) {
      if (n.nodeType===3) {target.append(n.nodeValue.replace(/\s+/g,' '));continue;}
      if (n.nodeType!==1 || n.matches('script,style,form,input,button,select,textarea,iframe,object,svg,template,noscript,.sig,.thumb-right,.js-visible,.notice,.rating')) continue;
      if (n.matches('br,hr')) {target.append(make('br',''));continue;}
      if (n.matches('.spoiler,.spoiler_content,[class*="spoiler" i],details')) {
        const details=make('details','read-spoiler');
        details.append(make('summary','',t('Show spoiler','Spoiler’ı göster')));
        readingBody(n.querySelector('.spoiler_content')||n,details,level+1);
        target.append(details);continue;
      }
      if (n.matches('summary,[hidden]') || (n.style.display==='none' && !n.matches('.js-hidden'))) continue;
      if (n.matches('img')) {
        const src=picture(n,'anime')[0];
        if (src) {
          const image=make('img','inline-poster');image.src=src;image.loading='lazy';image.alt=n.alt;target.append(image);
        } else target.append(make('small','',t('[Image on MAL]','[MAL’da görsel]')));
        continue;
      }
      const url=n.matches('a')?malURL(n):null;
      let part;
      if (url && !url.pathname.startsWith('//') && /^\/(?:anime|profile|people|character|manga|forum|reviews\.php)(?:\/|$)/.test(url.pathname))
        part=anchor(url.pathname+url.search+url.hash,'');
      else if (n.matches('.quotetext,.quote,blockquote')) part=make('blockquote','');
      else if (n.matches('b,strong,em,i,u,s,code,li,p,div,ol,ul')) part=make(n.localName,'');
      else {readingBody(n,target,level+1);continue;}
      readingBody(n,part,level+1);target.append(part);
    }
  }
  function readAuthor(el) {
    const a=el.querySelector('.username a, .forum_postusername a'),path=safePath(a);
    return /^\/profile\/[\w-]+\/?$/.test(path)?anchor(path,text(a),'read-name'):make('span','read-name',text(el.querySelector('.username')));
  }
  function reviewArticle(el,single) {
    const source=el.querySelector('.text');
    if (!source) return;
    const article=make('article','read-review'),body=make('div','read-copy'),head=make('div','read-meta');
    const title=el.querySelector('.titleblock a.title'),path=safePath(title);
    if (/^\/(?:anime|manga)\/\d+/.test(path)) {
      const name=anchor(path,text(title),'read-title');
      const images=picture(el.querySelector('.thumb-right img'),'anime');
      if (images.length) {article.classList.add('illustrated');name.prepend(poster({images,title:text(title),id:+path.split('/')[2],url:path,base:path}));}
      article.append(name);
    }
    const verdict=['recommended','mixed-feelings','not-recommended'].find(k=>el.querySelector('.tags .'+k))||'other';
    article.dataset.kind=verdict;
    const tag=el.querySelector('.tags .'+verdict);
    head.append(readAuthor(el),make('span','',text(el.querySelector('.update_at'))));
    if (tag) head.append(make('strong',verdict,text(tag)));
    const preliminary=text(el.querySelector('.preliminary'));
    if (preliminary) head.append(make('span','',preliminary));
    const rating=text(el.querySelector('.rating .num'));
    if (/^(10|[1-9])$/.test(rating)) head.append(make('b','read-score',rating+' / 10'));
    const spoiler=/\bspoilers?\b/i.test(text(source).slice(0,100).replace(/\b(?:no spoilers?|spoiler[- ]free)\b/gi,'')) || /spoiler/i.test(text(el.querySelector('.tags'))) || !!el.querySelector('.tags [class*="spoiler" i],.notice [class*="spoiler" i]') ||
      /spoiler/i.test(text(el.querySelector('.notice')));
    const more=make('div','read-links');
    let open=single&&!spoiler,built=false;
    const toggle=action('',()=>{open=!open;display();if(!open) article.scrollIntoView({block:'nearest'});},'read-more');
    function display() {
      if (!built && (!spoiler || open)) {readingBody(source,body);built=true;}
      body.hidden=spoiler&&!open;
      body.classList.toggle('excerpt',!open);
      toggle.textContent=open?t('Show less','Kısalt'):spoiler?t('Reveal review · Spoilers','İncelemeyi göster · Spoiler'):t('Read full review','Devamını oku');
      toggle.setAttribute('aria-expanded',String(open));
    }
    display();more.append(toggle);
    const link=malURL(el.querySelector('a[href*="reviews.php?id="]'));
    if (!single && readingRoute(link)?.kind==='review') more.append(anchor(link.pathname+link.search,t('Permalink','Kalıcı bağlantı')));
    const reactions=decode(el.dataset.reactions)?.num;
    if (Number.isSafeInteger(reactions) && reactions>0) more.append(make('span','',fmt.format(reactions)+t(' reactions',' tepki')));
    article.append(head,body,more);
    return article;
  }
  // Use MAL's live form inside the gallery. Keep its own eligibility checks,
  // preview, validation, hidden inputs and submission handler intact.
  function topicFormMatches(form,topic) {
    const doc=form.ownerDocument;
    const destination=(raw,method)=>{
      try {
        const dest=new URL(raw||doc.location.href,doc.baseURI);
        if (dest.origin!==location.origin || dest.username || dest.password || !/^\/forum\/?$/.test(dest.pathname) ||
            method.toLowerCase()!=='post') return false;
        const fields=[...dest.searchParams];
        for (const el of form.elements) {
          if (!el.name || el.disabled || ['button','submit','reset'].includes(el.type) ||
              ['checkbox','radio'].includes(el.type) && !el.checked) continue;
          if (el.selectedOptions) {
            for (const option of el.selectedOptions) fields.push([el.name,option.value]);
          } else fields.push([el.name,el.value]);
        }
        const target=fields.filter(([key])=>key===topic.key);
        return target.length>0 && target.every(([,v])=>v===topic.id) &&
          fields.every(([key,v])=>key==='action'?v==='post':key===topic.key ||
            !/^(?:topicid|topic_id|anime_id|manga_id|(?:sub)?board(?:_?id)?)$/i.test(key) || !v || v==='0');
      } catch {return false;}
    };
    const path=form.getAttribute('action');
    return destination(path,form.method) && [...form.elements].every(el=>
      !el.hasAttribute('formaction') && !el.hasAttribute('formmethod') ||
      destination(el.getAttribute('formaction')??path,el.getAttribute('formmethod')||form.method));
  }
  function topicAction(content,title) {
    const animeId=reading.base?.split('/')[2] || (reading.key==='animeid'?reading.id:'');
    const keys=animeId?['anime_id']:reading.key==='board'?['board','board_id','boardid']:['subboard','subboard_id','subboardid'];
    const id=animeId || reading.id;
    // Never infer posting rights from the existence of a discussion board.
    const links=[...content.querySelectorAll('a[href*="action=post"]')].filter(a=>!a.closest('.forum-topic-message,.forum_boardrow1,.review-element'));
    for (const a of links) {
      let url;
      try {url=new URL(a.getAttribute('href'),location.href);} catch {continue;}
      const p=url.searchParams,key=keys.find(k=>p.get(k)===id);
      if (url.origin===location.origin && !url.username && !url.password && !url.hash && /^\/forum\/?$/.test(url.pathname) &&
          key && p.size===2 && p.get('action')==='post') return writingAction(title,'/forum/?action=post&'+key+'='+id,{key,id});
    }
    if (reading.base && animeId && !links.length)
      return writingAction(title,'/forum/?action=post&anime_id='+animeId,{key:'anime_id',id:animeId});
  }
  function reviewAction(id,title) {
    if (!/^[1-9]\d{0,8}$/.test(id)) return null;
    return writingAction(title,'/myreviews.php?seriesid='+id+'&go=write');
  }
  function writingAction(title,path,topic) {
    const id=topic?.id || new URL(path,location.origin).searchParams.get('seriesid');
    const label=topic?t('New topic','Yeni konu'):t('Write a review','İnceleme yaz');
    const reader=account();
    const open=action(label,launch,topic?'new-topic post-primary':'write-review');
    let draft='',subject='',attempted=false;
    function launch() {
      if (root.querySelector('.writing-window')) return;
      const {dlg}=writingDialog('review-window',title,label+(reader?' / '+reader:''));
      const note=make('div','post-notice',topic?t('Opening topic editor…','Konu editörü açılıyor…'):t('Opening review editor…','İnceleme editörü açılıyor…'));
      note.setAttribute('role','status');dlg.append(note);
      const frame=make('iframe','review-form');
      frame.title=topic?label:t('MAL review editor','MAL inceleme editörü');
      frame.setAttribute('sandbox','allow-same-origin allow-scripts allow-forms');
      frame.hidden=true;
      const fallback=msg=>{
        note.textContent=msg;
        const link=anchor(path,topic?t('Open topic editor on MAL ↗','MAL konu editörünü aç ↗'):t('Open review editor on MAL ↗','MAL inceleme editörünü aç ↗'),'profile-all');
        link.target='_blank';link.rel='noopener noreferrer';note.append(' ',link);
        if (draft && !dlg.querySelector('.review-rescue')) {
          const copy=make('textarea','review-rescue');copy.value=subject?subject+'\n\n'+draft:draft;copy.readOnly=true;
          copy.setAttribute('aria-label',topic?label:t('Review draft','İnceleme taslağı'));dlg.append(copy);
        }
      };
      const error=topic?t('Could not verify the topic editor.','Konu editörü doğrulanamadı.'):t('Could not verify the review editor.','İnceleme editörü doğrulanamadı.');
      let loaded=false;
      const timer=setTimeout(()=>{if(!loaded)fallback(error);},18000);
      dlg.onclose=()=>{clearTimeout(timer);dlg.remove();};
      dlg.showModal();
      if (!reader) {
        clearTimeout(timer);note.textContent=topic?t('Sign in to start a topic.','Konu açmak için giriş yap.'):t('Sign in to write a review.','İnceleme yazmak için giriş yap.');
        const login=anchor('/login.php?from='+encodeURIComponent(path),t('Log in','Giriş yap'),'profile-all');
        note.append(' ',login);return;
      }
      frame.onload=()=>{
        if (!dlg.open) return;
        frame.hidden=true;
        try {
          const doc=frame.contentDocument;
          if (!doc || doc.location.origin!==location.origin || nativeGate(doc) || account(doc)!==reader)
            return fallback(t('Check your MAL login.','MAL oturumunu kontrol et.'));
          const url=new URL(doc.location.href),content=doc.querySelector('#content');
          if (!content) return fallback(error);
          let input,visibleForm,heading;
          if (topic) {
            if (loaded && readingRoute(url)?.kind==='thread') {
              note.replaceChildren(anchor(url.pathname+url.search,t('Open discussion →','Tartışmayı aç →'),'profile-all'));
              clearTimeout(timer);return;
            }
            const p=url.searchParams;
            if (!/^\/forum\/?$/.test(url.pathname) || p.getAll(topic.key).length!==1 || p.get(topic.key)!==id ||
                p.get('action')!=='post' || p.size!==2) return fallback(error);
            const fields=content.querySelectorAll('form textarea:not([disabled])');
            if (fields.length===1) {
              input=fields[0];visibleForm=input.form;
              if (!topicFormMatches(visibleForm,topic)) return fallback(error);
              visibleForm.addEventListener('submit',e=>{
                if (topicFormMatches(visibleForm,topic) && account(doc)===reader) return;
                e.preventDefault();e.stopImmediatePropagation();frame.hidden=true;fallback(error);
              },true);
              heading=visibleForm.querySelector('input[name*="title" i]:not([type=hidden]),input[name*="subject" i]:not([type=hidden])');
              heading?.addEventListener('input',()=>{subject=heading.value;});
            } else if (fields.length || !loaded || !attempted) return fallback(error);
          } else {
            if ((!loaded && (url.pathname!=='/myreviews.php' || url.searchParams.get('seriesid')!==id)) ||
                (url.searchParams.has('seriesid') && url.searchParams.get('seriesid')!==id)) return fallback(error);
            input=content.querySelector('#review_text,.js-write_a_review textarea,textarea[name="review_text"]');
            visibleForm=content.querySelector('.js-write_a_review')||input;
            if (visibleForm && (url.pathname!=='/myreviews.php' || doc.querySelector('input[name="review_type"]')?.value==='manga')) return fallback(error);
          }
          const style=doc.createElement('style');
          style.textContent=reviewTheme();
          const font=look.frame();
          if (font) {
            const link=doc.createElement('link');link.rel='stylesheet';link.referrerPolicy='no-referrer';link.href=font.href;
            doc.head.append(link);
            style.textContent+='#content,#content :is(input,select,textarea,button,div,p,label,h1,h2,h3){font-family:"'+font.name+'",sans-serif!important}';
          }
          doc.head.append(style);
          doc.addEventListener('keydown',e=>{
            if(e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();dlg.close();}
          });
          clearTimeout(timer);
          if (!visibleForm && !loaded) {
            frame.hidden=false;fallback(error);return;
          }
          loaded=true;
          dlg.querySelector('.review-rescue')?.remove();
          note.textContent=visibleForm?t('MAL checks eligibility and handles publishing.','Yayın ve uygunluk kontrolleri MAL tarafından yapılır.'):'';
          if (input) {
            const restore=()=>{
              if (input.value || input.disabled) return;
              if (heading && !heading.value) heading.value=subject;
              input.value=draft;
              input.dispatchEvent(new Event('input',{bubbles:true}));
            };
            // A submit event also fires on validation failures. Retain the
            // draft in memory and never reinsert an attempted post silently.
            if (!input.value && (draft || subject) && !input.disabled) {
              if (!attempted) restore();
              else {
                const recover=action(t('Restore last draft','Son taslağı getir'),()=>{
                  restore();recover.remove();input.focus();
                },'profile-all');
                note.append(' ',recover);
              }
            }
            input.addEventListener('input',()=>{draft=input.value;attempted=false;});
            input.form?.addEventListener('submit',()=>{attempted=true;draft=input.value;},true);
          }
          frame.hidden=false;
        } catch {fallback(error);}
      };
      frame.src=location.origin+path;dlg.append(frame);
    }
    return open;
  }
  function reviewTheme() {
    return 'html,body,#myanimelist,#contentWrapper,#content{background:#1b1511!important;color:#ffefe2!important;width:auto!important;min-width:0!important;max-width:100%!important;margin:0!important;padding:0!important;border:0!important;font:16px/1.55 "Segoe UI",sans-serif!important;color-scheme:dark}'+
      '#headerSmall,.header-profile-link,#menu,#footer-block,#footer,#horiznav_nav,.breadcrumb,.ad-unit,.mauto.clearfix.footer-block{display:none!important}'+
      '#content,#content *{box-sizing:border-box;max-width:100%;overflow-wrap:anywhere}#content{padding:10px 16px 28px!important}'+
      '#content :is(td,th,h1,h2,h3,p,label,small,.normal_header,.dark_text,.spaceit,.borderClass,.js-write_a_review){background:transparent!important;color:#f5e6d8!important;border-color:#ffffff26!important;font-family:inherit!important}'+
      '#content a{color:#ffbc81!important}#content :is(textarea,input[type=text],input[type=number],select){background:#100d0b!important;color:#fff5ec!important;border:1px solid #f9ceab66!important;border-radius:3px!important;font:16px/1.55 "Segoe UI",sans-serif!important;padding:8px!important}'+
      '#content textarea{width:100%!important;min-height:200px;resize:vertical}#content :disabled{opacity:.55}#content :is(button,input[type=submit],input[type=button],.js-btn-preview){border-radius:3px!important;padding:9px 14px!important;font-weight:600!important;background:#483122!important;color:#fff0dc!important;border:0!important}'+
      '#content :is(input[type=radio],input[type=checkbox]){accent-color:#ffa356;width:17px;height:17px;margin:5px 6px 5px 0;vertical-align:middle}#content label{display:inline-block;margin-right:12px}#content :is(button,input[type=submit],input[type=button]){font:600 15px "Segoe UI",sans-serif!important;min-height:40px}'+
      '#content :is(button[type=submit],input[type=submit]){background:#ffa456!important;color:#291407!important}#content :focus-visible{outline:2px solid #ffae63!important;outline-offset:2px}'+
      '@media(max-width:600px){#content :is(table,tbody,tr,td){display:block!important;width:auto!important;white-space:normal!important}#content{padding:6px!important}}';
  }
  // MAL exposes an option list or a tally, depending on account and vote state.
  function readPoll(doc,topic) {
    const one=sel=>{const nodes=doc.querySelectorAll(sel);return nodes.length===1?nodes[0]:null;};
    const box=one('#content .forum > .topic-poll');
    if (!box || one('#topicId')?.value!==topic) return;
    const question=text(box.querySelector('.topic-poll-question'));
    const choices=[...box.querySelectorAll('.topic-poll-option:not(.total)')].map(el=>{
      const button=el.querySelector('.topic-poll-button,.topic-poll-choice,.js-topic-poll-vote');
      const label=text(button).replace(/^(\d)(?=[^\d\s])/,'$1 · ');
      const ratio=text(el.querySelector('.ratio')),count=text(el.querySelector('.number'));
      const id=button?.dataset.id;
      const enabled=button?.matches('.js-topic-poll-vote:not(:disabled):not([aria-disabled=true])') && /^[1-9]\d*$/.test(id);
      return {id,label,ratio,count,enabled};
    });
    if (!question || choices.length<2 || choices.some(c=>!c.label)) return;
    const tally=choices.every(c=>/^\d{1,3}(?:\.\d+)?%$/.test(c.ratio) && parseFloat(c.ratio)<=100);
    const total=text(box.querySelector('.total .number')),average=text(box.querySelector('.total .ratio'));
    const reader=account(doc),member=one('#memId')?.value,token=one('meta[name="csrf_token"]')?.content;
    const allowed=!tally && !nativeGate(doc) && reader && token && /^[1-9]\d*$/.test(member) &&
      ['','0'].includes(one('#topicLocked')?.value) && choices.every(c=>c.enabled) &&
      new Set(choices.map(c=>c.id)).size===choices.length;
    return {question,choices,tally,total,average,allowed,reader,member,token};
  }
  function topicPoll(topic) {
    const initial=readPoll(document,topic);
    if (!initial) return;
    const box=make('section','read-poll'),path='/forum/?topicid='+topic;
    const status=make('span','');status.setAttribute('role','status');
    let waiting=false,submitted=false,choice;
    async function read(results=false) {
      const temp=document.createElement('template');
      temp.innerHTML=await requestMAL(path+(results?'&pollresults=1':''),null,'text');
      const next=readPoll(temp.content,topic);
      if (!next || next.reader!==initial.reader || next.question!==initial.question ||
          next.choices.length!==initial.choices.length || next.choices.some((c,i)=>c.label!==initial.choices[i].label)) throw Error();
      return next;
    }
    function lock() {
      waiting=true;box.setAttribute('aria-busy','true');
      for (const el of box.querySelectorAll('button')) el.disabled=true;
    }
    async function vote(e) {
      if (waiting || submitted || !choice || !initial.allowed || !e.isTrusted) return;
      lock();status.textContent=t('Checking poll…','Anket kontrol ediliyor…');
      try {
        const current=await read();
        if (!current.allowed || current.member!==initial.member || !box.isConnected || app.hidden ||
            current.choices.some((c,i)=>c.id!==initial.choices[i].id)) throw Error();
        submitted=true;
        const response=await fetch(location.origin+'/forum/'+topic+'/vote/option',{
          method:'POST',mode:'same-origin',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(15000),
          headers:{'X-Requested-With':'XMLHttpRequest',Accept:'application/json'},
          body:new URLSearchParams({option_id:choice.id,csrf_token:current.token})
        });
        if (!response.ok || (await response.json()).error) throw Error();
        const after=await read();
        if (!after.tally || after.member!==initial.member) throw Error();
        draw(after);status.textContent=t('Results after voting','Oy sonrası sonuçlar');
      } catch {
        box.removeAttribute('aria-busy');
        status.textContent=submitted?t('Vote unconfirmed. Check the poll before trying again.','Oy doğrulanamadı. Tekrar denemeden önce anketi kontrol et.'):
          t('Could not verify this poll. Reload to check.','Anket doğrulanamadı. Sayfayı yenile.');
        status.append(' ',anchor(path,t('Reload','Yenile'),'profile-all'));
      }
    }
    function draw(data) {
      waiting=false;box.removeAttribute('aria-busy');status.textContent='';
      const head=make('div','poll-head'),list=make('div','poll-list'),foot=make('div','poll-foot');
      head.append(make('h2','',data.question),make('span','',[data.total,data.average].filter(Boolean).join('  ·  ')||t('Poll','Anket')));
      box.replaceChildren(head,list,foot);
      const submit=action(t('Cast vote','Oy ver'),vote,'poll-submit post-primary');
      submit.disabled=!choice;
      for (const item of data.choices) {
        if (data.tally) {
          const line=make('div','poll-row'),track=make('div','poll-meter'),bar=make('i','');
          bar.style.width=item.ratio;bar.style.animationDelay=Math.min(list.children.length*45,300)+'ms';
          track.append(bar);
          line.append(make('span','',item.label),track,make('b','',item.ratio),make('small','',item.count));
          list.append(line);
        } else if (data.allowed) {
          const btn=action(item.label,()=>{
            if (waiting || submitted) return;
            choice=item;submit.disabled=false;
            for (const el of list.children) el.setAttribute('aria-pressed',String(btn===el));
          },'poll-option');
          btn.setAttribute('aria-pressed',String(item===choice));list.append(btn);
        } else list.append(make('span','poll-label',item.label));
      }
      if (!data.tally) {
        if (data.allowed) foot.append(submit);
        else if (!data.reader) foot.append(anchor('/login.php?from='+encodeURIComponent(path),t('Log in to vote','Oy vermek için giriş yap'),'profile-all'));
        else foot.append(make('span','',t('Voting unavailable','Oylama kullanılamıyor')));
        foot.append(action(t('View results','Sonuçları gör'),async()=>{
          if (waiting) return;
          lock();status.textContent=t('Loading…','Yükleniyor…');
          try {
            const next=await read(true);
            if (!next.tally) throw Error();
            draw(next);footFocus();
          } catch {draw(data);status.textContent=t('Results unavailable.','Sonuçlara ulaşılamadı.');}
        },'poll-results'));
      } else if (!initial.tally && !submitted) foot.append(action(t('Back to options','Seçeneklere dön'),()=>{draw(initial);footFocus();},'poll-back'));
      foot.append(status);
    }
    function footFocus() {box.querySelector('button,a')?.focus({preventScroll:true});}
    draw(initial);return box;
  }

  function forumSession(doc,topic) {
    const value=key=>{
      const matches=doc.querySelectorAll('#'+key);
      return matches.length===1?matches[0].value:null;
    };
    const reader=account(doc),member=value('memId'),total=value('totalReplies');
    const tokens=doc.querySelectorAll('meta[name="csrf_token"]');
    const token=tokens.length===1 && tokens[0].content;
    if (nativeGate(doc) || !reader || !token || !/^[1-9]\d*$/.test(member) || value('topicId')!==topic ||
        !['','0'].includes(value('topicLocked')) || !/^\d+$/.test(total) ||
        !doc.querySelector('.forum.timeline .js-timeline-reply-submit')) return null;
    return {reader,member,token,total};
  }
  // A forum post cannot safely be retried. Verify this page and the target
  // immediately before sending, and only accept a new post MAL can identify.
  async function publishPost(session,topic,parent,body,canSend) {
    const temp=document.createElement('template');
    temp.innerHTML=await requestMAL(location.pathname+location.search,null,'text');
    const doc=temp.content,fresh=forumSession(doc,topic);
    if (!fresh || fresh.reader!==session.reader || fresh.member!==session.member || (parent!=='0' &&
        ![...doc.querySelectorAll('.forum-topic-message[data-id]')].some(el=>el.dataset.id===parent && forumMessageLink(el,topic))) || !canSend())
      throw Error('unverified');
    const cancel=new AbortController(),timeout=setTimeout(()=>cancel.abort(),15000);
    try {
      const response=await fetch(location.origin+'/includes/ajax.inc.php?t=82',{
        method:'POST',mode:'same-origin',redirect:'error',credentials:'same-origin',signal:cancel.signal,
        headers:{'X-Requested-With':'XMLHttpRequest',Accept:'application/json'},
        body:new URLSearchParams({topicId:topic,parentId:parent,messageText:body,totalReplies:fresh.total,csrf_token:fresh.token})
      });
      const result=await response.json();
      if (result?.errors?.[0]?.message) return {error:str(result.errors[0].message).slice(0,360)};
      if (!response.ok || !/^[1-9]\d*$/.test(result?.msg_id) || !str(result.html)) return null;
      const key=String(result.msg_id);
      if ([...doc.querySelectorAll('.forum-topic-message')].some(el=>el.dataset.id===key)) return null;
      temp.innerHTML=result.html;
      const el=[...temp.content.querySelectorAll('.forum-topic-message')].find(node=>node.dataset.id===key);
      const item=el && forumMessage(el,topic);
      if (!item || item.dataset.message!==key || (el.dataset.user && el.dataset.user.toLowerCase()!==session.reader.toLowerCase())) return null;
      return {item};
    } catch {return null;}
    finally {clearTimeout(timeout);}
  }

  function writingDialog(cls,title,subtitle) {
    const dlg=make('dialog','writing-window '+cls),head=make('div','writing-head'),label=make('div','');
    const close=action('×',()=>dlg.close(),'quick-close');
    close.setAttribute('aria-label',t('Close','Kapat'));
    label.append(make('small','',subtitle),make('h2','',title));
    head.append(label,close);dlg.append(head);dlg.setAttribute('aria-label',title);
    app.append(dlg);
    return {dlg,close};
  }
  function forumWriter(topic,title,feed,tools,onPost) {
    const session=forumSession(document,topic);
    if (!session) {
      if (document.querySelector('#topicLocked')?.value==='1')
        tools.append(make('span','',t('Topic locked','Konu kilitli')));
      else if (!account()) tools.append(anchor('/login.php',t('Log in to reply','Yanıt için giriş yap'),'post-login'));
      return;
    }
    const drafts=new Map();
    function compose(kind,post) {
      if (root.querySelector('.writing-window')) return;
      const parent=post?.dataset.message||'0',key=kind+parent;
      const name=post?.querySelector('.read-name')?.textContent||'';
      const person=/^[\w-]+$/.test(name)?name:'';
      const caption=post?t('Reply to ','Yanıt · ')+(person||'#'+parent):t('Post a reply','Yanıt yaz');
      const {dlg,close}=writingDialog('post-composer',caption,session.reader+' / '+title);
      const body=make('textarea',''),controls=make('div','post-controls'),note=make('div','post-notice');
      body.placeholder=t('Join the discussion…','Tartışmaya katıl…');
      body.setAttribute('aria-label',t('Message','Mesaj'));
      const previous=drafts.get(key);
      let uncertain=!!previous?.uncertain,busy=false,seed='',quotePrefix='';
      if (kind==='quote') {
        const copy=post.querySelector('.read-copy').cloneNode(true);
        for (const el of copy.querySelectorAll('details,blockquote,img')) el.remove();
        for (const br of copy.querySelectorAll('br')) br.replaceWith('\n');
        const source=copy.textContent.trim().replace(/\[/g,'［');
        const quote=source.length>3500?source.slice(0,3499)+'…':source;
        if (quote && !previous?.removed) {
          const excerpt=make('div','post-source'),block=make('blockquote','',quote);
          quotePrefix='[quote'+(person?'='+person:'')+' message='+parent+']'+quote+'[/quote]\n';
          const remove=action(t('Remove quote','Alıntıyı kaldır'),()=>{if(!busy){excerpt.remove();quotePrefix='';body.focus();sync();}},'clear-quote');
          remove.setAttribute('aria-label',t('Remove quote','Alıntıyı kaldır'));
          excerpt.append(block,remove);dlg.append(excerpt);
        }
      } else if (person) seed='@'+person+' ';
      body.value=previous?.value??seed;
      const preview=make('div','post-copy'),length=make('small','');
      const toggle=action('',()=>{
        preview.hidden=!preview.hidden;body.hidden=!preview.hidden;
        if (!preview.hidden) {
          preview.replaceChildren();
          for (const segment of body.value.split(/(\[(?:b|i|spoiler)\][\s\S]*?\[\/(?:b|i|spoiler)\])/gi)) {
            const part=segment.match(/^\[(b|i|spoiler)\]([\s\S]*)\[\/\1\]$/i);
            if (!part) {preview.append(segment);continue;}
            if (part[1].toLowerCase()==='spoiler') {
              const hidden=make('details','read-spoiler');
              hidden.append(make('summary','',t('Show spoiler','Spoiler’ı göster')),part[2]);
              preview.append(hidden);
            } else preview.append(make(part[1].toLowerCase(),' ',part[2]));
          }
        } else body.focus();
        sync();
      },'post-preview');
      const submit=action(t('Post reply','Yanıtı gönder'),send,'post-send post-primary');
      const bar=make('div','post-format');
      for (const [label,tag] of [['B','b'],['I','i'],[t('Spoiler','Spoiler'),'spoiler']]) {
        const button=action(label,()=>{
          const a=body.selectionStart,b=body.selectionEnd,open='['+tag+']';
          body.setRangeText(open+body.value.slice(a,b)+'[/'+tag+']',a,b);
          body.focus();body.setSelectionRange(a+open.length,b+open.length);sync();
        });
        button.title=tag==='b'?t('Bold','Kalın'):tag==='i'?t('Italic','İtalik'):label;
        bar.append(button);
      }
      bar.append(toggle);
      controls.append(length,submit);note.setAttribute('role','status');preview.hidden=true;
      dlg.append(bar,body,preview,note,controls);
      const lost=t('No confirmation from MAL. Check the thread before posting again. Your text is still here.','MAL gönderimi doğrulamadı. Tekrar göndermeden önce konuyu kontrol et. Metnin burada duruyor.');
      function status(msg,error=false){note.classList.toggle('error',error);note.textContent=msg;}
      function sync() {
        const bytes=new TextEncoder().encode(quotePrefix+body.value).length;
        length.textContent=fmt.format(bytes)+' / '+fmt.format(65535)+' B';
        toggle.textContent=preview.hidden?t('Preview','Önizle'):t('Edit','Düzenle');
        for (const b of bar.children) b.disabled=busy || (!preview.hidden && b!==toggle);
        submit.disabled=busy || uncertain || bytes>65535 || !body.value.replace(/^\[quote[^\]]*\][\s\S]*?\[\/quote\]/i,'').replace(/^@[\w-]+\s*/,'').trim();
        body.readOnly=busy;close.disabled=busy;
      }
      body.oninput=sync;
      dlg.oncancel=e=>{if(busy)e.preventDefault();};
      dlg.onclose=()=>{
        if (body.value!==seed && body.value) drafts.set(key,{value:body.value,uncertain,removed:!quotePrefix});
        else drafts.delete(key);
        dlg.remove();
      };
      async function send(e) {
        if (!e.isTrusted || busy || submit.disabled || uncertain || !dlg.open || app.hidden) return;
        const value=quotePrefix+body.value;busy=true;sync();status(t('Checking the topic…','Konu kontrol ediliyor…'));
        let result;
        try {
          result=await publishPost(session,topic,parent,value,()=>dlg.open && !app.hidden && quotePrefix+body.value===value);
        } catch {
          busy=false;sync();status(t('Could not verify your account or topic. Nothing sent.','Hesap veya konu doğrulanamadı. Gönderilmedi.'),true);return;
        }
        busy=false;
        if (!result?.item) {
          uncertain=!result?.error;status(result?.error||lost,true);sync();return;
        }
        body.value='';dlg.close();addActions(result.item);onPost(result.item);
        message(t('Reply posted','Yanıt gönderildi'));
      }
      sync();status(uncertain?lost:t('Public on MAL · Drafts stay in this tab until you reload.','MAL’da herkese açık · Taslaklar sekme yenilenene kadar kalır.'),uncertain);
      dlg.showModal();body.focus();body.setSelectionRange(body.value.length,body.value.length);
    }
    function addActions(post) {
      const row=make('div','post-buttons');
      row.append(action(t('Reply','Yanıtla'),()=>compose('reply',post),'post-reply'),
        action(t('Quote','Alıntıla'),()=>compose('quote',post),'post-quote'));
      post.append(row);
    }
    tools.append(action(t('Post a reply','Yanıt yaz'),()=>compose('new'),'post-new post-primary'));
    for (const post of feed.children) addActions(post);
  }
  function forumMessageLink(el,id) {
    const header=el.querySelector('.message-header'),link=header?.querySelector('a.js-message-permlink,a.postnum');
    const url=malURL(link),body=el.querySelector('.content > .body');
    const key=url?.searchParams.get('id');
    if (!body || !url || !/^\/forum\/?$/.test(url.pathname) || url.searchParams.get('topicid')!==id ||
        !/^\d+$/.test(key) || (el.dataset.id && el.dataset.id!==key)) return;
    return {key,header,link,body};
  }
  function forumMessage(el,id) {
    const data=forumMessageLink(el,id);
    if (!data) return;
    const {key,header,link,body}=data;
    const article=make('article','read-post'),head=make('div','read-meta'),copy=make('div','read-copy');
    const jump=anchor('/forum/?goto=post&topicid='+id+'&id='+key,'#'+text(link).replace(/^#/,'').trim(),'read-number');
    article.dataset.message=key;article.tabIndex=-1;
    const img=el.querySelector('.profile img'),images=picture(img,'user');
    if (images.length) head.append(poster({images}));
    head.append(readAuthor(el),make('span','',text(header.querySelector('.date'))),jump);
    readingBody(body,copy);article.append(head,copy);
    return article;
  }
  function topicRow(el) {
    const a=el.querySelector('.forum_boardrow1 > a[href*="topicid="],a.topic-title-link'),url=malURL(a);
    if (!text(a) || readingRoute(url)?.kind!=='thread') return;
    const row=make('div','read-topic'),label=make('div',''),meta=make('div','read-meta');
    label.append(anchor(url.pathname+url.search,text(a),'read-title'));
    const count=text(el.querySelector('.forum_boardrow1 + td'));
    if (count) meta.append(readAuthor(el),make('span','',text(el.querySelector('.lightLink'))));
    else meta.append(make('span','',text(el.closest('li')?.querySelector('.date')).replace(/»+$/,'')));
    label.append(meta);row.append(label);
    if (count) {
      const side=make('div','read-replies'),last=el.querySelector('td:last-child');
      side.append(make('b','',count+t(' replies',' yanıt')),make('small','',last?.lastChild?.textContent.trim()));
      row.append(side);
    }
    return row;
  }
  function pageTurns(content) {
    const links=make('div','reading-pages'),paths=new Map(),key=reading.kind.startsWith('review')?'p':'show';
    links.setAttribute('role','navigation');
    links.setAttribute('aria-label',t('Pages','Sayfalar'));
    const now=Number(params.get(key) || (key==='p'?1:0));
    for (const a of content.querySelectorAll('a[href*="'+key+'="], a[rel~="prev"], a[data-ga-click-type="review-prev"]')) {
      if (a.closest('.forum-topic-message,.review-element,.forum_boardrow1')) continue;
      let u;
      try {u=new URL(a.getAttribute('href'),location.href);} catch {continue;}
      const route=readingRoute(u);
      if (!route || route.kind!==reading.kind || route.id!==reading.id || route.key!==reading.key || route.base!==reading.base ||
          u.pathname.replace(/\/$/,'')!==location.pathname.replace(/\/$/,'')) continue;
      const pos=Number(u.searchParams.get(key)??(key==='p'?1:0));
      if (pos!==now) paths.set(pos,u.pathname+u.search);
    }
    const sorted=[...paths.keys()].sort((a,b)=>a-b);
    const back=sorted.filter(n=>n<now).pop(),next=sorted.find(n=>n>now);
    if (back!=null) links.append(anchor(paths.get(back),t('← Previous','← Önceki')));
    if (next!=null) links.append(anchor(paths.get(next),t('Next →','Sonraki →')));
    return links;
  }
  function mountReading() {
    const content=document.querySelector('#content');
    if (!content || nativeGate()) return;
    const {kind,base,id}=reading,review=kind.startsWith('review');
    const main=make('div','read-main'),side=make('aside','read-side'),feed=make('div','read-feed');
    const title=text(document.querySelector('h1.title-name,h1')),sections=[];
    if (review) {
      for (const el of content.querySelectorAll('.review-element')) {
        const item=reviewArticle(el,kind==='review');
        if (item) feed.append(item);
      }
    } else if (kind==='thread') {
      for (const el of content.querySelectorAll('.forum-topic-message')) {
        const item=forumMessage(el,id);
        if (item) feed.append(item);
      }
    } else if (kind==='forums') {
      for (const board of content.querySelectorAll('.forum-board')) {
        const a=board.querySelector('a.forum-board-title'),url=malURL(a);
        if (readingRoute(url)?.kind!=='board' || !text(a)) continue;
        const group=make('section','read-board'),h=make('h2','');
        h.append(anchor(url.pathname+url.search,text(a)+' →'));
        group.append(h,make('p','',text(board.querySelector('.forum-board-description'))));
        const subs=make('div','read-links');
        for (const sub of board.querySelectorAll('a[href*="subboard="]')) {
          const link=malURL(sub);
          if (readingRoute(link)?.key==='subboard' && text(sub)) subs.append(anchor(link.pathname+link.search,text(sub)));
        }
        if (subs.childElementCount) group.append(subs);
        for (const topic of board.querySelectorAll('.topic-title-link')) {
          const item=topicRow(topic.parentElement);
          if (item) group.append(item);
        }
        sections.push([text(a),group]);feed.append(group);
      }
    } else {
      for (const el of content.querySelectorAll('tr[data-topic-id],tr:has(> .forum_boardrow1)')) {
        const item=topicRow(el);if (item) feed.append(item);
      }
    }
    const startTopic=kind==='board' && topicAction(content,title||t('Forum','Forum'));
    if (!feed.childElementCount && !startTopic && !(base && review && content.querySelector('a[href*="myreviews.php?"]'))) return;
    const ctx=openPortal(account()),page=ctx.page;page.classList.add('reading');
    if (base) page.classList.add('series-reading');
    const animeAnchor=[...content.querySelectorAll('.breadcrumb a, .titleblock a.title')].find(a=>/^\/anime\/[1-9]\d*(?:\/[^/]+)?$/.test(safePath(a)));
    const series=base || (['thread','review'].includes(kind) || reading.key==='animeid'?safePath(animeAnchor):'');
    if (series) {
      const images=picture(content.querySelector('.leftside img[itemprop="image"],.leftside img,.thumb-right img'),'anime');
      const back=anchor(series,'','read-back');
      back.setAttribute('aria-label',text(animeAnchor)||t('Anime details','Anime ayrıntıları'));
      if (images.length) back.append(poster({images,title:text(animeAnchor)||title,id:+series.split('/')[2],url:series,base:series},true));
      back.append(make('span','','← '+(text(animeAnchor)||t('Anime details','Anime ayrıntıları'))));side.append(back);
      if (/^\/anime\/\d+\/[^/]+$/.test(series))
        side.append(anchor(series+'/reviews',t('Reviews','İncelemeler')),anchor(series+'/forum',t('Discussions','Tartışmalar')));
      if (base) side.querySelector('a[href$="'+(review?'/reviews':'/forum')+'"]')?.remove();
      if (base && !review) side.append(anchor(base+'/forum?topic=episode',t('Episode threads','Bölüm tartışmaları')),anchor(base+'/forum?topic=other',t('Other topics','Diğer konular')));
      const allTopics=malURL(content.querySelector('a[href*="forum/?animeid="]'));
      if (readingRoute(allTopics)?.key==='animeid' && allTopics.searchParams.get('animeid')===series.split('/')[2] && reading.key!=='animeid')
        side.append(anchor(allTopics.pathname+allTopics.search,t('All topics','Tüm konular')));
      ctx.index([{title:text(animeAnchor)||title,url:series,images}]);
    } else {
      side.append(anchor('/forum/',t('Forums','Forumlar')),anchor('/reviews.php',t('Anime reviews','Anime incelemeleri')));
      for (const a of content.querySelectorAll('.breadcrumb a')) {
        const u=malURL(a);
        if (readingRoute(u)?.kind==='board' && u.search!==location.search) side.append(anchor(u.pathname+u.search,text(a)));
      }
    }
    const jump=make('div','read-jump');
    for (const [label,group] of sections) {
      group.tabIndex=-1;
      jump.append(action(label,()=>{group.hidden=false;group.focus({preventScroll:true});group.scrollIntoView();}));
    }
    const all=[...feed.children],tools=make('div','read-tools'),count=make('span','read-count'),search=make('input','read-search');
    count.setAttribute('role','status');
    search.type='search';search.placeholder=kind==='thread'?t('Find in posts','Mesajlarda ara'):review?t('Find a reviewer or title','Yazar veya anime ara'):t('Find a topic','Konu ara');
    search.setAttribute('aria-label',search.placeholder);
    const label=review?t('Reviews','İncelemeler'):kind==='thread'?t('Discussion','Tartışma'):t('Forums','Forumlar');
    const h=make('h1','',kind==='review'?t('Review','İnceleme'):title||label);
    if (series && kind!=='review') main.append(make('b','read-section',label));
    main.append(h);
    let verdict='';
    const filters=make('div','read-filter'),bar=make('div','read-bar');
    if (startTopic) tools.append(startTopic);
    if (kind==='thread') {const poll=topicPoll(id);if (poll) main.append(poll);}
    if (base && review) tools.append(reviewAction(base.split('/')[2],title));
    if (kind==='reviews' && all.length) {
      for (const [key,name] of [['',labels[7]],['recommended',t('Recommended','Önerilen')],['mixed-feelings',t('Mixed','Karışık')],['not-recommended',t('Not recommended','Önerilmeyen')],['other',t('Other','Diğer')]]) {
        const n=key?all.filter(row=>row.dataset.kind===key).length:all.length;
        if (!n) continue;
        const b=action(name+'  '+n,()=>{verdict=key;filter();},key);
        b.dataset.verdict=key;filters.append(b);
        if (key) {const part=make('i',key);part.style.flex=n;bar.append(part);}
      }
      main.append(bar,filters);
    }
    function indexText(el) {
      if (review) return fold([...el.querySelectorAll('.read-name,.read-title')].map(text).join(' '));
      if (kind!=='thread') return fold(text(el));
      const visible=el.cloneNode(true);
      for (const hidden of visible.querySelectorAll('details')) hidden.remove();
      return fold(text(visible));
    }
    const words=all.map(indexText);
    const clear=make('div','read-empty',t('No matches on this page.','Bu sayfada eşleşme yok.'));
    if (all.length) clear.append(action(t('Reset','Sıfırla'),()=>{search.value=verdict='';filter();search.focus();}));
    else clear.textContent=startTopic?t('No topics yet.','Henüz konu yok.'):t('No reviews yet.','Henüz inceleme yok.');
    function filter() {
      const phrase=fold(search.value);let n=0;
      for (const b of filters.children) b.setAttribute('aria-pressed',String(b.dataset.verdict===verdict));
      all.forEach((el,i)=>{
        el.hidden=!!((verdict && el.dataset.kind!==verdict) || (phrase&&!words[i].includes(phrase)));
        if (!el.hidden)n++;
      });
      count.textContent=n+' / '+all.length+t(' on this page',' bu sayfada');
      clear.hidden=!!n;
      [...jump.children].forEach((item,i)=>item.hidden=all[i].hidden);
    }
    search.oninput=filter;filter();
    const turns=pageTurns(content);
    if (kind!=='review') {
      tools.append(search,count);if (turns.childElementCount) tools.append(turns.cloneNode(true));main.append(tools);
    }
    if (kind==='thread') {
      forumWriter(id,title,feed,tools,post=>{
        feed.append(post);all.push(post);words.push(indexText(post));
        search.value='';filter();
        post.focus({preventScroll:true});post.scrollIntoView({block:'center'});
      });
      feed.addEventListener('click',e=>{
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button!==0) return;
        const url=malURL(e.target.closest('a'));
        if (!url || !/^\/forum\/?$/.test(url.pathname) || url.searchParams.get('topicid')!==id ||
            url.searchParams.get('goto')!=='post') return;
        const post=all.find(el=>el.dataset.message===url.searchParams.get('id'));
        if (!post) return;
        e.preventDefault();
        if (post.hidden) {search.value='';filter();}
        post.focus({preventScroll:true});post.scrollIntoView({block:'start'});
      });
      const first=action(t('First post ↑','İlk mesaj ↑'),()=>scroller.scrollTo(0,0));
      const last=action(t('Last on page ↓','Sayfa sonu ↓'),()=>all.filter(a=>!a.hidden).at(-1)?.scrollIntoView({block:'end'}));
      side.append(first,last);
    }
    const original=action(review?t('Review tools on MAL ↗','MAL inceleme araçları ↗'):t('Forum tools on MAL ↗','MAL forum araçları ↗'),()=>$('#profile-native').click());
    side.append(original,jump);
    main.append(clear,feed,turns);
    page.append(side,main);
    configurePortal(ctx,new Map());showPortal(ctx);
  }
  // Catalog records only contain what this page offers. Keep the original
  // slug for subpages and use the same normalized favorite as the list grid.
  function catalogExtras(row,el,link) {
    const href=safePath(link).replace(/\/$/,'');
    row.base=href.startsWith(row.url+'/') && href.split('/').length===4?href:'';
    const info=text(el.querySelector('.prodsrc .info,.info,.information'));
    row.episodes=Number(info.match(/(\d+)\s*eps?\b/i)?.[1]) || 0;
    row.minutes=Number(info.match(/(\d+)\s*min\b/i)?.[1]) || 0;
    row.hasTrailer=!!row.base && safePath(el.querySelector('.video a[href]'))===row.base+'/video';
    row.summary=text(el.querySelector('.synopsis .preline,.synopsis p')).replace(/\s*\[Written by MAL Rewrite\]$/i,'');
    row.members=Number(text(el.querySelector('.js-members')).replaceAll(',','')) || 0;
    const studio=[...el.querySelectorAll('.property')].find(v=>/^studios?:?$/i.test(text(v.querySelector('.caption'))));
    row.studio=studio?[...studio.querySelectorAll('.item')].map(text).filter(Boolean).join(', '):'';
    row.search=fold([row.title,row.group,row.studio,row.sub,...(row.genres||[])].join(' '));
  }

  function additionalPages(busy) {
    // Only read an additional MAL page in response to an explicit request.
    // Parse in an inert template so no player, banner or tracker loads with it.
    return function extra(btn,route,consume,summaryId) {
      if (busy.has(btn)) return;
      const task=new AbortController(),label=btn.textContent;
      busy.set(btn,task);btn.disabled=true;btn.textContent=t('Loading…','Yükleniyor…');
      requestMAL(route,task.signal,'text').then(html=>{
        if (task.signal.aborted) return;
        const tmp=document.createElement('template');tmp.innerHTML=html;
        const doc=tmp.content;
        const og=doc.querySelector('meta[property="og:url"]')?.content;
        if (nativeGate(doc) || og && animePath(og)!==route.split('?')[0] &&
            !(summaryId && animePath(og).startsWith('/anime/'+summaryId+'/'))) throw Error();
        if (!consume(doc.querySelector('#content') || doc,doc)) throw Error();
      }).catch(()=>{
        if (!task.signal.aborted) {
          const note=t('Unavailable here. Open the MAL page.','Buradan yüklenemedi. MAL sayfasını açabilirsin.');
          const feedback=btn.closest('section,dialog')?.querySelector('[role="status"]');
          if (feedback) feedback.textContent=note;else message(note);
        }
      }).finally(()=>{
        if (busy.get(btn)===task) busy.delete(btn);
        btn.disabled=false;btn.textContent=label;
      });
    };
  }
  function trailerPlayer(clips,videoPath,busy,extra,temporary=false) {
    const film=make('dialog','show-player');
    film.setAttribute('aria-label',t('Trailers','Fragmanlar'));
    const close=action('',stopFilm,'close-film');close.innerHTML=icon('close');close.setAttribute('aria-label',t('Close','Kapat'));
    const filmHead=make('div','section-head'),screen=make('div','show-screen'),choices=make('div','show-choices');
    const filmTitle=make('h2',''),outside=make('a','profile-all',t('Watch on YouTube ↗','YouTube’da izle ↗'));
    outside.rel='noopener noreferrer';outside.target='_blank';
    const filmNav=make('div','show-nav'),loadClips=action(t('More trailers','Diğer fragmanlar'),()=>extra(loadClips,videoPath,doc=>{
      const more=animeTrailers(doc);
      if (!more.length) return false;
      for (const item of more) if (!clips.some(c=>c.id===item.id)) clips.push(item);
      loadClips.hidden=true;drawClips();return true;
    }),'profile-all');
    const filmStatus=make('span','');filmStatus.setAttribute('role','status');
    filmNav.append(loadClips,anchor(videoPath,t('All videos on MAL ↗','MAL’daki tüm videolar ↗'),'profile-all'),filmStatus);
    filmHead.append(filmTitle,outside,close);film.append(filmHead,screen,choices,filmNav);app.append(film);
    let now='';
    function drawClips() {
      choices.replaceChildren();
      for(const clip of clips) {
        const button=action(clip.title,()=>play(clip));
        button.setAttribute('aria-pressed',String(clip.id===now));choices.append(button);
      }
      filmStatus.textContent='';
    }
    function play(clip) {
      if (!film.open) film.showModal();
      now=clip.id;filmTitle.textContent=clip.title;
      const frame=make('iframe','');frame.title=clip.title;frame.referrerPolicy='strict-origin-when-cross-origin';
      frame.allow='autoplay; fullscreen; picture-in-picture';frame.allowFullscreen=true;
      frame.src='https://www.youtube-nocookie.com/embed/'+clip.id+'?autoplay=1';
      screen.replaceChildren(frame);
      outside.href='https://www.youtube.com/watch?v='+clip.id;
      drawClips();
    }
    film.onclick=e=>{if (e.target===film) {
      const r=film.getBoundingClientRect();
      if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) stopFilm();
    }};
    function stopFilm() {
      screen.replaceChildren();busy.get(loadClips)?.abort();
      if (film.open) film.close();
    }
    film.oncancel=e=>{e.preventDefault();stopFilm();};
    film.onclose=()=>{if (!film.open) {stopFilm();if (temporary) film.remove();}};
    loadClips.hidden=temporary;
    return {play,stopFilm};
  }

  // One preview layer, independent of transforms, clipped rails and virtual rows.
  function quickPreviews(reader) {
    let active,delay,leave,hold,suppress,returning=false,ready=false,player;
    const busy=new Map(),extra=additionalPages(busy),updated=new Map(),details=new Map();
    const scope=previewOnly?document:app;
    function shelf() {
      for (const card of app.querySelectorAll('.quick-card'))
        card.classList.toggle('is-favorite',favorites.has(Number(card.dataset.anime)));
      if (active) {markHeart(active.heart,active.row);active.heart.disabled=!ready;}
    }
    function show() {
      if (!ready) loadFavorites().finally(()=>{ready=true;shelf();});
    }
    function close(returnFocus=false) {
      clearTimeout(delay);clearTimeout(leave);clearTimeout(hold);
      if (!active) return;
      const {view,button,card,observer,tooltip}=active;
      if (tooltip) tooltip.removeAttribute('data-mpg-covered');
      active=null;observer.disconnect();host.removeAttribute('data-preview-open');
      for (const task of busy.values()) task.abort();
      view.remove();
      if (button!==card) button.setAttribute('aria-expanded','false');
      if (returnFocus && button.isConnected) {
        returning=true;button.focus({preventScroll:true});returning=false;
      }
    }
    function place() {
      if (!active) return;
      const {view,card}=active;
      if (!card.isConnected || !card.getClientRects().length) return close();
      const rect=(card.querySelector('.cover-face') || card).getBoundingClientRect();
      const width=view.offsetWidth,height=view.offsetHeight;
      const right=rect.right+width<=innerWidth-12, fits=right || rect.left>width+12;
      // Keep the next poster reachable when scanning across a row.
      if (card.closest('.tile,.home-strip,.collection-strip,.credit-item,.catalog-grid,.shelf,.gallery')) {
        const down=innerHeight-rect.bottom,up=rect.top;
        const room=height+10-Math.min(rect.height*.18,68);
        if (Math.max(down,up)>=room) {
          view.dataset.edge='below';
          view.style.left=Math.max(10,Math.min(innerWidth-width-10,rect.left+(rect.width-width)/2))+'px';
          view.style.top=(down>=room?Math.min(innerHeight-height-10,rect.bottom-2):Math.max(10,rect.top-height+2))+'px';
          return;
        }
      }
      view.dataset.edge=fits?(right?'right':'left'):'below';
      view.style.left=(fits?Math.max(10,Math.min(innerWidth-width-10,right?rect.right-2:rect.left-width+2)):(innerWidth-width)/2)+'px';
      view.style.top=(fits?Math.max(10,Math.min(innerHeight-height-10,rect.top+(rect.height-height)/2)):innerHeight-height-10)+'px';
    }
    function open(card,button,source,pin) {
      clearTimeout(delay);clearTimeout(leave);
      if (active?.card===card) {active.pinned ||= pin;return;}
      if (!card.isConnected || app.hidden || root.querySelector('dialog[open]') || hasDialog() || drag || dial?.moving) return;
      close();show();
      const row={...source,...details.get(source.id)};
      if (row.base && row.base.split('/').length!==4) row.base='';
      if (row.summary && fold(row.summary)===fold(row.title)) row.summary='';
      const view=make('section','quick-view'),head=make('div','quick-top'),links=make('div','quick-links');
      const exit=action('×',()=>close(true),'quick-close');
      exit.setAttribute('aria-label',t('Close','Kapat'));
      const heart=action('',()=>toggleFavorite(normalize({
        anime_id:row.id,anime_title:row.original||row.title,anime_title_eng:row.eng,anime_image_path:row.images[0],anime_score_val:row.mal,
        anime_season:{year:row.year},anime_media_type_string:row.format||row.group,anime_num_episodes:row.episodes,anime_total_members:row.members,
        genres:(row.rawGenres||row.genres||[]).map(name=>({name}))
      })),'quick-heart');
      heart.innerHTML=icon('heart');
      const score=Number(row.mal);
      head.append(make('strong','',[score?'★ '+score.toFixed(2):'',row.type||row.group,row.year||'',
        row.episodes?row.episodes+t(row.episodes===1?' episode':' episodes',' bölüm'):'',
        row.minutes?row.minutes+t(' min',' dk'):''].filter(Boolean).join('  ·  ')),exit);
      if (innerWidth<=600) {
        const cover=card.querySelector('img.art.ready') || (previewOnly && card.querySelector('img'));
        if (cover?.naturalWidth && covers(cover.currentSrc).length) {
          const thumb=make('img','quick-thumb');thumb.alt='';thumb.src=cover.currentSrc;
          view.append(thumb);
        }
      }
      view.append(head,anchor('/anime/'+row.id,row.title,'quick-title'));
      if (row.studio) view.append(make('b','quick-studio',row.studio));
      const genres=row.genres?.slice(0,4).join(' · ');
      if (genres || row.sub && !row.rank) view.append(make('small','',genres||row.sub));
      if (match && !state.saved && row.status && !state.duet) {
        const line=make('div','quick-progress',[owner,labels[row.status],row.watched+'/'+(row.episodes||'?'),row.score?'★ '+row.score:''].filter(Boolean).join('  ·  '));
        if (row.episodes) line.style.setProperty('--watched',Math.min(100,100*row.watched/row.episodes)+'%');
        view.append(line);
      }
      const info=make('div','quick-info');
      view.append(info);
      if (row.members) view.append(make('small','',fmt.format(row.members)+t(' members',' üye')));
      const listLabel=()=>updated.get(row.id)||t('My list','Listem');
      if (reader) {
        const edit=action(listLabel(),()=>editEntry(row,reader,next=>{
          updated.set(row.id,labels[next.status]+' · '+next.watched+(next.score?' · '+next.score+'★':''));
          edit.textContent=listLabel();
          if (match && reader.toLowerCase()===owner.toLowerCase() && items.has(row.id)) {
            items.set(row.id,{...items.get(row.id),...next,updated:Math.floor(Date.now()/1000)});refresh();
          }
        }),'quick-edit');
        links.append(edit);
      } else links.append(anchor('/login.php',t('Log in','Giriş yap'),'quick-edit'));
      links.append(heart);
      const shortcuts=make('div','quick-shortcuts');
      function drawInfo() {
        info.replaceChildren();shortcuts.replaceChildren();
        if (row.summary) {
          const copy=make('p','',row.summary);copy.tabIndex=0;info.append(copy);
        } else {
          const more=action(t('Synopsis & more','Özet ve detaylar'),()=>{
            if (active?.view!==view) return;
            active.pinned=true;
            extra(more,'/anime/'+row.id,(content,doc)=>{
              if (active?.view!==view) return false;
              const info=animeInfo(doc,row.id);
              if (!info?.summary || !new RegExp('^/anime/'+row.id+'/[^/]+$').test(info.base)) return false;
              const data={summary:info.summary,base:info.base,hasTrailer:!!content.querySelector('a[href$="/video"]') || !!info.clips.length};
              for (const key of ['mal','format','type','members','year','episodes','genres','rawGenres'])
                if (Array.isArray(info.row[key])?info.row[key].length:info.row[key]) data[key]=info.row[key];
              const studio=info.field('Studios');
              if (studio && !studio.startsWith('None found')) data.studio=studio;
              details.set(row.id,data);
              close();open(card,button,source,true);
              active?.view.querySelector('p')?.focus({preventScroll:true});
              return true;
            },row.id);
          },'quick-more');
          info.append(more);
        }
        if (row.hasTrailer && row.base) {
          const trailer=action(t('Trailer','Fragman'),()=>{
            if (active?.view!==view) return;
            active.pinned=true;
            const route=row.base+'/video';
            extra(trailer,route,doc=>{
              const clips=animeTrailers(doc);
              if (!clips.length || active?.view!==view || root.querySelector('dialog[open]')) return false;
              player=trailerPlayer(clips,route,busy,extra,true);
              player.play(clips[0]);return true;
            });
          },'quick-trailer');
          shortcuts.append(trailer);
        }
        if (row.base) shortcuts.append(anchor(row.base+'/reviews',t('Reviews','İncelemeler')));
        shortcuts.append(anchor('/forum/?animeid='+row.id,t('Discuss','Tartış')));
      }
      drawInfo();
      links.append(shortcuts);
      const note=make('div','quick-note');note.setAttribute('role','status');
      view.append(links,note);
      view.setAttribute('aria-label',row.title);
      const observer=new ResizeObserver(place);
      const tooltip=previewOnly && card.closest('tr')?.querySelector('.hoverinfo[id="sinfo'+row.id+'"]');
      if (tooltip) tooltip.setAttribute('data-mpg-covered','');
      if (previewOnly) host.setAttribute('data-preview-open','');
      active={view,button,card,heart,row,pinned:pin,observer,tooltip};
      app.append(view);
      if (button!==card) button.setAttribute('aria-expanded','true');
      markHeart(heart,row);heart.disabled=!ready;
      place();observer.observe(card);observer.observe(view);
      view.onpointerenter=()=>clearTimeout(leave);
      view.onpointerleave=depart;
      view.onfocusin=()=>clearTimeout(leave);
      if (pin) exit.focus({preventScroll:true});
    }
    function wrap(row,link) {
      const card=make('div','quick-card');
      card.dataset.anime=row.id;
      card.classList.toggle('is-favorite',favorites.has(row.id));
      const button=action('•••',()=>active?.card===card&&active.pinned?close(true):open(card,button,row,true),'quick-open');
      button.setAttribute('aria-label',t('Quick view','Hızlı bakış')+' · '+row.title);
      button.setAttribute('aria-expanded','false');link.removeAttribute('title');
      card.append(link,button);return card;
    }
    function locate(target) {
      if (app.hasAttribute('data-picking')||!target?.closest || target.closest('dialog,.quick-view,.backdrop')) return;
      const card=previewOnly?nativeCover(target):target.closest('.quick-card,a,button.blade,.show-key,#stack,.seed');
      if (!card) return;
      const img=card.id==='stack'?card.lastElementChild:card.querySelector('img');
      const row=previewOnly?entry(card,'anime'):artData.get(img);
      if (previewOnly && row && card.dataset.lContentType==='anime' && card.dataset.lContentId===String(row.id)) {
        const cells=card.closest('tr')?.cells;
        if (cells?.length===5 && cells[0].contains(card)) {
          row.summary=text(cells[1].querySelector('.pt4'));
          row.group=text(cells[2]);row.episodes=num(text(cells[3]));row.mal=num(text(cells[4]));
        }
      }
      if (!row?.title || !/^\/anime\/[1-9]\d{0,8}(?:\/[^/]+)?\/?$/.test(row.url) || +row.url.split('/')[2]!==Number(row.id)) return;
      return [card,card.querySelector('.quick-open')||card,row];
    }
    function depart() {
      clearTimeout(delay);clearTimeout(leave);
      if (!active || active.pinned || root.querySelector('dialog[open]')) return;
      leave=setTimeout(()=>{if (!active?.view.matches(':hover,:focus-within')) close();},170);
    }
    function enter(e) {
      if (returning || active?.pinned || e.buttons || e.pointerType && e.pointerType!=='mouse') return;
      const found=locate(e.target);
      if (!found || found[0].contains(e.relatedTarget) || dial?.moving) return;
      clearTimeout(delay);clearTimeout(leave);
      if (active?.card===found[0]) return;
      delay=setTimeout(()=>open(...found,false),found[0].classList.contains('quick-card')?210:360);
    }
    scope.addEventListener('pointerover',enter);
    scope.addEventListener('pointerout',e=>{
      const card=locate(e.target)?.[0];
      if (card && !card.contains(e.relatedTarget)) depart();
    });
    scope.addEventListener('focusin',e=>{
      if (returning || !e.target.matches(':focus-visible') || root.querySelector('dialog[open]')) return;
      const found=locate(e.target);
      if (found && !e.target.matches('.quick-open')) open(...found,false);
      else if (active && !active.card.contains(e.target) && !active.view.contains(root.activeElement)) close();
    });
    scope.addEventListener('keydown',e=>{
      if (!active || root.querySelector('dialog[open]')) return;
      if (e.key==='Escape') {close(true);e.stopImmediatePropagation();e.preventDefault();}
      else if (e.key==='ArrowDown' && e.altKey && active.card.contains(e.target)) {
        e.preventDefault();active.view.querySelector('.quick-close').focus();
      }
    },true);
    function startHold(e) {
      suppress=null;clearTimeout(delay);clearTimeout(hold);
      if (active && !active.card.contains(e.target) && !e.composedPath().includes(active.view) && !root.querySelector('dialog[open]')) close();
      if (e.pointerType!=='touch' || !e.isPrimary) return;
      const found=locate(e.target);
      if (!found || found[0].matches('.quick-card,.blade,.slide')) return;
      hold=setTimeout(()=>{
        open(...found,true);
        if (active?.card===found[0]) suppress=found[0];
      },430);
    }
    scope.addEventListener('pointerdown',startHold,true);
    for (const name of ['pointerup','pointercancel','pointermove'])
      scope.addEventListener(name,e=>{if(e.pointerType==='touch')clearTimeout(hold);},{passive:true});
    scope.addEventListener('contextmenu',e=>{if (suppress?.contains(e.target)) e.preventDefault();});
    scope.addEventListener('click',e=>{
      if (suppress?.contains(e.target)) {e.preventDefault();e.stopImmediatePropagation();}
      suppress=null;
    },true);
    scope.addEventListener('scroll',e=>{
      if (active && !e.target.contains(active.card)) return;
      if (!root.querySelector('dialog[open]')) close();
    },{capture:true,passive:true});
    window.addEventListener('resize',()=>close());
    window.addEventListener('pagehide',()=>{close();player?.stopFilm();});
    return {wrap,close,shelf,show,enter:e=>e.type==='pointerdown'?startHold(e):enter(e),escape(){if (!active) return false;close(true);return true;}};
  }
  // Each box owns its timer and request. Ignore even a cached response
  // if a newer search, a scope switch or closing the box superseded it.
  function latestSearch() {
    let timer,task;
    function cancel() {
      clearTimeout(timer);task?.abort();task=null;
    }
    function run(wait,path,format,accept,fail) {
      cancel();
      const current=task=new AbortController();
      timer=setTimeout(async()=>{
        try {
          const data=await requestMAL(path,current.signal,format);
          if (task===current) accept(data);
        } catch {if (task===current) fail();}
      },wait);
    }
    window.addEventListener('pagehide',cancel);
    return {cancel,run};
  }
  function prefixRows(data) {
    const rows=[];
    for (const item of data?.categories?.find(c=>c.type==='anime')?.items || []) {
      const id=Number(item.id),base=animePath(item.url),title=str(item.name),info=item.payload || {};
      if (!title || !Number.isSafeInteger(id) || id<1 || !new RegExp('^/anime/'+id+'(?:/[^/]+)?$').test(base)) continue;
      const year=num(info.start_year);
      rows.push({id,base,title,url:'/anime/'+id,year,group:str(info.media_type),mal:num(info.score),
        images:covers(item.image_url),sub:[str(info.media_type),year||''].filter(Boolean).join(' · ')});
    }
    return rows;
  }
  function resultPage(doc,year,offset) {
    const content=doc.querySelector('#content');
    if (!content || nativeGate(doc) || !content.querySelector('#advancedsearch')) throw Error();
    const seen=new Set(),rows=[];
    let beyond=false,known=false;
    for (const table of content.querySelectorAll('table')) {
      const headers=[...(table.rows[0]?.cells||[])].map(el=>text(el).replace(/\.$/,''));
      if (!headers.includes('Title') || !headers.includes('Score')) continue;
      for (const tr of [...table.rows].slice(1)) {
        const cell=key=>tr.cells[headers.indexOf(key)];
        const title=cell('Title')?.querySelector('a[href*="/anime/"]'),row=title && entry(title,'anime');
        if (!row || seen.has(row.id) || !text(title)) continue;
        seen.add(row.id);known=true;
        row.title=text(title);
        row.images=picture(tr.querySelector('a[href*="/anime/"] img'),'anime');
        row.mal=num(text(cell('Score')));row.episodes=num(text(cell('Eps')));
        row.members=num(text(cell('Members')).replaceAll(',',''));
        row.group=text(cell('Type'));
        row.summary=text(cell('Title').querySelector('.pt4'));
        const date=text(cell('Start Date')).match(/(?:^|[-/])(\d{4}|\d\d)$/)?.[1];
        if (date) {
          const pivot=year || new Date().getFullYear()-94;
          row.year=date.length===4?+date:pivot+((+date-pivot%100+100)%100);
          if (year && row.year>year) beyond=true;
        }
        if (year && row.year!==year) continue;
        row.sub=[row.group,row.year,row.episodes?row.episodes+t(' eps',' bölüm'):''].filter(Boolean).join(' · ');
        rows.push(row);
      }
    }
    if (!known && !/no titles that matched|no (?:anime|results) (?:were )?found/i.test(text(content))) throw Error();
    let next=0;
    if (!beyond) for (const link of content.querySelectorAll('a[href*="show="]')) {
      const url=new URL(link.getAttribute('href'),location.origin+'/anime.php');
      if (url.origin===location.origin && url.pathname==='/anime.php' && Number(url.searchParams.get('show'))===offset+50) next=offset+50;
    }
    return {rows,next};
  }
  function catalogPoster(row) {
    const link=anchor(row.url,'','shelf-link'),face=make('div','cover-face');
    face.append(poster(row));link.title=row.title;
    if (row.rank) face.append(make('span','rank-number',String(row.rank)));
    if (row.mal) face.append(ratingStyle(make('small','rating-tag','★ '+row.mal.toFixed(2)),row.mal));
    link.append(face,make('b','',row.title));
    if (row.sub && !row.role) link.append(make('small','',row.sub));
    return previews.wrap(row,link);
  }
  // Google Fonts family names only. Local matching never sends what the user
  // types to Google. Resolve to one exact family before requesting a stylesheet.
  function fontNames() {
    return 'ABeeZee|ADLaM Display|AR One Sans|Abel|Abhaya Libre|Aboreto|Abril Fatface|Abyssinica SIL|Aclonica|Acme|Actor|Adamina|Advent Pro|Afacad|Afacad Flux|Agbalumo|Agdasima|Agrave Pro|Agu Display|Aguafina Script|Akatab|Akaya Kanadaka|Akaya Telivigala|Akronim|Akshar|Akt|Aladin|Alan Sans|Alata|Alatsi|Albert Sans|Aldrich|Alef|Alegreya|Alegreya SC|Alegreya Sans|Alegreya Sans SC|Aleo|Alex Brush|Alexandria|Alfa Slab One|Alice|Alien Block|Alike|Alike Angular|Alkalami|Alkatra|Allan|Allerta|Allerta Stencil|Allison|Allkin|Allura|Almarai|Almendra|Almendra Display|Almendra SC|Alumni Sans|Alumni Sans Collegiate One|Alumni Sans Inline One|Alumni Sans Pinstripe|Alumni Sans SC|Alyamama|Amarante|Amaranth|Amarna|Amatic SC|Amethysta|Amiko|Amiri|Amiri Quran|Amita|Anaheim|Ancizar Sans|Ancizar Serif|Andada Pro|Andika|Anek Bangla|Anek Devanagari|Anek Gujarati|Anek Gurmukhi|Anek Kannada|Anek Latin|Anek Malayalam|Anek Odia|Anek Tamil|Anek Telugu|Angkor|Annapurna SIL|Annie Use Your Telescope|Anonymous Pro|Anta|Antic|Antic Didone|Antic Slab|Anton|Anton SC|Antonio|Anuphan|Anybody|Aoboshi One|Arapey|Arbutus|Arbutus Slab|Architects Daughter|Archivo|Archivo Black|Archivo Narrow|Are You Serious|Aref Ruqaa|Aref Ruqaa Ink|Arima|Arimo|Arizonia|Armata|Arsenal|Arsenal SC|Artifika|Arvo|Arya|Asap|Asap Condensed|Asap Sharp|Asar|Asimovian|Asset|Assistant|Asta Sans|Astloch|Asul|Athiti|Atkinson Hyperlegible|Atkinson Hyperlegible Mono|Atkinson Hyperlegible Next|Atma|Atomic Age|Aubrey|Audiowide|Autour One|Average|Average Sans|Averia Gruesa Libre|Averia Libre|Averia Sans Libre|Averia Serif Libre|Azeret Mono|B612|B612 Mono|BBH Bartle|BBH Bogle|BBH Hegarty|BIZ UDGothic|BIZ UDMincho|BIZ UDPGothic|BIZ UDPMincho|BJCree|Babylonica|Bacasime Antique|Bad Script|Badeen Display|Bagel Fat One|Bahiana|Bahianita|Bai Jamjuree|Bakbak One|Ballet|Baloo 2|Baloo Bhai 2|Baloo Bhaijaan 2|Baloo Bhaina 2|Baloo Chettan 2|Baloo Da 2|Baloo Paaji 2|Baloo Tamma 2|Baloo Tammudu 2|Baloo Thambi 2|Balsamiq Sans|Balthazar|Bangers|Barlow|Barlow Condensed|Barlow Semi Condensed|Barriecito|Barrio|Basic|Baskervville|Baskervville SC|Battambang|Baumans|Bayon|Be Vietnam Pro|Beau Rivage|Bebas Neue|Beiruti|Belanosima|Belgrano|Bellefair|Belleza|Bellota|Bellota Text|BenchNine|Benne|Bentham|Berkshire Swash|Besley|Betania Patmos|Betania Patmos GDL|Betania Patmos In|Betania Patmos In GDL|Beth Ellen|Bevan|BhuTuka Expanded One|Big Shoulders|Big Shoulders Inline|Big Shoulders Stencil|Bigelow Rules|Bigshot One|Bilbo|Bilbo Swash Caps|BioRhyme|BioRhyme Expanded|Birthstone|Birthstone Bounce|Biryani|Bitcount|Bitcount Grid Double|Bitcount Grid Double Ink|Bitcount Grid Single|Bitcount Grid Single Ink|Bitcount Ink|Bitcount Prop Double|Bitcount Prop Double Ink|Bitcount Prop Single|Bitcount Prop Single Ink|Bitcount Single|Bitcount Single Ink|Bitter|Black And White Picture|Black Han Sans|Black Ops One|Blaka|Blaka Hollow|Blaka Ink|Blinker|Bodoni Moda|Bodoni Moda SC|Bokor|Boldonse|Bona Nova|Bona Nova SC|Bonbon|Bonheur Royale|Boogaloo|Borel|Bowlby One|Bowlby One SC|Bpmf Huninn|Bpmf Iansui|Bpmf Zihi Kai Std|Braah One|Brawler|Bree Serif|Bricolage Grotesque|Bruno Ace|Bruno Ace SC|Brygada 1918|Bubblegum Sans|Bubbler One|Buda|Buenard|Bungee|Bungee Hairline|Bungee Inline|Bungee Outline|Bungee Shade|Bungee Spice|Bungee Tint|Butcherman|Butterfly Kids|Bytesized|Caacupe One|Cabin|Cabin Condensed|Cabin Sketch|Cactus Classical Serif|Caesar Dressing|Cagliostro|Cairo|Cairo Play|Cal Sans|Caladea|Calistoga|Calligraffitti|Cambay|Cambo|Candal|Cantarell|Cantata One|Cantora One|Caprasimo|Capriola|Caramel|Carattere|Cardo|Carlito|Carme|Carrois Gothic|Carrois Gothic SC|Carter One|Cascadia Code|Cascadia Mono|Castoro|Castoro Titling|Catamaran|Caudex|Cause|Caveat|Caveat Brush|Cedarville Cursive|Ceviche One|Chakra Petch|Changa|Changa One|Chango|Charis SIL|Charm|Charmonman|Chathura|Chau Philomene One|Chela One|Chelsea Market|Chenla|Cherish|Cherry Bomb One|Cherry Cream Soda|Cherry Swash|Chewy|Chicle|Chilanka|Chiron GoRound TC|Chiron Hei HK|Chiron Sung HK|Chivo|Chivo Mono|Chocolate Classical Sans|Chokokutai|Chonburi|Cinzel|Cinzel Decorative|Clarity City|Clicker Script|Climate Crisis|Coda|Codystar|Coiny|Combo|Comfortaa|Comforter|Comforter Brush|Comic Neue|Comic Relief|Coming Soon|Comme|Commissioner|Concert One|Condiment|Content|Contrail One|Convergence|Cookie|Copse|Coral Pixels|Corben|Corinthia|Cormorant|Cormorant Garamond|Cormorant Infant|Cormorant SC|Cormorant Unicase|Cormorant Upright|Cossette Texte|Cossette Titre|Courgette|Courier Prime|Cousine|Coustard|Covered By Your Grace|Crafty Girls|Creepster|Crete Round|Crimson Pro|Crimson Text|Croissant One|Crushed|Cuprum|Cute Font|Cutive|Cutive Mono|DM Mono|DM Sans|DM Serif Display|DM Serif Text|Dai Banna SIL|Damion|Dancing Script|Danfo|Dangrek|Darker Grotesque|Darumadrop One|Datatype|David Libre|Dawning of a New Day|Days One|Dekko|Dela Gothic One|Delicious Handrawn|Delius|Delius Swash Caps|Delius Unicase|Della Respira|Denk One|Devonshire|Dhurjati|Didact Gothic|Diphylleia|Diplomata|Diplomata SC|Do Hyeon|Dokdo|Domine|Donegal One|Dongle|Doppio One|Dorsa|Dosis|DotGothic16|Doto|Dr Sugiyama|Duru Sans|DynaPuff|Dynalight|EB Garamond|Eagle Lake|East Sea Dokdo|Eater|Economica|Eczar|Edu AU VIC WA NT Arrows|Edu AU VIC WA NT Dots|Edu AU VIC WA NT Guides|Edu AU VIC WA NT Hand|Edu AU VIC WA NT Pre|Edu NSW ACT Cursive|Edu NSW ACT Foundation|Edu NSW ACT Hand Pre|Edu QLD Beginner|Edu QLD Hand|Edu SA Beginner|Edu SA Hand|Edu TAS Beginner|Edu VIC WA NT Beginner|Edu VIC WA NT Hand|Edu VIC WA NT Hand Pre|El Messiri|Electrolize|Elms Sans|Elsie|Elsie Swash Caps|Emblema One|Emilys Candy|Encode Sans|Encode Sans Condensed|Encode Sans Expanded|Encode Sans SC|Encode Sans Semi Condensed|Encode Sans Semi Expanded|Engagement|Englebert|Enriqueta|Ephesis|Epilogue|Epunda Sans|Epunda Slab|Erica One|Esteban|Estedad|Estonia|Euphoria Script|Ewert|Exile|Exo|Exo 2|Expletus Sans|Explora|Faculty Glyphic|Fahkwang|Familjen Grotesk|Fanwood Text|Farro|Farsan|Fascinate|Fascinate Inline|Faster One|Fasthand|Fauna One|Faustina|Federant|Federo|Felipa|Fenix|Festive|Figtree|Finger Paint|Finlandica Headline|Finlandica Text|Fira Code|Fira Mono|Fira Sans|Fira Sans Condensed|Fira Sans Extra Condensed|Firjar|Fjalla One|Fjord One|Flamenco|Flavors|Fleur De Leah|Flow Block|Flow Circular|Flow Rounded|Foldit|Fondamento|Fontdiner Swanky|Forum|Fragment Mono|Francois One|Frank Ruhl Libre|Fraunces|Freckle Face|Fredericka the Great|Fredoka|Freehand|Freeman|Fresca|Frijole|Fruktur|Fugaz One|Fuggles|Funnel Display|Funnel Sans|Fustat|Fuzzy Bubbles|GFS Didot|GFS Neohellenic|Ga Maamli|Gabarito|Gabriela|Gaegu|Gafata|Gajraj One|Galada|Galdeano|Galindo|Gamja Flower|Gantari|Gasoek One|Gayathri|Geist|Geist Mono|Geist Pixel|Gelasio|Gemunu Libre|Genos|Gentium Book Plus|Gentium Plus|Geo|Geologica|Geom|Geomini|Georama|Geostar|Geostar Fill|Germania One|Gideon Roman|Gidole|Gidugu|Gilda Display|Girassol|Give You Glory|Glass Antiqua|Glegoo|Gloock|Gloria Hallelujah|Glory|Gluten|Goblin One|Gochi Hand|Goldman|Golos Text|Google Sans|Google Sans Code|Google Sans Flex|Gorditas|Gothic A1|Gotu|Goudy Bookletter 1911|Gowun Batang|Gowun Dodum|Graduate|Grand Hotel|Grandiflora One|Grandstander|Grape Nuts|Gravitas One|Great Vibes|Grechen Fuemen|Grenze|Grenze Gotisch|Grey Qo|Griffy|Gruppo|Gudea|Gugi|Gulzar|Gupter|Gurajada|Gveret Levin|Gwendolyn|Habibi|Hachi Maru Pop|Hahmlet|Halant|Hammersmith One|Hanalei|Hanalei Fill|Handjet|Handlee|Hanken Grotesk|Hanuman|Happy Monkey|Harmattan|Headland One|Hedvig Letters Sans|Hedvig Letters Serif|Heebo|Henny Penny|Hepta Slab|Herr Von Muellerhoff|Hi Melody|Hibur Mono|Hina Mincho|Hind|Hind Guntur|Hind Madurai|Hind Mysuru|Hind Siliguri|Hind Vadodara|Holtwood One SC|Homemade Apple|Homenaje|Honk|Host Grotesk|Hubballi|Hubot Sans|Huninn|Hurricane|IBM Plex Mono|IBM Plex Sans|IBM Plex Sans Arabic|IBM Plex Sans Condensed|IBM Plex Sans Devanagari|IBM Plex Sans Hebrew|IBM Plex Sans JP|IBM Plex Sans KR|IBM Plex Sans Thai|IBM Plex Sans Thai Looped|IBM Plex Serif|IM Fell DW Pica|IM Fell DW Pica SC|IM Fell Double Pica|IM Fell Double Pica SC|IM Fell English|IM Fell English SC|IM Fell French Canon|IM Fell French Canon SC|IM Fell Great Primer|IM Fell Great Primer SC|Iansui|Ibarra Real Nova|Iceberg|Iceland|Idiqlat|Imbue|Imperial Script|Imprima|Inclusive Sans|Inconsolata|Inder|Indie Flower|Ingrid Darling|Inika|Inknut Antiqua|Inria Sans|Inria Serif|Inspiration|Instrument Sans|Instrument Serif|Intel One Mono|Inter|Inter Tight|Iosevka Charon|Iosevka Charon Mono|Irish Grover|Island Moments|Isometra|Istok Web|Italiana|Italianno|Itim|Jacquard 12|Jacquard 12 Charted|Jacquard 24|Jacquard 24 Charted|Jacquarda Bastarda 9|Jacquarda Bastarda 9 Charted|Jacques Francois|Jacques Francois Shadow|Jaini|Jaini Purva|Jaldi|Jaro|Jersey 10|Jersey 10 Charted|Jersey 15|Jersey 15 Charted|Jersey 20|Jersey 20 Charted|Jersey 25|Jersey 25 Charted|JetBrains Mono|Jim Nightshade|Joan|Jockey One|Jolly Lodger|Jomhuria|Jomolhari|Josefin Sans|Josefin Slab|Jost|Joti One|Jua|Judson|Julee|Julius Sans One|Junge|Jura|Just Another Hand|Just Me Again Down Here|K2D|Kablammo|Kadwa|Kaisei Decol|Kaisei HarunoUmi|Kaisei Opti|Kaisei Tokumin|Kalam|Kalnia|Kalnia Glaze|Kameron|Kanchenjunga|Kanit|Kantumruy Pro|Kapakana|Karantina|Karla|Karla Tamil Inclined|Karla Tamil Upright|Karma|Katibeh|Kaushan Script|Kavivanar|Kavoon|Kay Pho Du|Kdam Thmor Pro|Keania One|Kedebideri|Kelly Slab|Kenia|Khand|Khmer|Khula|Kings|Kirang Haerang|Kite One|Kiwi Maru|Klee One|Knewave|KoHo|Kodchasan|Kode Mono|Koh Santepheap|Kolker Brush|Konkhmer Sleokchher|Kosugi|Kosugi Maru|Kotta One|Koulen|Kranky|Kreon|Kripa|Kristi|Krona One|Krub|Kufam|Kulim Park|Kumar One|Kumar One Outline|Kumbh Sans|Kurale|LINE Seed JP|LXGW Marker Gothic|LXGW WenKai Mono TC|LXGW WenKai TC|La Belle Aurore|Labrada|Lacquer|Laila|Lakki Reddy|Lalezar|Lancelot|Langar|Lateef|Lato|Lavishly Yours|League Gothic|League Script|League Spartan|Leckerli One|Ledger|Lekton|Lemon|Lemonada|Lexend|Lexend Deca|Lexend Exa|Lexend Giga|Lexend Mega|Lexend Peta|Lexend Tera|Lexend Zetta|Libertinus Keyboard|Libertinus Math|Libertinus Mono|Libertinus Sans|Libertinus Serif|Libertinus Serif Display|Libre Barcode 128|Libre Barcode 128 Text|Libre Barcode 39|Libre Barcode 39 Extended|Libre Barcode 39 Extended Text|Libre Barcode 39 Text|Libre Barcode EAN13 Text|Libre Baskerville|Libre Bodoni|Libre Caslon Condensed|Libre Caslon Display|Libre Caslon Text|Libre Franklin|Licorice|Life Savers|Lilex|Lilita One|Lily Script One|Limelight|Linden Hill|Linefont|Lisu Bosa|Liter|Literata|Liu Jian Mao Cao|Livvic|Lobster|Lobster Two|Londrina Outline|Londrina Shadow|Londrina Sketch|Londrina Solid|Long Cang|Lora|Love Light|Love Ya Like A Sister|Loved by the King|Lovers Quarrel|Luckiest Guy|Lugrasimo|Lumanosimo|Lunasima|Lusitana|Lustria|Luxurious Roman|Luxurious Script|M PLUS 1|M PLUS 1 Code|M PLUS 1p|M PLUS 2|M PLUS Code Latin|M PLUS Rounded 1c|M PLUS U|Ma Shan Zheng|Macondo|Macondo Swash Caps|Mada|Madimi One|Magra|Maiden Orange|Maitree|Major Mono Display|Mako|Mali|Mallanna|Maname|Mandali|Manjari|Manrope|Mansalva|Manuale|Manufacturing Consent|Marcellus|Marcellus SC|Marck Script|Margarine|Marhey|Markazi Text|Marko One|Marmelad|Martel|Martel Sans|Martian Mono|Marvel|Matangi|Mate|Mate SC|Matemasie|Maven Pro|McLaren|Mea Culpa|Meddon|MedievalSharp|Medula One|Meera Inimai|Megrim|Meie Script|Menbere|Meow Script|Merienda|Merriweather|Merriweather Sans|Metal|Metal Mania|Metamorphous|Metrophobic|Michroma|Micro 5|Micro 5 Charted|Milonga|Miltonian|Miltonian Tattoo|Mina|Mingzat|Miniver|Miranda Sans|Miriam Libre|Mirza|Miss Fajardose|Mitr|Mochiy Pop One|Mochiy Pop P One|Modak|Modern Antiqua|Moderustic|Mogra|Mohave|Moirai One|Molengo|Molle|Momo Signature|Momo Trust Display|Momo Trust Sans|Mona Sans|Monda|Monofett|Monomakh|Monomaniac One|Monoton|Monsieur La Doulaise|Montaga|Montagu Slab|MonteCarlo|Montenegrin Gothic One|Montez|Montserrat|Montserrat Alternates|Montserrat Underline|Moo Lah Lah|Mooli|Moon Dance|Moul|Moulpali|Mountains of Christmas|Mouse Memoirs|Mozilla Headline|Mozilla Text|Mr Bedfort|Mr Dafoe|Mr De Haviland|Mrs Saint Delafield|Mrs Sheppards|Ms Madi|Mukta|Mukta Mahee|Mukta Malar|Mukta Vaani|Mulish|Murecho|MuseoModerno|My Soul|Mynerve|Mystery Quest|NTR|Nabla|Namdhinggo|Nanum Brush Script|Nanum Gothic|Nanum Gothic Coding|Nanum Myeongjo|Nanum Pen Script|Narnoor|Nata Sans|National Park|Neonderthaw|Nerko One|Neucha|Neuton|New Amsterdam|New Rocker|New Tegomin|News Cycle|Newsreader|Niconne|Niramit|Nixie One|Nobile|Nokora|Norican|Nosifer|Notable|Nothing You Could Do|Noticia Text|Noto Color Emoji|Noto Emoji|Noto Kufi Arabic|Noto Music|Noto Naskh Arabic|Noto Nastaliq Urdu|Noto Rashi Hebrew|Noto Sans|Noto Sans Adlam|Noto Sans Adlam Unjoined|Noto Sans Anatolian Hieroglyphs|Noto Sans Arabic|Noto Sans Armenian|Noto Sans Avestan|Noto Sans Balinese|Noto Sans Bamum|Noto Sans Bassa Vah|Noto Sans Batak|Noto Sans Bengali|Noto Sans Bhaiksuki|Noto Sans Brahmi|Noto Sans Buginese|Noto Sans Buhid|Noto Sans Canadian Aboriginal|Noto Sans Carian|Noto Sans Caucasian Albanian|Noto Sans Chakma|Noto Sans Cham|Noto Sans Cherokee|Noto Sans Chorasmian|Noto Sans Coptic|Noto Sans Cuneiform|Noto Sans Cypriot|Noto Sans Cypro Minoan|Noto Sans Deseret|Noto Sans Devanagari|Noto Sans Display|Noto Sans Duployan|Noto Sans Egyptian Hieroglyphs|Noto Sans Elbasan|Noto Sans Elymaic|Noto Sans Ethiopic|Noto Sans Georgian|Noto Sans Glagolitic|Noto Sans Gothic|Noto Sans Grantha|Noto Sans Gujarati|Noto Sans Gunjala Gondi|Noto Sans Gurmukhi|Noto Sans HK|Noto Sans Hanifi Rohingya|Noto Sans Hanunoo|Noto Sans Hatran|Noto Sans Hebrew|Noto Sans Imperial Aramaic|Noto Sans Indic Siyaq Numbers|Noto Sans Inscriptional Pahlavi|Noto Sans Inscriptional Parthian|Noto Sans JP|Noto Sans Javanese|Noto Sans KR|Noto Sans Kaithi|Noto Sans Kannada|Noto Sans Kawi|Noto Sans Kayah Li|Noto Sans Kharoshthi|Noto Sans Khmer|Noto Sans Khojki|Noto Sans Khudawadi|Noto Sans Lao|Noto Sans Lao Looped|Noto Sans Lepcha|Noto Sans Limbu|Noto Sans Linear A|Noto Sans Linear B|Noto Sans Lisu|Noto Sans Lycian|Noto Sans Lydian|Noto Sans Mahajani|Noto Sans Malayalam|Noto Sans Mandaic|Noto Sans Manichaean|Noto Sans Marchen|Noto Sans Masaram Gondi|Noto Sans Math|Noto Sans Mayan Numerals|Noto Sans Medefaidrin|Noto Sans Meetei Mayek|Noto Sans Mende Kikakui|Noto Sans Meroitic|Noto Sans Miao|Noto Sans Modi|Noto Sans Mongolian|Noto Sans Mono|Noto Sans Mro|Noto Sans Multani|Noto Sans Myanmar|Noto Sans NKo|Noto Sans NKo Unjoined|Noto Sans Nabataean|Noto Sans Nag Mundari|Noto Sans Nandinagari|Noto Sans New Tai Lue|Noto Sans Newa|Noto Sans Nushu|Noto Sans Ogham|Noto Sans Ol Chiki|Noto Sans Old Hungarian|Noto Sans Old Italic|Noto Sans Old North Arabian|Noto Sans Old Permic|Noto Sans Old Persian|Noto Sans Old Sogdian|Noto Sans Old South Arabian|Noto Sans Old Turkic|Noto Sans Oriya|Noto Sans Osage|Noto Sans Osmanya|Noto Sans Pahawh Hmong|Noto Sans Palmyrene|Noto Sans Pau Cin Hau|Noto Sans PhagsPa|Noto Sans Phoenician|Noto Sans Psalter Pahlavi|Noto Sans Rejang|Noto Sans Runic|Noto Sans SC|Noto Sans Samaritan|Noto Sans Saurashtra|Noto Sans Sharada|Noto Sans Shavian|Noto Sans Siddham|Noto Sans SignWriting|Noto Sans Sinhala|Noto Sans Sogdian|Noto Sans Sora Sompeng|Noto Sans Soyombo|Noto Sans Sundanese|Noto Sans Sunuwar|Noto Sans Syloti Nagri|Noto Sans Symbols|Noto Sans Symbols 2|Noto Sans Syriac|Noto Sans Syriac Eastern|Noto Sans Syriac Western|Noto Sans TC|Noto Sans Tagalog|Noto Sans Tagbanwa|Noto Sans Tai Le|Noto Sans Tai Tham|Noto Sans Tai Viet|Noto Sans Takri|Noto Sans Tamil|Noto Sans Tamil Supplement|Noto Sans Tangsa|Noto Sans Telugu|Noto Sans Thaana|Noto Sans Thai|Noto Sans Thai Looped|Noto Sans Tifinagh|Noto Sans Tirhuta|Noto Sans Ugaritic|Noto Sans Vai|Noto Sans Vithkuqi|Noto Sans Wancho|Noto Sans Warang Citi|Noto Sans Yi|Noto Sans Zanabazar Square|Noto Serif|Noto Serif Ahom|Noto Serif Armenian|Noto Serif Balinese|Noto Serif Bengali|Noto Serif Devanagari|Noto Serif Display|Noto Serif Dives Akuru|Noto Serif Dogra|Noto Serif Ethiopic|Noto Serif Georgian|Noto Serif Grantha|Noto Serif Gujarati|Noto Serif Gurmukhi|Noto Serif HK|Noto Serif Hebrew|Noto Serif Hentaigana|Noto Serif JP|Noto Serif KR|Noto Serif Kannada|Noto Serif Khitan Small Script|Noto Serif Khmer|Noto Serif Khojki|Noto Serif Lao|Noto Serif Makasar|Noto Serif Malayalam|Noto Serif Myanmar|Noto Serif NP Hmong|Noto Serif Old Uyghur|Noto Serif Oriya|Noto Serif Ottoman Siyaq|Noto Serif SC|Noto Serif Sinhala|Noto Serif TC|Noto Serif Tamil|Noto Serif Tangut|Noto Serif Telugu|Noto Serif Thai|Noto Serif Tibetan|Noto Serif Todhri|Noto Serif Toto|Noto Serif Vithkuqi|Noto Serif Yezidi|Noto Traditional Nushu|Noto Znamenny Musical Notation|Nova Cut|Nova Flat|Nova Mono|Nova Oval|Nova Round|Nova Script|Nova Slim|Nova Square|Numans|Nunito|Nunito Sans|Nuosu SIL|Odibee Sans|Odor Mean Chey|Offside|Oi|Ojuju|Old Standard TT|Oldenburg|Ole|Oleo Script|Oleo Script Swash Caps|Onest|Oooh Baby|Open Sans|Oranienbaum|Orbit|Orbitron|Oregano|Orelega One|Orienta|Original Surfer|Oswald|Outfit|Over the Rainbow|Overlock|Overlock SC|Overpass|Overpass Mono|Ovo|Oxanium|Oxygen|Oxygen Mono|PT Mono|PT Sans|PT Sans Caption|PT Sans Narrow|PT Serif|PT Serif Caption|Pacifico|Padauk|Padyakke Expanded One|Palanquin|Palanquin Dark|Palette Mosaic|Pangolin|Paprika|Parastoo|Parisienne|Parkinsans|Passero One|Passion One|Passions Conflict|Pathway Extreme|Pathway Gothic One|Patrick Hand|Patrick Hand SC|Pattaya|Patua One|Pavanam|Paytone One|Peddana|Peralta|Permanent Marker|Petemoss|Petit Formal Script|Petrona|Phetsarath|Philosopher|Phudu|Piazzolla|Piedra|Pinyon Script|Pirata One|Pixelify Sans|Plaster|Platypi|Play|Playball|Playfair|Playfair Display|Playfair Display SC|Playpen Sans|Playpen Sans Arabic|Playpen Sans Deva|Playpen Sans Hebrew|Playpen Sans Thai|Playwrite AR|Playwrite AR Guides|Playwrite AT|Playwrite AT Guides|Playwrite AU NSW|Playwrite AU NSW Guides|Playwrite AU QLD|Playwrite AU QLD Guides|Playwrite AU SA|Playwrite AU SA Guides|Playwrite AU TAS|Playwrite AU TAS Guides|Playwrite AU VIC|Playwrite AU VIC Guides|Playwrite BE VLG|Playwrite BE VLG Guides|Playwrite BE WAL|Playwrite BE WAL Guides|Playwrite BR|Playwrite BR Guides|Playwrite CA|Playwrite CA Guides|Playwrite CL|Playwrite CL Guides|Playwrite CO|Playwrite CO Guides|Playwrite CU|Playwrite CU Guides|Playwrite CZ|Playwrite CZ Guides|Playwrite DE Grund|Playwrite DE Grund Guides|Playwrite DE LA|Playwrite DE LA Guides|Playwrite DE SAS|Playwrite DE SAS Guides|Playwrite DE VA|Playwrite DE VA Guides|Playwrite DK Loopet|Playwrite DK Loopet Guides|Playwrite DK Uloopet|Playwrite DK Uloopet Guides|Playwrite ES|Playwrite ES Deco|Playwrite ES Deco Guides|Playwrite ES Guides|Playwrite FR Moderne|Playwrite FR Moderne Guides|Playwrite FR Trad|Playwrite FR Trad Guides|Playwrite GB J|Playwrite GB J Guides|Playwrite GB S|Playwrite GB S Guides|Playwrite HR|Playwrite HR Guides|Playwrite HR Lijeva|Playwrite HR Lijeva Guides|Playwrite HU|Playwrite HU Guides|Playwrite ID|Playwrite ID Guides|Playwrite IE|Playwrite IE Guides|Playwrite IN|Playwrite IN Guides|Playwrite IS|Playwrite IS Guides|Playwrite IT Moderna|Playwrite IT Moderna Guides|Playwrite IT Trad|Playwrite IT Trad Guides|Playwrite MX|Playwrite MX Guides|Playwrite NG Modern|Playwrite NG Modern Guides|Playwrite NL|Playwrite NL Guides|Playwrite NO|Playwrite NO Guides|Playwrite NZ|Playwrite NZ Basic|Playwrite NZ Basic Guides|Playwrite NZ Guides|Playwrite PE|Playwrite PE Guides|Playwrite PL|Playwrite PL Guides|Playwrite PT|Playwrite PT Guides|Playwrite RO|Playwrite RO Guides|Playwrite SK|Playwrite SK Guides|Playwrite TZ|Playwrite TZ Guides|Playwrite US Modern|Playwrite US Modern Guides|Playwrite US Trad|Playwrite US Trad Guides|Playwrite VN|Playwrite VN Guides|Playwrite ZA|Playwrite ZA Guides|Pliant|Plus Jakarta Sans|Pochaevsk|Podkova|Poetsen One|Poiret One|Poller One|Poltawski Nowy|Poly|Pompiere|Ponnala|Ponomar|Pontano Sans|Poor Story|Poppins|Port Lligat Sans|Port Lligat Slab|Potta One|Pragati Narrow|Praise|Prata|Preahvihear|Press Start 2P|Pridi|Princess Sofia|Prociono|Prompt|Prosto One|Protest Guerrilla|Protest Revolution|Protest Riot|Protest Strike|Proza Libre|Public Sans|Puppies Play|Puritan|Purple Purse|Qahiri|Quando|Quantico|Quattrocento|Quattrocento Sans|Questrial|Quicksand|Quintessential|Qwigley|Qwitcher Grypen|REM|Racing Sans One|Radio Canada|Radio Canada Big|Radley|Rajdhani|Rakkas|Raleway|Raleway Dots|Ramabhadra|Ramaraja|Rambla|Rammetto One|Rampart One|Ramsina|Ranchers|Rancho|Ranga|Rasa|Rationale|Ravi Prakash|Readex Pro|Recursive|Red Hat Display|Red Hat Mono|Red Hat Text|Red Rose|Redacted|Redacted Script|Redaction|Redaction 10|Redaction 100|Redaction 20|Redaction 35|Redaction 50|Redaction 70|Reddit Mono|Reddit Sans|Reddit Sans Condensed|Redressed|Reem Kufi|Reem Kufi Fun|Reem Kufi Ink|Reenie Beanie|Reggae One|Rethink Sans|Revalia|Rhodium Libre|Ribeye|Ribeye Marrow|Righteous|Risque|Road Rage|Roboto|Roboto Condensed|Roboto Flex|Roboto Mono|Roboto Serif|Roboto Slab|Rochester|Rock 3D|Rock Salt|RocknRoll One|Rokkitt|Romanesco|Ropa Sans|Rosario|Rosarivo|Rouge Script|Rowdies|Rozha One|Rubik|Rubik 80s Fade|Rubik Beastly|Rubik Broken Fax|Rubik Bubbles|Rubik Burned|Rubik Dirt|Rubik Distressed|Rubik Doodle Shadow|Rubik Doodle Triangles|Rubik Gemstones|Rubik Glitch|Rubik Glitch Pop|Rubik Iso|Rubik Lines|Rubik Maps|Rubik Marker Hatch|Rubik Maze|Rubik Microbe|Rubik Mono One|Rubik Moonrocks|Rubik Pixels|Rubik Puddles|Rubik Scribble|Rubik Spray Paint|Rubik Storm|Rubik Vinyl|Rubik Wet Paint|Ruda|Rufina|Ruge Boogie|Ruluko|Rum Raisin|Ruslan Display|Russo One|Ruthie|Ruwudu|Rye|SN Pro|STIX Two Math|STIX Two Text|SUSE|SUSE Mono|Sacramento|Sahitya|Sail|Saira|Saira Condensed|Saira Extra Condensed|Saira Semi Condensed|Saira Stencil|Salsa|Sanchez|Sancreek|Sankofa Display|Sansation|Sansita|Sansita Swashed|Sarabun|Sarala|Sarina|Sarpanch|Sassy Frass|Satisfy|Savate|Sawarabi Gothic|Sawarabi Mincho|Scada|Scheherazade New|Schibsted Grotesk|Schoolbell|Science Gothic|Scope One|Scoutie Sans|Seaweed Script|Secular One|Sedan|Sedan SC|Sedgwick Ave|Sedgwick Ave Display|Sekuya|Sen|Send Flowers|Sevillana|Seymour One|Shadows Into Light|Shadows Into Light Two|Shafarik|Shalimar|Shantell Sans|Shanti|Share|Share Tech|Share Tech Mono|Shippori Antique|Shippori Antique B1|Shippori Mincho|Shippori Mincho B1|Shizuru|Shojumaru|Short Stack|Shrikhand|Siemreap|Sigmar|Sigmar One|Signika|Signika Negative|Silkscreen|Simonetta|Single Day|Sintony|Sirin Stencil|Sirivennela|Six Caps|Sixtyfour|Sixtyfour Convergence|Skranji|Slabo 13px|Slabo 27px|Slackey|Slackside One|Smokum|Smooch|Smooch Sans|Smythe|Sniglet|Snippet|Snowburst One|Sofadi One|Sofia|Sofia Sans|Sofia Sans Condensed|Sofia Sans Extra Condensed|Sofia Sans Semi Condensed|Solitreo|Solway|Sometype Mono|Song Myung|Sono|Sonsie One|Sora|Sorts Mill Goudy|Sour Gummy|Source Code Pro|Source Sans 3|Source Serif 4|Space Grotesk|Space Mono|Special Elite|Special Gothic|Special Gothic Condensed One|Special Gothic Expanded One|Spectral|Spectral SC|Spicy Rice|Spinnaker|Spirax|Splash|Spline Sans|Spline Sans Mono|Squada One|Square Peg|Sree Krushnadevaraya|Sriracha|Srisakdi|Staatliches|Stack Sans Headline|Stack Sans Notch|Stack Sans Text|Stalemate|Stalinist One|Stardos Stencil|Stick|Stick No Bills|Stint Ultra Condensed|Stint Ultra Expanded|Stoke|Story Script|Strait|Strichpunkt Sans|Style Script|Stylish|Sue Ellen Francisco|Suez One|Sulphur Point|Sumana|Sunflower|Sunshiney|Supermercado One|Sura|Suranna|Suravaram|Suwannaphum|Swanky and Moo Moo|Syncopate|Syne|Syne Mono|Syne Tactile|TASA Explorer|TASA Orbiter|Tac One|Tagesschrift|Tai Heritage Pro|Tajawal|Tangerine|Tapestry|Taprom|Tauri|Taviraj|Teachers|Teko|Tektur|Telex|Tenali Ramakrishna|Tenor Sans|Text Me One|Texturina|Thasadith|The Girl Next Door|The Nautigal|Tienne|TikTok Sans|Tillana|Tilt Neon|Tilt Prism|Tilt Warp|Timmana|Tinos|Tiny5|Tiny5 Duo|Tiro Bangla|Tiro Devanagari Hindi|Tiro Devanagari Marathi|Tiro Devanagari Sanskrit|Tiro Gurmukhi|Tiro Kannada|Tiro Tamil|Tiro Telugu|Tirra|Titan One|Titillium Web|Tomorrow|Tourney|Trade Winds|Train One|Triodion|Trirong|Trispace|Trocchi|Trochut|Truculenta|Trykker|Tsukimi Rounded|Tuffy|Tulpen One|Turret Road|Twinkle Star|Ubuntu|Ubuntu Condensed|Ubuntu Mono|Ubuntu Sans|Ubuntu Sans Mono|Uchen|Ultra|Unbounded|Uncial Antiqua|Underdog|Unica One|UnifrakturCook|UnifrakturMaguntia|Unkempt|Unlock|Unna|UoqMunThenKhung|Updock|Urbanist|VT323|Valley Sans|Vampiro One|Varela|Varela Round|Varta|Vast Shadow|Vazirmatn|Vend Sans|Vesper Libre|Viaoda Libre|Vibes|Vibur|Victor Mono|Vidaloka|Viga|Vina Sans|Voces|Volkhov|Vollkorn|Vollkorn SC|Voltaire|Vujahday Script|WDXL Lubrifont JP N|WDXL Lubrifont SC|WDXL Lubrifont TC|Waiting for the Sunrise|Wallpoet|Walter Turncoat|Warnes|Water Brush|Waterfall|Wavefont|Wellfleet|Wendy One|Whisper|WindSong|Winky Rough|Winky Sans|Wire One|Wittgenstein|Wix Madefor Display|Wix Madefor Text|Work Sans|Workbench|Xanh Mono|Xmind|Yaldevi|Yanone Kaffeesatz|Yantramanav|Yarndings 12|Yarndings 12 Charted|Yarndings 20|Yarndings 20 Charted|Yatra One|Yellowtail|Yeon Sung|Yeseva One|Yesteryear|Yomogi|Young Serif|Yrsa|Ysabeau|Ysabeau Infant|Ysabeau Office|Ysabeau SC|Yuji Boku|Yuji Hentaigana Akari|Yuji Hentaigana Akebono|Yuji Mai|Yuji Syuku|Yusei Magic|Yuyu|Yuyu Short|ZCOOL KuaiLe|ZCOOL QingKe HuangYou|ZCOOL XiaoWei|Zain|Zalando Sans|Zalando Sans Expanded|Zalando Sans SemiExpanded|Zen Antique|Zen Antique Soft|Zen Dots|Zen Kaku Gothic Antique|Zen Kaku Gothic New|Zen Kurenaido|Zen Loop|Zen Maru Gothic|Zen Old Mincho|Zen Tokyo Zoo|Zeyada|Zhi Mang Xing|Zilla Slab|Zilla Slab Highlight'.split('|');
  }
  function appearance() {
    const palette={
      bg:['#100e0d',t('Background','Arka plan')],glow:['#432311',t('Ambient glow','Ortam ışığı')],
      panel:['#1d1814',t('Panels','Paneller')],field:['#16120f',t('Inputs','Giriş alanları')],
      text:['#fff7f0',t('Body text','Metin')],title:['#fff6ec',t('Headings','Başlıklar')],
      muted:['#dec4ad',t('Details','Detaylar')],line:['#956d4f',t('Borders','Kenarlıklar')],
      accent:['#ffa14f',t('Buttons','Düğmeler')],link:['#ffbd81',t('Links & focus','Bağlantı ve odak')],
      score:['#ffda84',t('Scores','Puanlar')],heart:['#ffac5a',t('Favorites','Favoriler')],
      progress:['#ff9138',t('Progress','İlerleme')],runes:['#ffbf73',t('Runes','Rünler')]
    };
    const defaults=Object.fromEntries(Object.entries(palette).map(([k,[value]])=>[k,value]));
    const key='appearance',stored=decode(setting(key)),colors={...defaults};
    for (const k of Object.keys(colors)) if (/^#[0-9a-f]{6}$/i.test(stored?.colors?.[k])) colors[k]=stored.colors[k];
    let families,liveFont='',sheet,editor;
    function family(raw) {
      families ||= fontNames();
      return families.find(name=>name.toLowerCase()===raw.trim().replace(/\s+/g,' ').toLowerCase());
    }
    let titleSheet,activeTitle='',dockEscape;
    window.addEventListener('keydown',e=>{
      if (e.key==='Escape'&&dockEscape&&app.querySelector('.ws-dock')) {
        e.preventDefault();e.stopImmediatePropagation();dockEscape();
      }
    },true);
    const loadedFont=typeof stored?.font==='string' && family(stored.font) || '';
    function hexContrast(hex) {
      const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      return .2126*r+.7152*g+.0722*b;
    }
    function paint(values) {
      const keys=[];
      for (const [name,base] of Object.entries(defaults)) {
        const val=values[name];app.style.setProperty('--look-'+name,val);
        if (val!==base) keys.push(name);
      }
      app.style.setProperty('--look-on',hexContrast(values.accent)>.179?'#100e0d':'#fff');
      app.dataset.look=keys.join(' ');
    }
    function loadFont(name,current=liveFont) {
      if (!name || name===current) return Promise.resolve(null);
      const link=document.createElement('link');
      link.rel='stylesheet';link.referrerPolicy='no-referrer';
      link.href='https://fonts.googleapis.com/css2?'+new URLSearchParams({family:name,display:'swap'});
      return new Promise((resolve,reject)=>{
        const fail=()=>{clearTimeout(timeout);link.remove();reject(Error('Font unavailable'));};
        const timeout=setTimeout(fail,14000);
        link.onerror=fail;
        link.onload=async()=>{
          try {
            const faces=await document.fonts.load('16px "'+name+'"','Aa');
            if (!faces.length) return fail();
            clearTimeout(timeout);resolve(link);
          } catch {fail();}
        };
        document.head.append(link);
      });
    }
    function setFont(name,link) {
      if (name===liveFont) {link?.remove();return;}
      sheet?.remove();sheet=link;liveFont=name;
      if (name) app.style.setProperty('--look-font','"'+name+'", "Segoe UI", sans-serif');
      else app.style.removeProperty('--look-font');
      app.toggleAttribute('data-font',!!name);
    }
    function setHeading(name,link) {
      if(name===activeTitle){link?.remove();return;}
      titleSheet?.remove();titleSheet=link;activeTitle=name;
      app.toggleAttribute('data-custom-heading',!!name);
      app.style.setProperty('--ws-custom','"'+name+'",sans-serif');
    }
    paint(colors);
    let savedFont=loadedFont;
    if (savedFont) loadFont(savedFont).then(link=>{
      if (savedFont===loadedFont) setFont(loadedFont,link);else link.remove();
    }).catch(()=>{if (savedFont===loadedFont) message(t('Font unavailable. Using system type.','Font yüklenemedi. Sistem yazı tipi kullanılıyor.'));});
    // MPG1 pins the wire order independently of the translated editor controls.
    const roles='bg glow panel field text title muted line accent link score heart progress runes'.split(' ');
    function encodeTheme(values,name) {
      const rgb=roles.map(k=>values[k].slice(1)).join('').match(/../g).map(v=>parseInt(v,16));
      const bytes=[...rgb,...new TextEncoder().encode(name)];
      return 'MPG1-'+seal(bytes);
    }
    function seal(bytes) {
      // CRC-16 detects copy errors, including truncated font names.
      let sum=65535;
      for (const byte of bytes) {
        sum^=byte<<8;
        for (let bit=0;bit<8;bit++) sum=((sum<<1)^((sum&32768)?4129:0))&65535;
      }
      return btoa(String.fromCharCode(...bytes,sum>>8,sum&255)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    }
    function readTheme(code) {
      if (typeof code!=='string'||!/^MPG1-[\w-]{59,240}$/.test(code)) return;
      try {
        const data=Uint8Array.from(atob(code.slice(5).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
        const name=new TextDecoder('utf-8',{fatal:true}).decode(data.slice(roles.length*3,-2));
        if (name && family(name)!==name) return;
        const values={...defaults};
        roles.forEach((k,i)=>values[k]='#'+Array.from(data.slice(i*3,i*3+3),v=>v.toString(16).padStart(2,'0')).join(''));
        if (encodeTheme(values,name)===code) return {values,name};
      } catch { /* Ignore malformed imports without mutating the draft. */ }
    }
    // MPG2 keeps the MPG1 payload intact. Append fields to a new version, never reorder them.
    const scenes=['classic','crown','sakura','tokyo','frost','eclipse','grimoire','manga','ocean','plain','nostalgia'];
    const faces={inherit:'inherit',serif:'Georgia, serif',book:'Palatino Linotype, Georgia, serif',mono:'Consolas, monospace',
      narrow:'Impact, Haettenschweiler, sans-serif',round:'Trebuchet MS, sans-serif',modern:'Arial, sans-serif'};
    const schema={
      scene:scenes,air:['runes','embers','petals','rain','snow','stars','ink','bubbles','off','lanterns','constellations','butterflies','silk','orrery'],
      hover:['glass','flame','shine','holo','spark','ink','reflection','off'],
      cut:['classic','etched','petal','notch','ice','arch','book','panel','porthole'],
      finish:['natural','silver','sepia','vivid'],rim:['gilded','double','prism','line','dashed'],
      summon:['ritual','bloom','scan','wave','off'],heading:Object.keys(faces),body:Object.keys(faces),
      badge:['classic','ticket','diamond','stamp'],buttons:['classic','outline','solid','square'],
      radius:[5,0,24],gap:[18,4,42],size:[205,130,310],border:[1,0,6],depth:[20,0,60],
      blur:[0,0,20],shade:[10,0,90],angle:[125,0,360],panels:[96,50,100],frost:[0,0,20],
      speed:[100,30,200],count:[24,0,52],light:[70,0,100],travel:[35,0,100],
      weight:[700,400,900],scale:[100,85,130],spacing:[0,-2,5],titleSize:[100,80,140],threshold:[8,1,10],
      high:'#ffd584',low:'#c4d5e5',image:'',titleFont:''
    };
    const standard=Object.fromEntries(Object.entries(schema).map(([k,v])=>[k,Array.isArray(v)?v[0]:v]));
    function validStyle(value) {
      return Object.entries(schema).every(([key,rule])=>{
        const v=value?.[key];
        if (key==='image') return v===''||typeof v==='string'&&/^https:\/\/cdn\.myanimelist\.net\/images\/anime\/\d{1,6}\/\d{1,10}[lst]?\.(jpg|webp|png)$/.test(v);
        if (key==='titleFont') return v===''||typeof v==='string'&&v.length<=96&&family(v)===v;
        if (typeof rule==='string') return typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
        return typeof rule[0]==='string'?rule.includes(v):Number.isInteger(v)&&v>=rule[1]&&v<=rule[2];
      });
    }
    function pack(values,name,style) {
      const first=encodeTheme(values,name);
      if (!style||Object.keys(standard).every(k=>style[k]===standard[k])) return first;
      const data=JSON.stringify([first,...Object.keys(standard).map(k=>style[k])]);
      return 'MPG2-'+seal([...new TextEncoder().encode(data)]);
    }
    function unpack(code) {
      if (typeof code!=='string') return;
      if (code.startsWith('MPG1-')) {
        const theme=readTheme(code);
        if (theme) return {...theme,style:{...standard}};
      } else if (/^MPG2-[\w-]{60,1500}$/.test(code)) {
        try {
          const bin=atob(code.slice(5).replace(/-/g,'+').replace(/_/g,'/'));
          const fields=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(bin,c=>c.charCodeAt(0)).slice(0,-2)));
          if (!Array.isArray(fields)||fields.length!==Object.keys(standard).length+1) return;
          const theme=readTheme(fields[0]),style=Object.fromEntries(Object.keys(standard).map((k,i)=>[k,fields[i+1]]));
          if (theme&&validStyle(style)&&pack(theme.values,theme.name,style)===code) return {...theme,style};
        } catch { /* Unknown input stays outside the renderer. */ }
      }
    }
    function originals() {
      const items=[];
      function add(title,anime,tone,colors,style) {
        const values=Object.fromEntries(roles.map((k,i)=>[k,'#'+colors.split(' ')[i]]));
        const theme={values,name:'',style:{...standard,...style}};
        items.push({id:style.scene,title,anime,tone,author:'byDogukan',theme,code:pack(values,'',theme.style),picks:true});
      }
      add('Ashen Crown','Berserk','Gold','100d0b 623114 241911 17100a f9e8cd ffe1a2 d1b58d a77b42 f0b75c f8d496 ffe09a f5ab47 e79b44 ffab4b',
        {scene:'crown',air:'embers',hover:'flame',cut:'etched',heading:'serif',radius:2,gap:24,size:234,border:3,depth:35,spacing:1,buttons:'outline',badge:'diamond',count:39,light:89,high:'#ffdd93'});
      add('Sakura Dreams','Your Lie in April','Pink','261723 814156 402432 2e1927 fff1f3 ffe5ed e7bdc9 d493a6 ffb6cb ffcee1 ffd4ba ffa3cb f68cab ffe1ec',
        {scene:'sakura',air:'petals',hover:'shine',cut:'petal',rim:'double',summon:'bloom',heading:'book',body:'round',radius:15,size:188,border:2,gap:26,panels:80,frost:14,weight:500,speed:70,travel:74,badge:'ticket',high:'#ffbed9'});
      add('Neo Tokyo','Akira','Neon','04111a 133768 092335 071725 e1fcff 6cfcff a3cada 3596ae 41f8ed 80efff ffee69 ff527f ff4977 61eaff',
        {scene:'tokyo',air:'rain',hover:'holo',cut:'notch',rim:'prism',summon:'scan',heading:'narrow',body:'mono',finish:'vivid',radius:0,size:165,gap:10,border:2,spacing:1,depth:30,speed:168,count:52,panels:85,buttons:'square',badge:'ticket',high:'#44fff1',low:'#ff819f'});
      add('Frostbound','Vinland Saga','Blue','091d31 386282 153452 10253b e5faff eafcff b4d8ee 90cce2 a6eeff b8f1ff fff5c6 91ddff c6f4ff dbfbff',
        {scene:'frost',air:'snow',cut:'ice',hover:'glass',rim:'prism',summon:'wave',heading:'modern',radius:3,gap:19,depth:38,size:216,border:3,weight:500,spacing:2,panels:67,frost:18,buttons:'outline',count:44,high:'#aef8ff'});
      add('Eclipse','Hellsing Ultimate','Red','11080c 641220 250e17 1e0e10 ffe3e1 ffc7c1 e0aaa7 ad444b ff695f ffa29f ffbb99 ff454c f43848 ff6049',
        {scene:'eclipse',air:'stars',cut:'arch',hover:'spark',rim:'line',summon:'wave',heading:'serif',radius:1,size:251,gap:25,border:2,spacing:2,depth:42,count:32,speed:62,weight:800,badge:'diamond',high:'#ff998c',low:'#dc9797'});
      add('Grimoire','Frieren','Gold','141912 494327 26281a 1b1e13 f5efcf fce6a5 d3c5a1 a68a53 e5cc86 ffedaa ffd78a 9cd9ad 96d8bd f8d577',
        {scene:'grimoire',air:'runes',cut:'book',hover:'ink',heading:'book',body:'serif',finish:'sepia',radius:2,gap:21,border:4,depth:34,size:197,weight:500,titleSize:110,scale:107,buttons:'outline',badge:'stamp',speed:60,high:'#9de2b4'});
      add('Monochrome','Death Note','Monochrome','121212 414141 252525 181818 f6f6f6 ffffff c5c5c5 bdbdbd f5f5f5 ffffff eeeeee ffffff e0e0e0 eeeeee',
        {scene:'manga',air:'ink',cut:'panel',hover:'ink',rim:'dashed',summon:'scan',finish:'silver',heading:'narrow',body:'modern',badge:'stamp',radius:0,border:4,gap:12,size:176,weight:900,buttons:'square',depth:0,count:12,high:'#ffffff',low:'#c5c5c5'});
      add('Deep Ocean','A Lull in the Sea','Teal','04171f 075866 063342 042130 e5ffff bdfaff 9acdda 39a7b8 4ae7d0 89fbff f5eaa9 fcaa84 50f4d5 96fffa',
        {scene:'ocean',air:'bubbles',cut:'porthole',hover:'reflection',rim:'double',summon:'bloom',heading:'round',radius:19,border:2,gap:27,size:215,panels:72,frost:10,weight:600,depth:25,travel:95,count:27,speed:77,high:'#87ffee'});
      add('MAL Classic',t('Poster gallery','Afiş galerisi'),'Blue','e9edf5 f7f9fc ffffff ffffff 202738 16284b 50627d c4d0e5 2e51a2 244d9c 214386 c52b56 438444 6381b5',
        {scene:'nostalgia',air:'off',hover:'glass',summon:'ritual',rim:'gilded',heading:'modern',body:'modern',radius:2,gap:18,size:244,depth:7,panels:100,buttons:'square',high:'#225291',low:'#344b70'});
      return items;
    }
    // Original scenery shared by the thumbnails and the full viewport.
    function scenery(scene) {
      const art=make('div','atelier-art');
      const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
      let ink='';
      switch(scene) {
        case 'crown':
          ink='<path fill="#190f09" d="M0 470 180 290 210 370 300 310 700 560 900 320 1090 360 1200 210V640H0Z"/>'+
            repeat(13,i=>'<path transform="translate('+(788+i*32)+' '+(215-Math.sin(i/4)*97+i%3*27)+')" fill="#100d0b" stroke="#ac7436" d="M0 420V40L14 -35 29 40V430M8 58V80M20 58V80"/>')+
            '<g fill="none" stroke="#ffce75" stroke-width="3"><circle cx="118" cy="94" r="149"/><circle cx="118" cy="94" r="138"/><path d="M35 69 81 106 118 36 155 106 201 69 176 151H60ZM58 138H179M110 106l8-16 8 16-8 15Z"/></g>';break;
        case 'sakura':
          ink='<circle cx="944" cy="120" r="103" fill="#ffeee4" opacity=".55"/><path d="M0 426 210 289 352 401 571 210 746 402 1030 314 1200 438V640H0" fill="#522c47"/><path d="M-20 212Q65 54 315 13M38 142Q65 54 52 -10M66 106Q194 70 284 135M1200 310Q1132 129 980 12" stroke="#28101f" stroke-width="16" fill="none"/>'+
            repeat(85,i=>'<g fill="'+['#f795af','#ffdce2','#fff0eb'][i%3]+'" transform="translate('+(i<60?i*63%284:1200-i*39%190)+' '+(18+i*51%119)+') scale('+(0.38+i%6/7)+')">'+repeat(5,j=>'<ellipse cy="-9" rx="6" ry="10" transform="rotate('+j*72+')"/>')+'</g>');break;
        case 'tokyo':
          ink=repeat(26,i=>'<g transform="translate('+(i*49)+' '+(45+(i*127)%314)+')"><path fill="#04121d" stroke="#19afda" d="M0 610V0H46V610M22 0V-49"/>'+repeat(18,j=>'<path stroke="'+((i+j)%3?'#1ca8b8':'#ff477d')+'" stroke-width="4" d="M'+(6+j%3*13)+' '+(14+Math.floor(j/3)*14)+'h8"/>')+'</g>')+
            '<g fill="#07192a" stroke="#ff4276" stroke-width="4"><path d="M68 28h60v200H68Z"/><path d="M80 66h34L80 103M97 49v69M106 138v62m-25-45h34l-36 35"/></g>';break;
        case 'frost':
          ink=repeat(3,i=>'<g transform="translate('+(i*-94)+' '+(i*80)+')" fill="'+['#99d9f1','#4083a5','#132e4c'][i]+'">'+repeat(8,j=>'<path d="M'+j*185+' '+(20+j*173%236)+' l-228 390h484Z"/><path fill="#d7f8ff" d="M'+j*185+' '+(20+j*173%236)+'l-43 77 38-24 41 17Z"/>')+'</g>');break;
        case 'eclipse':
          ink='<circle cx="995" cy="141" r="131" fill="#ff2917"/><circle cx="991" cy="136" r="127" fill="#17090e" stroke="#ff7865" stroke-width="2"/>'+repeat(29,i=>'<path fill="#14080c" d="M'+i*45+' 600l22 -'+(130+i*51%182)+' 22 340Z"/>')+repeat(14,i=>'<path transform="translate('+(725+i*29)+' '+(72+i*67%213)+')" d="M-18 -4Q0 0 2 12Q5 0 18 -9L2 1Z"/>');break;
        case 'grimoire':
          ink=repeat(2,k=>'<g fill="none" stroke="#e8c478" transform="translate('+(k?1140:70)+' '+(k?495:99)+')">'+repeat(6,i=>'<circle r="'+(86+i*31)+'"/>')+repeat(24,i=>'<path transform="rotate('+i*15+')" d="M0 -117 15 -166 0 -187 -15 -166Z M0 -211V-236"/>')+'<path stroke-width="3" d="M0 -118 100 59H-100ZM0 118 100 -59H-100Z"/></g>');break;
        case 'manga':
          ink=repeat(126,i=>'<path fill="#eee" transform="translate(675 249) rotate('+i*2.86+')" d="M-8 -940 0 -'+(124+i*29%295)+' 11 -940Z"/>')+'<path stroke="white" stroke-width="12" d="M0 295 1200 42M251 0 75 640"/>';break;
        case 'nostalgia':
          ink='<path fill="#fff" d="M70 0H1130V640H70Z"/><path fill="#2e51a2" d="M70 61H1130V104H70Z"/>'+
            repeat(6,i=>'<g transform="translate(90 '+(130+88*i)+')"><rect width="1020" height="85" fill="'+(i%2?'#fff':'#e8effb')+'"/><path fill="#92a8d1" d="M14 9h47v67H14zM83 25h'+(124+i%3*65)+'v9H83zM83 48h300v6H83zM778 32h96v8h-96z"/></g>');
          break;
        case 'ocean':
          ink=repeat(14,i=>'<path fill="#8cfff4" opacity=".27" d="M'+i*108+' 0h'+(i%3*21+16)+'l-260 605Z"/>')+repeat(22,i=>'<path transform="translate('+(58+i*109%1140)+' '+(55+i*69%242)+') scale('+(0.4+i%5/4)+')" fill="#051e29" d="M-24 0Q0 -15 20 -2L33 -12V13L20 3Q0 16 -24 0"/>');break;
      }
      if (ink) art.innerHTML='<svg viewBox="0 0 1200 640" preserveAspectRatio="xMidYMin slice" width="100%" height="100%">'+ink+'</svg>';
      return art;
    }
    // One clock per visible field. Positions are in CSS pixels, independent of raster size.
    function nightField(layer,air,count) {
      const canvas=make('canvas','night-field'),c=canvas.getContext('2d');
      if(!c||!count)return;
      layer.append(canvas);
      const tau=Math.PI*2,{sin,cos}=Math;
      let w=0,h=0,dpr=1,t=0,frame=0,last=0,points=[],color='',speed=1,travel=0,lit=false;
      let mx=0,my=0,px=0,py=0,inside=false,reach=0,activeUntil=0,dust=null,glow=null;
      const dot=(x,y,r,a)=>{
        c.globalAlpha=a;c.beginPath();c.arc(x,y,r,0,tau);c.fill();
      };
      function spark(x,y,r,a) {
        c.globalAlpha=a*.68;c.drawImage(glow,x-r*8,y-r*8,r*16,r*16);
        dot(x,y,r,a);
        if(r>1.65) {
          c.globalAlpha=a*.67;c.lineWidth=.72;c.beginPath();
          c.moveTo(x-r*3.4,y);c.lineTo(x+r*3.4,y);c.moveTo(x,y-r*5);c.lineTo(x,y+r*5);c.stroke();
        }
      }
      function populate(){
        let seed=32719;
        const rand=()=>((seed=seed*16807%2147483647)/2147483647);
        const density=Math.sqrt(w*h/1050000)*Math.sqrt(count/24);
        const n=air==='constellations'?Math.min(122,72*density):Math.min(380,180*density);
        points=Array.from({length:Math.ceil(n)},()=>({
          u:rand(),v:rand(),p:rand()*tau,z:rand(),r:.48+1.68*rand()**4
        }));
        glow=document.createElement('canvas');glow.width=glow.height=64;
        const g=glow.getContext('2d'),halo=g.createRadialGradient(32,32,0,32,32,32);
        halo.addColorStop(0,color);halo.addColorStop(.22,color+'67');halo.addColorStop(1,color+'00');
        g.fillStyle=halo;g.fillRect(0,0,64,64);
        if(air!=='stars')return;
        // A fixed, ragged band of distant dust. Only foreground stars move.
        dust ||= make('canvas','night-field');
        if(!dust.isConnected)layer.prepend(dust);
        dust.width=canvas.width;dust.height=canvas.height;
        const b=dust.getContext('2d');
        b.scale(dpr,dpr);b.fillStyle=color;
        for(let i=0;i<Math.min(7800,3200*density);i++){
          const u=rand(),v=.91-.88*u+.065*sin(u*9)+.026*cos(u*16);
          const x=w*u,y=h*(i%3?v+(rand()+rand()+rand()-1.5)*.24:rand());
          if(i%31===0){
            const size=32+rand()*136;
            b.globalAlpha=.065;b.drawImage(glow,x-size,y-size,size*2,size*2);
          }else{
            const size=.52+rand()**4*1.23;
            b.globalAlpha=.18+rand()*.59;b.fillRect(x,y,size,size);
          }
        }
      }
      function starlight(){
        for(const s of points){
          const a=.54+.37*sin(t*(.45+s.z)+s.p);
          const x=s.u*w+(sin(t*.095+s.p)*travel*.38+(px/w-.5)*reach*18)*s.z;
          const y=s.v*h+(cos(t*.13+s.p)*travel*.26+(py/h-.5)*reach*15)*s.z;
          spark(x,y,s.r,a);
        }
        const age=(t+6.7)%9/1.65;
        if(age>=1)return;
        const k=Math.floor((t+6.7)/9),span=Math.min(410,w*.4);
        const x=w*(.45+(k*.38197)%.55)-age*span,y=h*(.045+(k*.2236)%.42)+age*span*.48;
        const tail=span*.36*sin(age*Math.PI),fade=c.createLinearGradient(x,y,x+tail,y-tail*.48);
        fade.addColorStop(0,color);fade.addColorStop(1,color+'00');
        c.globalAlpha=.86*sin(age*Math.PI);c.strokeStyle=fade;c.lineWidth=1.2;
        c.beginPath();c.moveTo(x,y);c.lineTo(x+tail,y-tail*.48);c.stroke();c.strokeStyle=color;
        spark(x,y,1.55,sin(age*Math.PI));
      }
      function links(){
        const link=Math.min(232,1.38*Math.sqrt(w*h/points.length));
        for(const s of points){
          const phase=t*(.092+.12*s.z)+s.p;
          let x=w*s.u+(14+travel)*sin(phase),y=h*s.v+(14+travel)*cos(phase*1.27);
          const dx=x-px,dy=y-py,a=Math.max(0,1-Math.hypot(dx,dy)/185)**2*reach;
          s.x=x+dx*a*.88;s.y=y+dy*a*.88;s.near=a;
        }
        c.lineWidth=.86;
        for(let i=0;i<points.length;i++){
          const s=points[i];
          for(let j=0;j<i;j++){
            const b=points[j],dx=b.x-s.x,dy=b.y-s.y,d2=dx*dx+dy*dy;
            if(d2>link*link)continue;
            const a=Math.min(1,(1-d2/(link*link))*(.55+.36*(s.near+b.near)));
            c.globalAlpha=a;c.beginPath();c.moveTo(s.x,s.y);c.lineTo(b.x,b.y);c.stroke();
            if((i+j)%9===0){
              const u=(t*.28+s.z+b.z)%1;
              spark(s.x+dx*u,s.y+dy*u,.98,a*sin(u*Math.PI));
            }
          }
        }
        for(const s of points)spark(s.x,s.y,1.12*s.r+.38,.73+.22*cos(t+s.p));
      }
      // A bundle of streamlines shares a moving spine, with a local bend under the pointer.
      function silk(){
        const span=Math.min(h,w*.75),steps=Math.min(146,Math.ceil(w/11));
        const strands=Math.ceil(5+count*.72);
        for(let k=0;k<3;k++){
          const phase=k*2.1+t*(.16+.035*k);
          const path=[];
          for(let i=0;i<=steps;i++){
            const u=i/steps,x=u*w;
            const y=h*(.16+k*.33)+span*(.14*sin(u*5+phase)+.073*cos(u*8-phase*.83));
            const bend=Math.max(0,1-((x-px)**2+(y-py)**2)/72000)**2*reach;
            path.push([x,y+(y-py)*.87*bend,span*(.027+.089*sin(phase+u*7)+.049*cos(u*12-phase))*(.62+travel/95)]);
          }
          for(let j=0;j<strands;j++){
            const f=2*j/(strands-1)-1;
            c.beginPath();
            for(const [x,y,width] of path)c.lineTo(x,y+f*width+f*f*span*.055*sin(x/w*10-phase+f*2));
            c.globalAlpha=(.09+.17*(1-f*f))*(k===1?.63:1);
            c.lineWidth=j%6===0?1.24:.72;c.stroke();
          }
          for(let i=k;i<points.length;i+=3){
            const s=points[i],u=(s.u+t*(.011+.022*s.z))%1,f=2*s.v-1;
            const j=Math.floor(u*steps),a=path[j],b=path[j+1],v=u*steps-j;
            const y=a[1]+(b[1]-a[1])*v+f*(a[2]+(b[2]-a[2])*v)+f*f*span*.055*sin(u*10-phase+f*2);
            c.globalAlpha=.25+.5*s.z;c.lineWidth=.69+s.z;
            c.beginPath();c.moveTo(u*w,y);c.lineTo(u*w+3+7*s.z,y+(b[1]-a[1])*(3+7*s.z)*steps/w);c.stroke();
            if(i%7===0)spark(u*w,y,1.36,.76);
          }
        }
      }
      function orrery(){
        for(const s of points)dot(w*s.u,h*s.v,s.r*.62,.32+.22*cos(t*.5+s.p));
        const dial=(cx,cy,r,sign)=>{
          c.save();c.translate(cx+(px/w-.5)*travel*reach,cy+(py/h-.5)*travel*reach);
          for(let k=0;k<6;k++){
            const radius=r*[.13,.31,.39,.64,.89,1][k];
            const angle=sign*(k*2.4+t*(k%2?-.035:.021)*(1+k*.27));
            c.save();c.rotate(angle);c.lineWidth=.85;c.globalAlpha=.39;
            c.beginPath();c.arc(0,0,radius,0,tau);c.stroke();
            c.beginPath();c.arc(0,0,radius+4,0,1.2+k*.4);c.globalAlpha=.74;c.stroke();
            if(k%2){
              const marks=(k+1)*Math.ceil(7+count*.5);
              c.globalAlpha=.51;c.beginPath();
              for(let j=0;j<marks;j++){
                const u=tau*j/marks,x=cos(u),y=sin(u),l=j%6?3:9;
                c.moveTo(x*radius,y*radius);c.lineTo(x*(radius-l),y*(radius-l));
              }
              c.stroke();
            }else{
              c.beginPath();c.moveTo(radius,0);c.lineTo(radius*.36,0);c.globalAlpha=.36;c.stroke();
              c.beginPath();c.arc(radius,0,6,0,tau);c.globalAlpha=.7;c.stroke();
            }
            spark(radius,0,k%2?1.42:2.1,.96);c.restore();
          }
          spark(0,0,3.6,1);c.restore();
        };
        const r=Math.min(w*.45,h*.53);
        dial(.84*w,.26*h,r,1);dial(.105*w,.82*h,r*.62,-1);
      }
      const draw={stars:starlight,constellations:links,silk,orrery}[air];
      function tick(now){
        frame=0;
        if(!w||!h||!canvas.isConnected||document.hidden)return;
        if(lit)frame=requestAnimationFrame(tick);
        const delta=now-last;
        if(lit&&last&&delta<(now<activeUntil?16:32))return;
        const dt=last?Math.min(.065,delta/1000):0;last=now;t+=dt*speed;
        const blend=1-Math.exp(-dt*6);
        px+=(mx-px)*blend;py+=(my-py)*blend;reach+=((inside?1:0)-reach)*blend;
        c.clearRect(0,0,w,h);c.fillStyle=c.strokeStyle=color;
        draw();
      }
      function wake(){
        if(!frame&&w&&h&&!document.hidden){last=0;frame=requestAnimationFrame(tick);}
      }
      function move(e){
        if(e.pointerType==='touch')return;
        activeUntil=performance.now()+650;mx=e.clientX;my=e.clientY;
        if(!inside&&reach<.02){px=mx;py=my;}
        inside=true;
      }
      function leave(){inside=false;activeUntil=performance.now()+500;}
      const resize=new ResizeObserver(([entry])=>{
        const box=entry.contentRect;
        w=box.width;h=box.height;
        if(!w||!h){leave();return;}
        dpr=Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(1750000/(w*h)),2100/Math.max(w,h));
        canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
        c.scale(dpr,dpr);populate();wake();
      });
      resize.observe(layer);
      app.addEventListener('pointermove',move,{passive:true});
      app.addEventListener('pointerleave',leave);
      document.addEventListener('visibilitychange',wake);
      return {
        update(v){
          speed=v.speed/100;travel=v.travel;lit=v.light>0;
          const tint=app.style.getPropertyValue('--look-runes').trim()||'#ffbf73';
          if(tint!==color){color=tint;if(w&&h)populate();}
          wake();
        },
        dispose(){
          cancelAnimationFrame(frame);resize.disconnect();
          app.removeEventListener('pointermove',move);app.removeEventListener('pointerleave',leave);
          document.removeEventListener('visibilitychange',wake);
        }
      };
    }

    // Sparse foreground details keep the art behind the covers legible.
    function atmosphere(layer,air,count) {
      const groups=Math.ceil(count/2);
      for(let i=0;i<groups;i++) {
        const item=make('div','wisp'),scale=.62+(i*19%17)/26;
        const x=i<2?(i?92:6):4+((i*61.803)%100)*.92;
        item.style.cssText='left:'+x+'%;top:'+(air==='lanterns'?0:(i*39.12+17)%82+9)+'%;--size:'+scale+';--fall:'+(22+i*11%21)+'s;--phase:-'+((i*.618+.21)%1*(22+i*11%21))+'s;--turn:'+(i%2?1:-1);
        if(air==='lanterns'){
          item.innerHTML='<svg viewBox="0 0 36 62" aria-hidden="true" fill="currentColor"><path d="M8 8Q18 4 28 8Q36 20 28 34Q17 39 8 34Q0 20 8 8" opacity=".32"/><path d="M9 6Q18 4 27 6V9H9ZM9 33H27V36Q18 38 9 36Z"/><g fill="none" stroke="currentColor" stroke-width="1"><path d="M9 8Q0 20 9 34M27 8Q36 20 27 34M14 8Q9 21 14 34M22 8Q27 21 22 34M18 36V46M16 49V55M18 48V60M20 49V55"/><path d="M18 14L22 21L18 27L14 21Z"/></g><path d="M18 42L21 46L18 50L15 46Z"/></svg>';
        } else {
          item.innerHTML='<b></b><b></b>';
        }
        layer.append(item);
      }
    }
    let lastSky='',field;
    function renderStyle(v) {
      const el=app.style,set=(k,val)=>el.setProperty('--ws-'+k,val);
      const active=Object.keys(standard).some(k=>!['air','count','speed','light','travel'].includes(k)&&standard[k]!==v[k]);
      const previousScene=app.dataset.scene;
      app.toggleAttribute('data-styled',active);
      for (const k of ['scene','air','cut','hover','finish','rim','summon','badge','buttons']) app.dataset[k]=v[k];
      if (previousScene!==v.scene) syncClassic();
      if(active||['count','speed','travel','light'].some(k=>v[k]!==standard[k])) app.dataset.weather=[v.count,v.speed,v.travel,v.light].join(',');
      else delete app.dataset.weather;
      const unit={radius:'px',gap:'px',size:'px',border:'px',depth:'px',blur:'px',angle:'deg',frost:'px',panels:'%',spacing:'px',scale:'%',travel:'px'};
      for (const [k,suffix] of Object.entries(unit)) set(k,v[k]+suffix);
      set('speed',100/v.speed);set('light',v.light/100);set('shade',v.shade/100);
      set('weight',v.weight);set('title',v.titleSize/100);set('high',v.high);set('low',v.low);
      set('body',faces[v.body]);set('heading',faces[v.heading]);
      app.toggleAttribute('data-body-face',v.body!=='inherit');
      app.toggleAttribute('data-heading-face',v.heading!=='inherit');
      set('image',v.image?'url("'+v.image+'")':'none');
      const ambient=app.querySelector('.ambient'),key=[v.scene,v.air,v.count].join();
      if (ambient&&lastSky!==key) {
        field?.dispose();field=null;
        lastSky=key;ambient.querySelector('.atelier-art')?.remove();ambient.querySelector('.weather')?.remove();
        ambient.prepend(scenery(v.scene));
        if (!['off','runes'].includes(v.air)) {
          const layer=make('div','weather');
          layer.setAttribute('aria-hidden','true');
          if(['stars','constellations','silk','orrery'].includes(v.air))field=nightField(layer,v.air,v.count);
          else if(['lanterns','butterflies'].includes(v.air))atmosphere(layer,v.air,v.count);
          else for(let i=0;i<v.count;i++) {
            const flake=make('i','');
            flake.style.cssText='left:'+(i*61.803%100)+'%;--phase:-'+(i*23%37)+'s;--fall:'+(7+i*29%11)+'s;--sz:'+(3+i%5)+'px';
            layer.append(flake);
          }
          ambient.append(layer);
        }
      }
      field?.update(v);
      if (app.dataset.threshold!==String(v.threshold)) {
        app.dataset.threshold=String(v.threshold);
        app.querySelectorAll('[data-rating]').forEach(el=>el.classList.toggle('top-rated',Number(el.dataset.rating)>=v.threshold));
      }
    }
    const skies={
      runes:t('Runes','Rünler'),stars:t('Stars','Yıldızlar'),constellations:t('Constellations','Takımyıldızlar'),
      silk:t('Ethereal flow','Işık akışı'),orrery:t('Astral clock','Gök saati'),lanterns:t('Sky lanterns','Gökyüzü fenerleri'),
      butterflies:t('Paper butterflies','Kâğıt kelebekler'),petals:t('Petals','Yapraklar'),embers:t('Embers','Közler'),
      snow:t('Snow','Kar'),rain:t('Rain','Yağmur'),bubbles:t('Bubbles','Kabarcıklar'),ink:t('Ink','Mürekkep'),off:t('Off','Kapalı')
    };
    // Small vector samples, no extra animation clocks or image requests.
    function sample(air){
      const paths={
        runes:'M15 29V11l9 5-9 5 9 7M39 8v24m-6-18 6-6 6 6m-12 8 6 6 6-6M58 12l10 14m0-14L58 26',
        constellations:'M-1 31 18 12 36 25 47 10 67 21 83 6M18 12 47 10M36 25 67 21',
        orrery:'M27 20a13 13 0 1 0 26 0 13 13 0 1 0-26 0M18 20a22 22 0 1 0 44 0 22 22 0 1 0-44 0M40 3v34M7 20h66M28 31 53 9',
        lanterns:'M11 14q-6 9 0 17h9q6-8 0-17ZM15 31v6M36 3q-6 9 0 17h9q6-8 0-17ZM40 20v7M59 12q-6 9 0 17h9q6-8 0-17ZM63 29v6',
        butterflies:'M40 21Q5-5 24 21L34 24Q20 37 40 26Q60 37 46 24L56 21Q75-5 40 21ZM40 21l-4-8m4 8 4-8',
        bubbles:'M8 28a8 8 0 1 0 16 0 8 8 0 1 0-16 0M34 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M49 29a12 12 0 1 0 24 0 12 12 0 1 0-24 0',
        stars:'M13 31 28 22M48 18l21-11M30 7v8m-4-4h8M57 23v12m-6-6h12',
        off:'M30 20a10 10 0 1 0 20 0 10 10 0 1 0-20 0m3-7 14 14'
      };
      let art=paths[air]?'<path d="'+paths[air]+'"/>':'';
      for(let i=0;i<18;i++){
        const x=(i*37+9)%80,y=(i*23+7)%40;
        const mark=air==='silk'?'M-4 '+(8+i*1.5)+'C23 '+(43-i*2)+' 43 '+(i*2-5)+' 84 25':
          air==='rain'?'M'+x+' '+y+'l-6 12':air==='ink'?'M'+x+' '+y+'v15':
          air==='petals'?'M'+x+' '+y+'q7-6 5 1q-2 3-5-1':air==='embers'?'M'+x+' '+y+'l2-5':'';
        const r=air==='snow'?1+i%3*.45:air==='stars'?i%3*.72+.3:.68;
        art+='<g opacity="'+(.23+(i%5)*.12)+'">'+(mark?'<path d="'+mark+'"/>':'<circle fill="currentColor" stroke="none" cx="'+x+'" cy="'+y+'" r="'+r+'"/>')+'</g>';
      }
      const el=make('span','sky-sample');
      el.innerHTML='<svg aria-hidden="true" viewBox="0 0 80 40" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round">'+art+'</svg>';
      return el;
    }
    // Keep the local rotation separate from portable themes and their fixed air IDs.
    const effects=Object.keys(skies).filter(id=>id!=='off');
    function readMix(){
      const data=decode(setting('skyMix'));
      const pool=effects.filter(id=>Array.isArray(data?.pool)&&data.pool.includes(id));
      return {random:data?.random===true,pool:pool.length>=2?pool:effects.slice()};
    }
    let mix=readMix(),entered=false,picking=false,fixedAir;
    const localOnly=()=>message(t('Saved for this page only','Yalnızca bu sayfa için geçerli'));
    function saveMix(){
      if(!saveSetting('skyMix',JSON.stringify(mix)))localOnly();
    }
    function drawAir(previous){
      const options=mix.pool.filter(id=>id!==previous);
      return options[Math.floor(Math.random()*options.length)];
    }
    function showAir(air){
      savedStyle.air=air;
      savedStyle.count ||= standard.count;
      savedStyle.light ||= standard.light;
      renderStyle(savedStyle);scheduleSky();
      if(mix.random&&!saveSetting('lastAir',air))localOnly();
      refreshAir?.();
    }
    // Wait for a visible gallery. Hidden tabs, reopening menus and previews don't use a turn.
    function enter(){
      if(entered||picking||!mix.random||previewOnly||app.hidden||document.hidden||!motionEnabled('runes'))return;
      picking=true;
      const pick=()=>{
        picking=false;
        if(entered||document.hidden||app.hidden||!motionEnabled('runes'))return;
        mix=readMix();
        if(!mix.random){showAir(fixedAir);return;}
        entered=true;
        showAir(drawAir(setting('lastAir',savedStyle.air)));
      };
      if(navigator.locks&&typeof AbortSignal.timeout==='function'){
        try{
          navigator.locks.request('mpg.sky-pick',{signal:AbortSignal.timeout(180)},pick).catch(()=>{if(picking)pick();});
          return;
        }catch{}
      }
      pick();
    }
    let refreshAir;
    function storeStyle(motionOnly=false){
      let record={colors,font:savedFont,style:mix.random?{...savedStyle,air:fixedAir}:savedStyle,classicVersion:savedStyle.scene==='nostalgia'?2:undefined};
      if(motionOnly){
        // Another tab may have applied a new palette, font or layout since this menu opened.
        const latest=decode(setting(key));
        if(latest?.colors){
          const base=validStyle(latest.style)?latest.style:standard;
          record={...latest,style:{...base,air:savedStyle.air,count:base.count||standard.count,light:base.light||standard.light}};
        }
      }
      const ok=saveSetting(key,JSON.stringify(record));
      refreshAir?.();
      return ok;
    }
    function menu(id,onToggle){
      const wrap=make('div','custom-tools'),themes=make('div','custom-themes');
      const studio=action(t('Theme studio','Tema stüdyosu'),open,'theme-open');
      const workshop=action(t('Theme Workshop','Tema galerisi'),()=>open(true),'ws-open');
      workshop.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 2h6v6H2zM2 12h6v6H2zM12 12h6v6h-6zM15 1v8m-4-4h8"/></svg>');
      themes.append(studio,workshop);
      const row=make('div','sky-row'),picker=make('details','sky-picker'),summary=make('summary','');
      const value=make('b',''),grid=make('div','sky-grid'),label=make('span','');
      const caption=t('Background motion','Arka plan hareketi');
      label.append(make('small','',caption),value);
      const control=make('label','sky-switch'),check=make('input','');check.type='checkbox';check.id=id;
      check.setAttribute('aria-label',caption);control.append(check);
      const intro=opening.controls(),introPicker=intro.querySelector('details');
      const modes=make('div','sky-modes'),info=make('div','sky-info'),hint=make('span','');
      const single=action(t('Fixed','Sabit'),()=>changeMode(false));
      const random=action(t('Random','Rastgele'),()=>changeMode(true),'sky-random');
      random.insertAdjacentHTML('afterbegin','<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h2c6 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3-1 5-3.5m4-5C16 7 16 6 19 6h2m-3-3 3 3-3 3"/></svg>');
      modes.append(single,random);
      let draftPool=null;
      const clear=action(t('Clear','Temizle'),()=>{draftPool=[];refreshAir();});
      const all=action(t('Select all','Tümünü seç'),()=>{draftPool=null;mix.pool=effects.slice();saveMix();refreshAir();});
      hint.setAttribute('role','status');info.append(hint,clear,all);
      function choose(air){
        entered=true;
        if(!mix.random)fixedAir=air;
        showAir(air);
        if(!mix.random&&!storeStyle(true))localOnly();
        if(!check.checked&&!reduceMotion.matches)check.click();
      }
      function changeMode(enabled){
        if(mix.random===enabled)return;
        draftPool=null;
        mix.random=enabled;saveMix();
        choose(enabled?drawAir(savedStyle.air):fixedAir);
      }
      function selectAir(air){
        if(!mix.random)return choose(air);
        // Clear starts a draft. Never replace a working rotation with fewer than two effects.
        if(draftPool){
          draftPool=draftPool.includes(air)?[]:[...draftPool,air];
          if(draftPool.length<2){refreshAir();return;}
          mix.pool=draftPool;draftPool=null;saveMix();choose(air);return;
        }
        const selected=mix.pool.includes(air);
        if(selected&&mix.pool.length===2){
          hint.textContent=t('Keep at least 2 effects','En az 2 efekt seçili kalmalı');
          return;
        }
        mix.pool=selected?mix.pool.filter(id=>id!==air):[...mix.pool,air];
        saveMix();
        if(!selected)choose(air);
        else if(savedStyle.air===air)choose(drawAir(air));
        else refreshAir();
      }
      refreshAir=()=>{
        const {air,count,light}=savedStyle;
        check.checked=motionEnabled('runes')&&air!=='off'&&!!count&&!!light;
        control.title=check.checked?t('Pause background','Arka planı durdur'):t('Enable background','Arka planı etkinleştir');
        value.textContent=(mix.random?t('Random · ','Rastgele · '):'')+skies[air];
        summary.replaceChildren(sample(air),label);
        single.setAttribute('aria-pressed',String(!mix.random));random.setAttribute('aria-pressed',String(mix.random));
        info.hidden=!mix.random;
        hint.textContent=t(mix.pool.length+' selected · Min. 2',mix.pool.length+' seçili · En az 2');
        const selected=draftPool||mix.pool;
        if(draftPool)hint.textContent=draftPool.length?t('Pick 1 more','1 tane daha seç'):t('Pick 2 to save','Kaydetmek için 2 seç');
        all.disabled=selected.length===effects.length;clear.disabled=!selected.length;
        grid.toggleAttribute('data-multi',mix.random);
        for(const btn of grid.querySelectorAll('[data-air-choice]')){
          const id=btn.dataset.airChoice;
          btn.setAttribute('aria-pressed',String(mix.random?selected.includes(id):id===air));
          btn.toggleAttribute('data-playing',mix.random&&!draftPool&&check.checked&&id===air);
        }
      };
      check.onchange=()=>{
        const on=check.checked;
        onToggle(on);
        if(on&&mix.random&&!entered)enter();
        else if(on&&(savedStyle.air==='off'||!savedStyle.count||!savedStyle.light))choose(savedStyle.air==='off'?'runes':savedStyle.air);
        refreshAir();
      };
      reduceMotion.addEventListener('change',()=>{enter();refreshAir();});
      picker.ontoggle=()=>{
        if(!picker.open){draftPool=null;refreshAir();return;}
        introPicker.open=false;
        if(!grid.childElementCount){
          for(const [air,name] of Object.entries(skies)){
            if(air==='off')continue;
            const choice=action(name,()=>selectAir(air));
            choice.dataset.airChoice=air;choice.prepend(sample(air));grid.append(choice);
          }
          const tune=action(t('Adjust motion','Hareketi ayarla'),()=>{
            picker.open=false;summary.focus({preventScroll:true});open();
            const field=editor.querySelector('#craft-air');
            field.closest('details').open=true;
            field.focus();
          },'sky-tune');
          tune.insertAdjacentHTML('afterbegin',icon('filters'));grid.append(tune);
          refreshAir();
        }
      };
      introPicker.addEventListener('toggle',()=>{if(introPicker.open)picker.open=false;});
      // Collapse after the outside control receives its click, so the layout
      // change cannot move that target out from under the pointer.
      root.addEventListener('click',event=>{
        if(picker.open&&!row.contains(event.target))picker.open=false;
      },true);
      picker.append(summary,modes,info,grid);row.append(picker,control);
      wrap.append(themes,row,intro);refreshAir();return wrap;
    }

    function craftControls(style,refresh) {
      const group=make('div','craft'),fields=new Map(),groups={};
      function folder(key,title) {
        const panel=groups[key]=make('details','craft-group');
        panel.append(make('summary','',title));group.append(panel);
        panel.ontoggle=()=>{if (panel.open) for (const g of Object.values(groups)) if(g!==panel) g.open=false;};
        return panel;
      }
      function field(panel,key,label) {
        const row=make('label','craft-field'),rule=schema[key];
        const select=Array.isArray(rule)&&typeof rule[0]==='string';
        const el=make(select?'select':'input',''),meter=make('output','');
        el.id='craft-'+key;fields.set(key,{el,meter});
        row.append(make('span','',label),el);panel.append(row);
        if(key==='image') {
          const posters=[...new Set([...app.querySelectorAll('img.art.ready')].map(img=>img.currentSrc).filter(image=>validStyle({...standard,image})))].slice(0,18);
          if(posters.length) {
            const picks=make('div','craft-picks');
            for(const url of posters) {
              const use=action('',()=>{el.value=url;el.oninput();});
              const image=make('img','');image.src=url;image.alt=t('Use poster as background','Afişi arka plan yap');
              use.append(image);picks.append(use);
            }
            panel.append(picks);
          }
        }
        if (select) for (const choice of rule) {
          const airLabel=key==='air'&&skies[choice];
          const opt=make('option','',airLabel||choice[0].toUpperCase()+choice.slice(1));opt.value=choice;el.append(opt);
        } else if (Array.isArray(rule)) {
          el.type='range';el.min=rule[1];el.max=rule[2];row.append(meter);
        } else if (key==='image'||key==='titleFont') {
          el.maxLength=120;el.placeholder=key==='image'?'https://cdn.myanimelist.net/images/anime/…':'Google Fonts';
          el.autocomplete='off';row.classList.add('craft-wide');
          if(key==='titleFont') el.setAttribute('list','mpg-fonts');
        } else el.type='color';
        el.oninput=()=>{
          const value=el.type==='range'?Number(el.value):key==='titleFont'&&el.value.trim()?family(el.value):el.value.trim();
          const ok=validStyle({...style,[key]:value});
          el.setAttribute('aria-invalid',String(!ok));
          if (!ok) return;
          style[key]=value;meter.textContent=value;refresh();
        };
      }
      function add(key,en,tr,items) {
        const panel=folder(key,t(en,tr));
        for(const [k,a,b] of items) field(panel,k,t(a,b));
      }
      add('background','Scene & atmosphere','Sahne ve atmosfer',[
        ['scene','Illustration','Çizim'],['image','MAL anime poster URL','MAL anime afiş adresi'],['angle','Gradient angle','Gradyan açısı'],['blur','Blur','Bulanıklık'],['shade','Darkness','Karanlık'],['air','Particles','Parçacıklar'],['count','Amount','Adet'],['light','Brightness','Parlaklık'],['travel','Drift','Süzülme'],['speed','Speed','Hız']]);
      add('posters','Posters & effects','Afiş ve efektler',[
        ['cut','Frame','Çerçeve'],['finish','Print','Baskı'],['size','Poster width','Afiş genişliği'],['gap','Spacing','Aralık'],['radius','Corners','Köşeler'],['border','Edge','Kenar'],['depth','Shadow','Gölge'],['hover','On hover','Üzerine gelince'],['rim','Favorite frame','Favori çerçevesi'],['summon','Favorite reveal','Favori efekti']]);
      add('type','Type & interface','Yazı ve arayüz',[
        ['heading','Heading style','Başlık stili'],['titleFont','Heading font on Apply','Uygulanacak başlık fontu'],['weight','Heading weight','Başlık kalınlığı'],['titleSize','Title scale','Başlık boyutu'],['spacing','Letter spacing','Harf aralığı'],['body','Body style','Metin stili'],['scale','Text scale','Metin boyutu'],['buttons','Buttons','Düğmeler'],['panels','Panel opacity','Panel opaklığı'],['frost','Glass blur','Cam bulanıklığı']]);
      add('ratings','Score badges','Puan rozetleri',[
        ['badge','Badge','Rozet'],['threshold','Highlight from','Vurgu eşiği'],['high','High scores','Yüksek puan'],['low','Other scores','Diğer puanlar']]);
      return {group,locate(key) {
        const panel=groups[key];panel.open=true;panel.scrollIntoView({block:'start'});
        panel.querySelector('summary').focus();
      },sync() {
        for(const [k,{el,meter}] of fields) {
          el.value=style[k];meter.textContent=style[k];el.removeAttribute('aria-invalid');
        }
      },check() {
        const bad=group.querySelector('[aria-invalid=true]');
        if (!bad) return true;
        bad.closest('details').open=true;bad.focus();
        bad.setCustomValidity(bad.id==='craft-image'?t('Use an anime image from the MAL CDN.','MAL CDN anime görseli kullan.'):t('Choose a Google Fonts family.','Google Fonts ailesi seç.'));
        bad.reportValidity();bad.setCustomValidity('');return false;
      }};
    }
    function workshop(choose,edit,codes,undo) {
      const view=make('div','workshop'),bar=make('div','ws-bar'),shelf=make('div','ws-shelf'),notice=make('small','ws-note');
      const official=originals(),liked=decode(setting('themeLikes')),saved=decode(setting('themeShelf'));
      const hearts=new Set(Array.isArray(liked)?liked:[]),collection=new Map();
      function personalThemes() {
        const personal=decode(setting('themeLibrary'));
        return Array.isArray(personal)?personal.flatMap(r=>{
          const theme=unpack(r?.code);
          if (!theme||typeof r.title!=='string') return [];
          return [{title:r.title,id:'my-'+r.code,code:r.code,author:t('Me','Ben'),anime:'',tone:theme.values.accent,theme}];
        }):[];
      }
      if(Array.isArray(saved)) for(const r of saved) {
        const theme=unpack(r?.code);
        if(theme&&typeof r.id==='string') collection.set(r.id,{id:r.id,title:String(r.title),author:String(r.author),anime:String(r.anime||''),tone:String(r.tone||''),theme,code:r.code});
      }
      const covers=[...app.querySelectorAll('img.art.ready')].filter(x=>x.naturalWidth).slice(0,24);
      notice.setAttribute('role','status');
      const search=make('input','');search.type='search';search.placeholder=t('Theme, anime or artist','Tema, anime veya tasarımcı');search.setAttribute('aria-label',search.placeholder);
      function filter(label,options) {
        const el=make('select','');el.setAttribute('aria-label',label);
        for(const [value,text] of [['',label],...options]) {const opt=make('option','',text);opt.value=value;el.append(opt);}
        el.onchange=draw;return el;
      }
      const options=items=>items.map(k=>[k,k[0].toUpperCase()+k.slice(1)]);
      const sort=filter(t('All themes','Tüm temalar'),[['picks',t("Editor’s picks","Editör seçimi")],['liked',t('Liked','Beğenilen')],['saved',t('Collection','Koleksiyon')],['mine',t('My themes','Temalarım')]]);
      const color=filter(t('Color','Renk'),options(['Gold','Pink','Neon','Blue','Red','Monochrome','Teal']));
      const air=filter(t('Atmosphere','Atmosfer'),options(schema.air)),effect=filter(t('Hover','Efekt'),options(schema.hover));
      const filters=make('div','ws-filters');
      const clear=action(t('Clear','Temizle'),()=>{for (const el of filters.querySelectorAll('select,input')) el.value='';draw();});
      const toggle=action(t('Filters','Filtreler'),()=>{
        toggle.setAttribute('aria-expanded',String(filters.classList.toggle('expanded')));
      },'ws-toggle');
      toggle.setAttribute('aria-expanded','false');
      filters.append(search,toggle,sort,color,air,effect,clear);clear.className='ws-clear';
      search.oninput=draw;
      bar.append(action(t('Theme studio','Tema stüdyosu'),edit),action(t('Theme codes','Tema kodları'),codes,'ws-codes'));
      if (undo) bar.append(action(t('Undo theme','Önceki tema'),undo));
      view.append(bar,filters,notice,shelf);
      function tone(row) {
        if(!row.tone.startsWith('#')) return row.tone;
        const [r,g,b]=row.tone.slice(1).match(/../g).map(x=>parseInt(x,16));
        if(Math.max(r,g,b)-Math.min(r,g,b)<34) return 'Monochrome';
        return r>=g&&r>=b?(b>g?'Pink':g>140?'Gold':'Red'):g>=b?'Teal':b>g+90?'Neon':'Blue';
      }
      function draw() {
        const all=new Map([...collection,...official.map(r=>[r.id,r])]);
        const rows=(sort.value==='mine'?personalThemes():[...all.values()]).filter(r=>(sort.value==='saved'?collection.has(r.id):sort.value==='liked'?hearts.has(r.id):
          sort.value==='picks'?r.picks:true)&&(!color.value||tone(r)===color.value)&&
          (!air.value||air.value===r.theme.style.air)&&(!effect.value||effect.value===r.theme.style.hover)&&
          [r.title,r.author,r.anime].some(s=>s.toLowerCase().includes(search.value.trim().toLowerCase())));
        shelf.replaceChildren();
        if (!rows.length) shelf.append(make('p','',t('No matches. Try a different filter.','Eşleşme yok. Başka bir filtre dene.')));
        rows.forEach((row,i)=>shelf.append(tile(row,i)));
      }
      function tile(row,index) {
        const card=make('article','ws-item'),{style:v,values}=row.theme;
        const pic=action('',()=>choose(row,'preview'),'ws-picture');
        pic.setAttribute('aria-label',t('Preview ','Önizle ')+row.title);
        pic.style.background='linear-gradient('+v.angle+'deg,'+values.glow+','+values.bg+')';
        pic.style.setProperty('color',values.title,'important');pic.style.setProperty('--poster-font',faces[v.heading]);
        pic.dataset.scene=v.scene;pic.dataset.finish=v.finish;
        pic.append(scenery(v.scene),make('strong','',row.title));
        const strip=make('span','ws-strip');
        for (const k of ['accent','heart','progress','link','runes']) {
          const chip=make('i','');chip.style.background=values[k];strip.append(chip);
        }
        pic.append(strip);
        if(covers.length>=3) {
          const fan=make('span','ws-fan');
          for(let j=0;j<3;j++) {
            const img=make('img','');img.alt='';img.src=covers[(index*3+j)%covers.length].currentSrc;
            img.style.borderColor=values.line;img.style.borderRadius=Math.round(v.radius*.35)+'px';
            fan.append(img);
          }
          pic.append(fan);
        }
        if(row.theme.name||v.titleFont) pic.title=t('Apply loads Google Fonts: ','Uygularken Google Fonts yüklenir: ')+[row.theme.name,v.titleFont].filter(Boolean).join(', ');
        const meta=make('div','ws-meta'),tools=make('div','ws-tools');
        const artist=action(row.author,()=>{clear.click();search.value=row.author;draw();});
        artist.title=t('More by this artist','Aynı tasarımcıdan');
        const heart=action('♥',()=>{
          if(hearts.has(row.id)) hearts.delete(row.id);else hearts.add(row.id);
          if (!saveSetting('themeLikes',JSON.stringify([...hearts]))) notice.textContent=t('Saved for this page only.','Yalnızca bu sayfada saklandı.');
          heart.setAttribute('aria-pressed',String(hearts.has(row.id)));if(sort.value==='liked') draw();
        },'ws-like');
        heart.setAttribute('aria-pressed',String(hearts.has(row.id)));heart.setAttribute('aria-label',t('Like locally','Yerel beğeni'));
        meta.append(artist,make('small','',row.anime||v.air),heart);
        const keep=action('',()=>{
          if(collection.has(row.id)) collection.delete(row.id);
          else {const {id,title,author,anime,tone,code}=row;collection.set(id,{id,title,author,anime,tone,code});}
          if (!saveSetting('themeShelf',JSON.stringify([...collection.values()]))) notice.textContent=t('Saved for this page only.','Yalnızca bu sayfada saklandı.');
          sync();if(sort.value==='saved') draw();
        });
        function sync() {
          keep.textContent=collection.has(row.id)?t('Saved','Kayıtlı'):t('Save','Kaydet');
          keep.setAttribute('aria-pressed',String(collection.has(row.id)));
        }
        sync();
        tools.append(action(t('Preview','Önizle'),()=>choose(row,'preview')),action(t('Remix','Düzenle'),()=>choose(row,'remix')),keep,action(t('Apply','Uygula'),()=>choose(row,'apply'),'ws-use'));
        card.append(pic,meta,tools);
        if (pic.title) card.append(make('small','ws-font-note',pic.title));
        return card;
      }
      draw();
      return {view,refresh:()=>{if(sort.value==='mine') draw();}};
    }

    const savedStyle=validStyle(stored?.style)?Object.fromEntries(Object.keys(standard).map(k=>[k,stored.style[k]])):{...standard};
    // Upgrade only the exact built-in 3.2.0 preset in memory. Leave remixes and imported codes intact.
    if (savedStyle.scene==='nostalgia' && !stored.classicVersion && !loadedFont && savedStyle.size===142) {
      const preset=originals().find(row=>row.id==='nostalgia').theme;
      const legacy={...preset.style,hover:'off',summon:'off',rim:'line',radius:0,gap:12,size:142,depth:0};
      if (pack(colors,'',savedStyle)===pack(preset.values,'',legacy)) Object.assign(savedStyle,preset.style);
    }
    fixedAir=savedStyle.air==='off'?'runes':savedStyle.air;
    if(mix.random){
      const last=setting('lastAir');
      savedStyle.air=mix.pool.includes(last)?last:mix.pool[0];
    }
    // Avoid briefly animating the previous scene while waiting for the draw.
    renderStyle(mix.random&&motionEnabled('runes')?{...savedStyle,air:'off'}:savedStyle);
    const initialHeading=savedStyle.titleFont;
    if(initialHeading) loadFont(initialHeading,activeTitle).then(link=>{
      if (savedStyle.titleFont===initialHeading) setHeading(initialHeading,link);else link?.remove();
    }).catch(()=>message(t('Heading font unavailable.','Başlık fontu yüklenemedi.')));
    function themeLibrary(draft,font,reflect,apply,style,advanced) {
      const box=make('details','theme-library'),summary=make('summary','',t('My themes & codes','Temalarım ve kodlar'));
      const name=make('input','theme-name'),code=make('input','theme-code'),list=make('div','theme-list');
      const note=make('small','theme-feedback');note.setAttribute('role','status');
      for (const [el,label] of [[name,t('Theme name','Tema adı')],[code,t('Paste a theme code','Tema kodu yapıştır')]]) {
        el.placeholder=label;el.setAttribute('aria-label',label);el.autocomplete='off';el.spellcheck=false;
      }
      name.maxLength=36;
      const key='themeLibrary';
      function read() {
        const rows=decode(setting(key,'[]'));
        if (Array.isArray(rows)&&rows.every(r=>typeof r?.title==='string'&&r.title.length<=36&&unpack(r.code))) return rows;
        note.textContent=t('Cannot read this library. Saved themes are unchanged.','Arşiv okunamadı. Kayıtlı temalar korunuyor.');
        return null;
      }
      function store(rows) {
        const ok=saveSetting(key,JSON.stringify(rows));draw(rows);
        note.textContent=ok?t('Library updated on this device.','Bu cihazdaki arşiv güncellendi.'):
          t('Storage unavailable. Changes last only on this page.','Depolama kullanılamıyor. Değişiklikler yalnızca bu sayfada geçerli.');
      }
      function current() {
        const face=font.value.trim()?family(font.value):'';
        if (!advanced.check()) return;
        if (face!==undefined) return pack(draft,face,style);
        note.textContent=t('Choose a valid font first.','Önce geçerli bir font seç.');
      }
      function preview(theme,title='') {
        Object.assign(draft,theme.values);Object.assign(style,theme.style);advanced.sync();font.value=theme.name;reflect();
        name.value=title;
        note.textContent=t('Preview · ','Önizleme · ')+(theme.name||t('System font','Sistem fontu'))+t(' · Apply to use',' · Kullanmak için Uygula');
      }
      function draw(rows) {
        list.replaceChildren();
        for (const row of rows) {
          const theme=unpack(row.code),item=make('div','theme-row');
          const load=action('',()=>preview(theme,row.title),'theme-load');
          for(const k of ['bg','accent','link','heart']) {
            const chip=make('i','');chip.style.background=theme.values[k];load.append(chip);
          }
          load.append(make('span','',row.title));load.title=row.title;
          const remove=action('×',()=>{
            if (!confirm(t('Delete this saved theme?','Kayıtlı tema silinsin mi?')+'\n'+row.title)) return;
            const rows=read();if (rows) store(rows.filter(r=>r.title!==row.title||r.code!==row.code));
          },'theme-delete');
          remove.setAttribute('aria-label',t('Delete ','Sil ')+row.title);
          item.append(load,remove);list.append(item);
        }
      }
      const save=action(t('Save','Kaydet'),()=>{
        const title=name.value.trim();
        if (!title) {name.focus();note.textContent=name.placeholder;return;}
        const value=current();if (!value) return;
        const rows=read();if (!rows) return;
        const at=rows.findIndex(r=>r.title.toLowerCase()===title.toLowerCase());
        if (at>=0&&!confirm(t('Replace saved theme?','Kayıtlı tema değiştirilsin mi?')+'\n'+rows[at].title)) return;
        if (at>=0) rows.splice(at,1);
        store([{title,code:value},...rows]);
      },'theme-save');
      const copy=action(t('Copy code','Kodu kopyala'),async()=>{
        const value=current();if (!value) return;
        code.value=value;code.focus();code.select();
        try {
          await navigator.clipboard.writeText(value);
          if(code.value===value) note.textContent=t('Theme code copied.','Tema kodu kopyalandı.');
        } catch {
          if(code.value===value) note.textContent=t('Copy the selected code manually.','Seçili kodu elle kopyala.');
        }
      },'theme-copy');
      function invalid(blocked) {
        save.disabled=copy.disabled=apply.disabled=blocked;
        code.setAttribute('aria-invalid',String(blocked));
      }
      code.oninput=()=>{
        const value=code.value.trim(),theme=unpack(value);
        invalid(!!value&&!theme);
        if (!theme) {note.textContent=value?t('Invalid or incomplete theme code.','Tema kodu geçersiz veya eksik.'):'';return;}
        preview(theme);code.value=value;code.focus();code.select();
      };
      name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();save.click();}};
      const row=(input,button)=>{const el=make('div','theme-row');el.append(input,button);return el;};
      box.append(summary,row(name,save),row(code,copy),note,list);
      box.ontoggle=()=>{if (box.open) draw(read()||[]);else if(code.getAttribute('aria-invalid')==='true'){code.value='';note.textContent='';invalid(false);}};
      return {box,openCodes(){box.open=true;code.focus();code.select();},rename:title=>name.value=title.slice(0,36),clear:()=>{invalid(false);code.value='';note.textContent='';}};
    }
    function open(startGallery=false) {
      if (editor?.isConnected) return;
      const style={...savedStyle};
      previews.close();
      const draft={...colors},dlg=editor=make('dialog','theme-editor');
      const head=make('div','theme-head'),title=make('h2','',t('Theme studio','Tema stüdyosu'));
      const close=action('×',()=>dlg.close(),'theme-close');
      close.setAttribute('aria-label',t('Close','Kapat'));
      head.append(title,close);dlg.setAttribute('aria-label',title.textContent);
      const swatches=make('div','theme-swatches'),buttons=make('div','theme-palettes');
      const sample=make('div','theme-sample');
      sample.append(make('strong','','Fate/Zero'),make('span','','★ 8.26'),make('small','','TV  ·  2011'),make('b','',t('My list','Listem')));
      const controls=new Map();
      const status=make('div','theme-status');status.setAttribute('role','status');
      function reflect() {
        library.clear();
        app.toggleAttribute('data-font',!!liveFont&&font.value===liveFont);
        app.toggleAttribute('data-custom-heading',!!activeTitle&&style.titleFont===activeTitle);
        paint(draft);renderStyle(style);scheduleSky();
        presets.forEach(([,values],i)=>buttons.children[i].setAttribute('aria-pressed',
          String(Object.entries({...defaults,...values}).every(([k,v])=>draft[k]===v))));
        const a=hexContrast(draft.bg),b=hexContrast(draft.text);
        status.textContent=(Math.max(a,b)+.05)/(Math.min(a,b)+.05)<4.5?t('Low text contrast on this background.','Metin bu zeminde zor okunabilir.'):'';
        for (const [key,picker] of controls) {
          picker.value=draft[key];picker.title=draft[key];
        }
      }
      for (const [name,[,label]] of Object.entries(palette)) {
        const row=make('label',''),picker=make('input','');
        picker.type='color';picker.id='theme-'+name;controls.set(name,picker);
        picker.oninput=()=>{draft[name]=picker.value;reflect();};
        row.append(picker,make('span','',label));swatches.append(row);
      }
      const presets=[
        [t('Ember','Kor'),defaults],
        [t('Tide','Gelgit'),{bg:'#07131a',glow:'#114251',panel:'#122930',field:'#08171e',accent:'#63dfcb',link:'#9ceee4',muted:'#b2ced6',line:'#498794',heart:'#ff899a',progress:'#5edac5',runes:'#79fff4'}],
        [t('Sakura','Sakura'),{bg:'#1a1015',glow:'#552332',panel:'#2b1a23',field:'#1c1117',accent:'#ff92ad',link:'#ffc2cc',muted:'#dfbdc2',line:'#975365',heart:'#ff6396',progress:'#ff93ac',runes:'#ffccdb'}],
        [t('Graphite','Grafit'),{bg:'#101113',glow:'#20252a',panel:'#202326',field:'#101214',accent:'#e8edef',link:'#cfdfe8',muted:'#c4ccd0',line:'#67737d',heart:'#fb887b',progress:'#cee3f3',runes:'#ccddea'}]
      ];
      for (const [name,values] of presets) {
        const b=action(name,()=>{Object.assign(draft,defaults,values);Object.assign(style,standard);advanced.sync();reflect();});
        b.style.setProperty('--preset',values.accent);buttons.append(b);
      }
      const font=make('input','');font.id='theme-font';font.placeholder='Open Sans';font.value=savedFont;
      font.setAttribute('list','mpg-fonts');font.autocomplete='off';font.maxLength=96;
      const fonts=make('datalist','');fonts.id='mpg-fonts';
      font.oninput=()=>{
        library.clear();
        const query=font.value.trim().toLowerCase();
        fonts.replaceChildren();status.textContent='';
        if (!query) return;
        families ||= fontNames();
        for (const name of families.filter(v=>v.toLowerCase().includes(query)).slice(0,24)) {
          const opt=make('option','');opt.value=name;fonts.append(opt);
        }
      };
      const fontLabel=make('label','theme-label',t('Google Fonts · family name','Google Fonts · yazı tipi adı'));
      fontLabel.htmlFor=font.id;
      const note=make('small','',t('Apply connects to Google Fonts now and on future visits. Leave blank for the system font.',
        'Uygula, Google Fonts’a şimdi ve sonraki ziyaretlerde bağlanır. Sistem fontu için boş bırak.'));
      const reset=action(t('Reset all','Tümünü sıfırla'),()=>{Object.assign(draft,defaults);Object.assign(style,standard);advanced.sync();font.value='';reflect();},'theme-reset');
      const apply=action(t('Apply','Uygula'),async()=>{
        if (!advanced.check()) return;
        const name=font.value.trim()?family(font.value):'';
        if (name===undefined) {status.textContent=t('Unknown font. Choose a Google Fonts family.','Font bulunamadı. Bir Google Fonts ailesi seç.');font.focus();return;}
        body.inert=true;apply.disabled=reset.disabled=true;status.textContent=t('Applying…','Uygulanıyor…');
        let link,heading;
        try {
          link=await loadFont(name);
          if (!dlg.open) {link?.remove();return;}
          heading=await loadFont(style.titleFont,activeTitle);
          if (!dlg.open) {link?.remove();heading?.remove();return;}
          const previous=pack(colors,savedFont,savedStyle);
          if(previous!==pack(draft,name,style)) saveSetting('previousTheme',previous);
          if(mix.random&&(style.air!==savedStyle.air||!style.count||!style.light)){
            mix.random=false;saveMix();
          }
          if(!mix.random)fixedAir=style.air==='off'?'runes':style.air;
          setHeading(style.titleFont,heading);Object.assign(savedStyle,style);
          setFont(name,link);savedFont=name;Object.assign(colors,draft);
          const ok=storeStyle();
          dlg.close();
          if (!ok) message(t('Theme saved for this page only.','Tema yalnız bu sayfaya uygulandı.'));
        } catch {link?.remove();heading?.remove();status.textContent=t('Could not load font. Try a different name.','Font yüklenemedi. Başka bir ad dene.');}
        finally {body.inert=false;apply.disabled=reset.disabled=false;}
      },'theme-apply');
      font.onkeydown=e=>{if (e.key==='Enter'&&!e.isComposing) {e.preventDefault();apply.click();}};
      const advanced=craftControls(style,reflect);
      const library=themeLibrary(draft,font,reflect,apply,style,advanced);
      const foot=make('div','theme-foot');
      const body=make('div','theme-body'),tools=make('div','craft-tools');
      const dock=make('div','ws-dock');
      let suspended=false,selecting=false,fromGallery=false,original;
      const back=unpack(setting('previousTheme'));
      function load(theme) {
        Object.assign(draft,theme.values);Object.assign(style,theme.style);
        font.value=theme.name;advanced.sync();reflect();
      }
      function browse(visible) {
        dlg.classList.toggle('browsing',visible);
        title.textContent=visible?t('Theme Workshop','Tema galerisi'):t('Theme studio','Tema stüdyosu');
        dlg.setAttribute('aria-label',title.textContent);
        if (visible) gallery.refresh();
        if (visible) original={values:{...draft},style:{...style},name:font.value};
      }
      function choose(row,mode) {
        load(row.theme);
        if (mode==='preview') return minimize(false,row.title);
        browse(false);body.scrollTop=0;
        if (mode==='apply') apply.click();
        else {library.box.open=true;library.rename(row.title+' Remix');}
      }
      function restore() {
        if(!suspended) return;
        app.removeAttribute('data-picking');suspended=selecting=false;
        dock.remove();previews.close();dlg.showModal();
      }
      function cancelPreview() {
        restore();
        if (fromGallery) load(original);
      }
      function minimize(pick,label) {
        if (!advanced.check()||apply.disabled) return;
        fromGallery=dlg.classList.contains('browsing');
        selecting=pick;suspended=true;dlg.close();
        app.toggleAttribute('data-picking',pick);
        const cancel=action(t('Back','Geri'),cancelPreview);
        dock.replaceChildren(make('strong','',pick?t('Pick a page element','Bir öğe seç'):label),cancel);
        if (!pick) dock.append(action(t('Edit','Düzenle'),()=>{restore();browse(false);}),
          action(t('Apply','Uygula'),()=>{restore();browse(false);apply.click();},'ws-use'));
        app.append(dock);cancel.focus();previews.close();
      }
      const gallery=workshop(choose,()=>browse(false),()=>{browse(false);body.scrollTop=0;library.openCodes();},back?()=>{load(back);browse(false);apply.click();}:null);
      function point(e) {
        if(!selecting||e.composedPath().includes(dock)) return;
        e.preventDefault();e.stopImmediatePropagation();
        const target=e.composedPath()[0];
        const group=target.closest?.('.rating,.rating-tag,.read-score')?'ratings':target.closest?.('h1,h2,h3,b,button,input,select,header,nav,.panel,p')?'type':
          target.closest?.('.frame,.tile,.cover-face,.art,.quick-card,.shelf-link,.slide')?'posters':'background';
        restore();advanced.locate(group);
      }
      window.addEventListener('click',point,true);
      dockEscape=cancelPreview;
      const launch=action(t('Workshop','Tema galerisi'),()=>browse(true),'craft-launch');
      tools.append(launch,action(t('Pick element','Öğe seç'),()=>minimize(true,'')));
      if(back) tools.append(action(t('Undo theme','Önceki tema'),()=>{load(back);apply.click();}));
      foot.append(reset,action(t('Live preview','Önizle'),()=>minimize(false,t('Preview','Önizleme'))),apply);
      body.append(tools,buttons,library.box,sample,advanced.group,swatches,fontLabel,font,fonts,note);
      dlg.append(head,body,status,foot,gallery.view);app.append(dlg);advanced.sync();reflect();
      dlg.onclose=()=>{
        if (suspended || dlg.open) return; // A quick Back can reopen the dialog before its close event.
        dockEscape=null;window.removeEventListener('click',point,true);
        app.toggleAttribute('data-font',!!liveFont);app.toggleAttribute('data-custom-heading',!!activeTitle);
        paint(colors);renderStyle(savedStyle);scheduleSky();dlg.remove();
      };
      dlg.showModal();
      if (startGallery===true) browse(true);
    }
    return {menu,enter,collapse(){const picker=root.querySelector('.sky-picker[open]');if(picker)picker.open=false;},syncMotion:()=>refreshAir?.(),
      frame:()=>liveFont?{name:liveFont,href:sheet.href}:null};
  }



  function mountFinder() {
    const form=document.querySelector('#content #advancedsearch'),ctx=openPortal(account()),{page}=ctx;
    const finder=make('section','finder'),title=make('h1','',t('Anime search','Anime ara'));
    const tools=make('form','finder-tools'),line=make('div','finder-line'),field=make('input','');
    field.id='anime-query';field.type='search';field.autocomplete='off';field.maxLength=160;
    field.placeholder=t('Search by anime title','Anime adına göre ara');field.setAttribute('aria-label',field.placeholder);
    field.value=params.get('q')||'';
    const submit=make('button','warm',t('Search','Ara'));submit.type='submit';
    line.innerHTML=icon('search');line.append(field,submit);
    const choices=make('div','finder-choices'),status=make('span','finder-status'),grid=make('div','catalog-grid finder-grid');
    status.setAttribute('role','status');
    const select=(key,label,values,initial)=>{
      const input=make('select',''),op=make('option','',label);
      input.id='finder-'+key;input.setAttribute('aria-label',label);op.value='';input.append(op);
      for (const [value,name] of values) {
        if (!/^[1-9]\d{0,3}$/.test(value) || !name) continue;
        const item=make('option','',name);item.value=value;item.selected=value===initial;input.append(item);
      }
      choices.append(input);return input;
    };
    const options=key=>[...form.querySelectorAll('select[name="'+key+'"] option')].map(e=>[e.value,text(e)]);
    const names=[...form.querySelectorAll('input[name="genre[]"]')].map(e=>{
      const name=text(e.parentElement.querySelector('p') || e.nextElementSibling).replace(/\s*\([\d,]+\)$/,'');
      return [e.value,tr?genreNames[name]||name:name];
    }).sort((a,b)=>collator.compare(a[1],b[1]));
    const genre=select('genre',t('All genres','Tüm türler'),names,params.get('genre[]'));
    const year=select('year',t('Start year','Başlangıç yılı'),options('sy'),params.get('sy'));
    const score=select('score',t('Min. score','En düşük puan'),Array.from({length:10},(_,i)=>[String(10-i),'★ '+(10-i)+(i?'+':'')]),params.get('score'));
    const type=select('type',t('All formats','Tüm formatlar'),options('type'),params.get('type'));
    const reset=action(t('Reset','Sıfırla'),()=>{for (const el of choices.querySelectorAll('select')) el.value='';field.value='';searchNow();field.focus();},'finder-reset');
    const latest=latestSearch(),rows=new Map();
    let next=0;
    const more=action(t('Show more','Daha fazla'),()=>searchNow(0,next),'more-pairs finder-more');
    const retry=action(t('Retry','Yeniden dene'),()=>searchNow(0,next),'finder-retry');
    const counts=make('div','finder-counts');
    counts.append(status,retry);choices.append(reset);tools.append(line,choices);
    finder.append(title,tools,counts,grid,more);page.append(finder);
    function searchNow(wait=0,offset=0,initial=false) {
      previews.close();latest.cancel();retry.hidden=more.hidden=true;
      const append=offset>0 && !initial;
      if (!append) {rows.clear();grid.replaceChildren();next=0;ctx.reindex([]);}
      const query=new URLSearchParams(),value=field.value.trim();
      if (value) query.set('q',value);
      for (const [key,input] of [['genre[]',genre],['sy',year],['score',score],['type',type]]) {
        input.classList.toggle('chosen',!!input.value);
        if (input.value) query.set(key,input.value);
      }
      const discover=!query.size;
      reset.disabled=discover;
      const address='/anime.php'+(query.size?'?'+query:'');
      if (!initial && !append && location.pathname+location.search!==address)
        history.replaceState(history.state,'',address);
      const finish=data=>{
        next=data.next;
        const cards=[];
        for (const row of data.rows) {
          if (rows.has(row.id) || row.mal<Number(score.value)) continue;
          rows.set(row.id,row);
          const card=catalogPoster(row);card.style.setProperty('--delay',Math.min(6,cards.length)*28+'ms');cards.push(card);
        }
        grid.append(...cards);ctx.index(data.rows);
        grid.removeAttribute('aria-busy');
        status.textContent=!rows.size?t('No matches. Try a different title or fewer filters.','Eşleşme yok. Başlığı değiştir veya filtreleri azalt.'):
          (discover?t('Highly rated on MAL','MAL’da yüksek puan alanlar'):t('Results','Sonuçlar'))+'  ·  '+fmt.format(rows.size)+(next?'+':'');
        more.hidden=!next;
      };
      const failed=()=>{
        status.textContent=t('MAL search is unavailable.','MAL aramasına ulaşılamadı.');
        grid.removeAttribute('aria-busy');retry.hidden=false;next=offset;
      };
      if (initial && !discover && !year.value) {
        try {finish(resultPage(document,0,offset));return;} catch { /* Request standard columns below. */ }
      }
      grid.setAttribute('aria-busy','true');status.textContent=t('Searching MAL…','MAL’da aranıyor…');
      if (!value) query.set('q','');
      if (discover) {query.set('score','8');query.set('o','3');query.set('w','1');}
      // MAL's end filter excludes shows which finish in another year.
      // Start at January 1 in ascending order, stopping at the next year.
      if (year.value) for (const [key,v] of Object.entries({sm:1,sd:1,o:2,w:2})) query.set(key,v);
      for (const c of 'abcdf') query.append('c[]',c);
      if (offset) query.set('show',offset);
      latest.run(wait,'/anime.php?'+query,'search',html=>{
        const temp=document.createElement('template');temp.innerHTML=html;
        finish(resultPage(temp.content,+year.value,offset));
      },failed);
    }
    field.oninput=e=>{if (!e.isComposing) searchNow(320);};
    field.oncompositionend=()=>searchNow(320);
    choices.onchange=()=>searchNow(100);
    tools.onsubmit=e=>{e.preventDefault();searchNow();};
    let first=true;
    portal={show(){
        if (first) {first=false;searchNow(0,num(params.get('show')),true);}
        else if (grid.hasAttribute('aria-busy')) searchNow(0,next);
      },
      hide(){latest.cancel();},
      escape(){if (root.activeElement!==field) return false;field.blur();return true;}};
    previews.show();configurePortal(ctx,new Map());showPortal(ctx);
  }

  function mountCatalog() {
    if (nativeGate()) return;
    const content=document.querySelector('#content') || document.querySelector('main');
    const data=content && catalogData(content);
    if (!data) return;
    const {title,sub,portrait,rows,links,voices}=data,ctx=openPortal(account()),{page}=ctx;
    const header=make('div','catalog-intro'),label=make('div','catalog-caption');
    if (portrait?.images.length) header.append(poster(portrait,true));
    if (sub) label.append(make('small','',sub));
    label.append(make('h1','',title));
    const menu=make('div','catalog-links');
    for (const [url,name] of links) {
      const a=anchor(url,name);
      if (url===location.pathname+location.search) a.setAttribute('aria-current','page');
      menu.append(a);
    }
    if (menu.childElementCount) {
      const select=make('select','catalog-picker');
      select.setAttribute('aria-label',ranking?t('Ranking','Sıralama'):t('Season','Sezon'));
      const pager=make('div','catalog-pages');
      if (!links.has(location.pathname+location.search)) {
        const current=make('option','',title);current.value='';select.append(current);
      }
      for (const [url,name] of links) {
        if (/[?&]limit=/.test(url) || /^(previous|next) /i.test(name)) pager.append(anchor(url,name,'profile-all'));
        else {
          const opt=make('option','',name);opt.value=url;opt.selected=url===location.pathname+location.search;
          select.append(opt);
        }
      }
      select.onchange=()=>{if (links.has(select.value)) location.href=location.origin+select.value;};
      label.append(menu,select);if (pager.childElementCount) label.append(pager);
    }
    header.append(label);page.append(header);
    let exactRoles=null;
    if (person) creditHighlights(header,rows,voices,(linked,title)=>{
      exactRoles=exactRoles?null:new Set(linked);
      query.value=exactRoles?title:'';
      limit=60;draw();query.focus({preventScroll:true});
    });
    if (voices.length) {
      const shelf=channelRail({label:t('Voice actors','Seslendirenler'),rows:voices},'voices');
      shelf.classList.add('credit-voices');page.append(shelf);
    }
    const filter=make('div','catalog-filter'),query=make('input',''),group=make('select','');
    const count=make('span',''),grid=make('div','catalog-grid');
    const quick=previews;quick.show();
    query.type='search';
    query.placeholder=person?t('Find an anime or role','Anime veya rol ara'):t('Filter this page','Sayfada filtrele');
    query.setAttribute('aria-label',query.placeholder);
    group.setAttribute('aria-label',t('Format','Biçim'));
    for (const key of new Set(['',...rows.map(r=>r.group).filter(Boolean)])) {
      const op=make('option','',key || t('All formats','Tüm biçimler'));op.value=key;group.append(op);
    }
    count.setAttribute('role','status');group.hidden=group.options.length<=1;
    const genres=make('select','');genres.setAttribute('aria-label',t('Genre','Tür'));
    for (const g of ['',...[...new Set(rows.flatMap(r=>r.genres || []))].sort()]) {
      const op=make('option','',g?(tr?genreNames[g] || g:g):t('All genres','Tüm türler'));op.value=g;genres.append(op);
    }
    genres.hidden=genres.options.length<=1;
    filter.append(query,group,genres,count);
    let limit=60;
    const more=action(t('Show more','Daha fazla'),()=>{limit+=60;draw();},'more-pairs');
    function draw() {
      quick?.close();
      const q=fold(query.value);
      const trail=header.querySelector('button.credit-trail');
      if (trail) trail.setAttribute('aria-pressed',String(!!exactRoles));
      const selected=exactRoles?rows.filter(r=>exactRoles.has(r)):rows.filter(r=>(!group.value || r.group===group.value) && (!genres.value || r.genres.includes(genres.value)) &&
        (!q || (r.search || fold(r.title+' '+r.sub)).includes(q)));
      count.textContent=selected.length?fmt.format(selected.length)+' / '+fmt.format(rows.length):t('No matches','Eşleşme yok');
      const nodes=[];
      for (const row of selected.slice(0,limit)) {
        const card=catalogPoster(row);
        if (row.role) {
          const item=make('div','credit-item'),role=anchor(row.role.url,'','cast-voice');
          if (row.role.images.length) role.append(poster(row.role));
          role.append(make('b','',row.role.title));item.append(card,role);nodes.push(item);
        } else nodes.push(card);
      }
      grid.replaceChildren(...nodes);
      more.hidden=limit>=selected.length;
    }
    if (rows.length) {
      if (voices.length) page.append(make('h2','catalog-heading',t('Anime appearances','Yer aldığı animeler')));
      page.append(filter,grid,more);
      const saved=history.state?.mpgScroll;
      if (saved && performance.getEntriesByType('navigation')[0]?.type==='back_forward') {
        if (Number.isInteger(saved.size)) limit=Math.max(limit,Math.min(rows.length,saved.size));
        for(const [i,el] of [group,genres].entries()) {
          const pos=saved.filters?.[i];
          if (Number.isInteger(pos) && el.options[pos]) el.selectedIndex=pos;
        }
      }
      group.onchange=genres.onchange=query.oninput=()=>{exactRoles=null;limit=60;draw();};
      draw();
    }
    ctx.index([...rows,...voices,...rows.map(r=>r.role).filter(Boolean)]);
    configurePortal(ctx,new Map());
    showPortal(ctx);
  }

  function mountAnime(data) {
    const {row,base,field,similar,related,ranked}=data,reader=account();
    const ctx=openPortal(reader),{page}=ctx,sections=new Map(),busy=new Map();
    const path=part=>base+'/'+part;
    const jump=el=>{
      el.scrollIntoView({block:'start',behavior:motionEnabled('effects')?'smooth':'instant'});
      el.focus({preventScroll:true});
    };
    const extra=additionalPages(busy);
    const hero=make('section','show-hero'),key=make('div','show-key'),copy=make('div','show-copy');
    key.tabIndex=0;key.setAttribute('aria-label',row.title);
    if (row.images.length) key.append(poster({...row,base,summary:data.summary,hasTrailer:!!data.clips.length},true));
    else key.classList.add('missing');
    const stats=make('div','show-stats');
    if (row.mal) {
      const score=make('strong','',row.mal.toFixed(2));score.insertAdjacentHTML('afterbegin',scoreStar(row));
      score.title=t('MAL score','MAL puanı');stats.append(score);
    }
    if (/^#\d[\d,]*$/.test(ranked)) stats.append(make('span','',t('Ranked ','Sıra ')+ranked));
    if (row.members) stats.append(make('span','',fmt.format(row.members)+t(' members',' üye')));
    const heading=make('h1','',row.original);
    if (row.original.length>32) heading.classList.add('long-title');
    copy.append(stats,heading);
    if (row.eng && fold(row.eng)!==fold(row.original.replace(/\s*\(\d{4}\)$/,''))) copy.append(make('div','show-alias',row.eng));
    const meta=[row.type,row.episodes>1?row.episodes+t(' episodes',' bölüm'):field('Duration'),field('Premiered') || row.year,field('Studios')].filter(Boolean);
    if (meta.length) copy.append(make('div','show-info',meta.join('   ·   ')));
    if (row.genres.length) copy.append(make('div','show-genres',row.genres.join('   /   ')));
    const blurb=make('div','show-about');
    if (data.summary) {
      const synopsis=make('p','',data.summary),toggle=action('',()=>{
        const expanded=blurb.classList.toggle('expanded');
        toggle.textContent=expanded?t('Show less','Kısalt'):t('Read more','Devamını oku');
        toggle.setAttribute('aria-expanded',String(expanded));
      },'show-more');
      toggle.textContent=t('Read more','Devamını oku');toggle.setAttribute('aria-expanded','false');
      blurb.append(synopsis,toggle);
      new ResizeObserver(()=>{if (!blurb.classList.contains('expanded')) toggle.hidden=synopsis.scrollHeight<=synopsis.clientHeight+1;}).observe(synopsis);
    }
    const actions=make('div','show-actions');
    const heart=action('',()=>toggleFavorite(row),'show-icon');
    heart.id='show-heart';heart.innerHTML=icon('heart');heart.disabled=true;
    function showEntry(data) {
      manage.textContent=data?.status?[labels[data.status],data.watched+' / '+(row.episodes||'?'),data.score?data.score+'★':''].filter(Boolean).join(' · '):
        data?t('Add to list','Listeye ekle'):t('My list','Listem');
    }
    const manage=action(reader?t('My list','Listem'):t('Add to list','Listeye ekle'),()=>{
      if (reader) return editEntry(row,reader,showEntry);
      $('#profile-native').click();
      const native=[...document.querySelectorAll('.js-form-user-status, a[href*="/ownlist/anime/"], #addtolist select,.js-anime-addtolist-block, #addtolist')].find(el=>el.getClientRects().length);
      if (native) {native.scrollIntoView({block:'center'});native.focus({preventScroll:true});}
      else window.scrollTo(0,0);
    },'show-manage');
    manage.id='show-manage';
    if (reader) {
      manage.title=t('Edit my list','Listemi düzenle');showEntry(listSnapshot(document,row.id,reader));
    } else {
      manage.insertAdjacentHTML('beforeend',icon('out'));
      manage.title=t('Manage on the original MAL page','Orijinal MAL sayfasında düzenle');
    }
    const clips=data.clips;
    const {play,stopFilm}=trailerPlayer(clips,path('video'),busy,extra);
    if (clips.length) {
      const watch=action(t('Watch trailer','Fragmanı izle'),()=>play(clips[0]),'warm');
      watch.id='show-play';watch.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 3v18l15-9z"/></svg>');
      actions.append(watch);
    } else manage.classList.add('warm');
    actions.append(heart,manage);copy.append(actions);
    hero.append(key,copy,blurb);page.append(hero);
    const nav=make('div','show-nav');nav.setAttribute('role','navigation');nav.setAttribute('aria-label',t('Anime links','Anime bağlantıları'));
    page.append(nav);
    const headingFor=(title,route,link)=>{
      const head=make('div','section-head');
      head.append(make('h2','',title));
      if (route) head.append(anchor(path(route),link,'profile-all'));
      return head;
    };
    if (data.cast.length) {
      let cast=data.cast,limit=18,full=false;
      const section=make('section','home-rail show-cast');
      const head=headingFor(t('Characters & voices','Karakterler ve sesler'),'characters',t('MAL cast ↗','MAL kadrosu ↗'));
      const grid=make('div','cast-grid home-strip'),tools=make('div','cast-tools');
      const language=make('select',''),query=make('input',''),note=make('span','cast-note');
      const rail=stripControls(grid);
      const label=t('Search characters or voice actors','Karakter veya seslendiren ara');
      query.type='search';query.placeholder=label;query.setAttribute('aria-label',label);
      language.setAttribute('aria-label',t('Voice language','Seslendirme dili'));note.setAttribute('role','status');
      const extend=action(t('Full cast & dubs','Tüm kadro ve dublajlar'),()=>extra(extend,path('characters'),doc=>{
        const all=animeCast(doc);
        if (!all.length) return false;
        full=true;cast=all;
        ctx.index(cast.flatMap(r=>[r,...r.voices]));
        const langs=[...new Set(cast.flatMap(r=>r.voices.map(v=>v.lang)))].sort();
        const allLanguages=make('option','',t('All languages','Tüm diller'));
        allLanguages.value='';language.append(allLanguages);
        for (const l of langs) {const op=make('option','',l);op.value=l;language.append(op);}
        if (langs.includes('Japanese')) language.value='Japanese';
        language.hidden=!langs.length;query.hidden=false;extend.hidden=true;rail.hidden=true;
        grid.classList.add('expanded');drawCast();query.focus({preventScroll:true});return true;
      }),'cast-load');
      const more=action(t('Show more','Daha fazla'),()=>{limit+=18;drawCast();},'more-pairs');
      query.hidden=language.hidden=more.hidden=true;
      tools.append(query,language,note);head.insertBefore(extend,head.lastChild);head.append(rail);
      section.append(head,tools,grid,more);sections.set('cast',section);
      function voiceLink(person,cls) {
        const a=anchor(person.url,'',cls);
        if (person.images.length) a.append(poster(person));
        a.append(make('b','',person.title));a.title=person.title;
        return a;
      }
      function drawCast() {
        const q=fold(query.value);
        grid.replaceChildren();let count=0;
        for (const c of cast) {
          const voices=language.value?c.voices.filter(v=>v.lang===language.value):c.voices;
          if (language.value && !voices.length) continue;
          if (q && !fold([c.title,...voices.map(v=>v.title)].join(' ')).includes(q)) continue;
          if (++count>limit && full) continue;
          const item=make('div','cast-unit');
          const name=voiceLink(c,'cast-lead');
          if (/^(Main|Supporting)$/.test(c.role)) name.append(make('small','',c.role==='Main'?t('Main','Başrol'):t('Supporting','Yardımcı')));
          item.append(name);
          for (const v of voices) item.append(voiceLink(v,'cast-voice'));
          grid.append(item);
        }
        more.hidden=!full || count<=limit;
        note.textContent=!full?'':count?fmt.format(count)+' / '+fmt.format(cast.length)+t(' roles',' rol'):t('No matches. Try another name or language.','Eşleşme yok. Başka bir ad veya dil dene.');
      }
      language.onchange=query.oninput=()=>{limit=18;drawCast();};
      drawCast();
      const art=make('div','show-panels');
      const leads=data.cast.filter(r=>r.images.length).slice(0,3);
      for(const c of leads) {
        const face=action('',()=>{
          if (section.classList.contains('omitted')) {location.href=location.origin+c.url;return;}
          if (full) {
            query.value=c.title;
            if (!c.voices.some(v=>v.lang===language.value)) language.value=c.voices[0]?.lang || '';
            drawCast();
          }
          const selected=grid.querySelector('a[href="'+location.origin+c.url+'"]');
          if (selected) jump(selected);else jump(section);
        });
        face.setAttribute('aria-label',c.title);face.append(poster(c,true));
        const tag=make('span','',c.title);
        if (c.voices[0]) tag.append(make('small','',c.voices[0].title));
        face.append(tag);art.append(face);
        face.firstChild.addEventListener('error',()=>{if(face.firstChild.hidden) face.hidden=true;});
      }
      if (leads.length>=2) hero.append(art);else hero.classList.add('no-panels');
    } else hero.classList.add('no-panels');
    if (similar.length) {
      const recs=channelRail({label:t('Similar anime','Benzer animeler'),rows:similar,url:path('userrecs')},'similar');
      if (similar.length>1) {
        const strip=recs.querySelector('.home-strip');
        let pool=[];
        const pick=action('',()=>{
          if (!pool.length) pool=[...strip.children].filter(a=>!a.classList.contains('picked'));
          for (const a of strip.children) a.classList.remove('picked');
          const a=pool.splice(Math.floor(Math.random()*pool.length),1)[0];
          a.classList.add('picked');jump(a);
        },'show-icon');
        pick.innerHTML=icon('random');pick.title=t('Pick a recommendation','Bir öneri seç');pick.setAttribute('aria-label',pick.title);
        recs.querySelector('h2').after(pick);
      }
      sections.set('similar',recs);
    }
    if (related.length) {
      const list=make('section','home-rail'),links=make('div','related-list');
      list.append(headingFor(t('Related entries','Bağlantılı eserler')),links);
      for (const r of related) {
        const a=anchor(r.url,'','related-entry'),label=make('span','');
        label.append(make('small','',r.sub),make('b','',r.title));
        if (r.images.length) a.append(poster(r));
        a.append(label);a.insertAdjacentHTML('beforeend',icon('right'));links.append(a);
      }
      sections.set('related',list);
    }
    if (row.episodes>1 || !row.episodes && row.format==='TV') {
      const guide=make('section','home-rail'),episodes=make('div','show-episodes');
      const head=headingFor(t('Episode guide','Bölüm rehberi'),'episode',t('MAL episodes ↗','MAL bölümleri ↗'));
      const pages=make('div','episode-controls'),note=make('span','');
      note.setAttribute('role','status');
      const reveal=action('',()=>{
        episodes.classList.toggle('spoilers');revealLabel();
      },'profile-all');
      function revealLabel() {
        const shown=episodes.classList.contains('spoilers');
        reveal.textContent=shown?t('Hide titles','Başlıkları gizle'):t('Reveal titles','Başlıkları göster');
        reveal.setAttribute('aria-pressed',String(shown));
      }
      revealLabel();reveal.hidden=true;
      const open=action(t('Browse episodes','Bölümlere göz at'),()=>loadPart(open,path('episode')),'cast-load');
      function loadPart(btn,route) {
        if (pages.querySelector(':disabled')) return;
        note.textContent='';
        extra(btn,route,doc=>{
          const links=new Map(),ranges=new Map(),basePath=path('episode');
          for (const a of doc.querySelectorAll('.episode-title a[href],.episode-list-data a[href]')) {
            const url=safePath(a),n=Number(url.split('/').pop());
            if (!Number.isSafeInteger(n) || n<=0 || url!==basePath+'/'+n || !text(a) || links.has(n)) continue;
            const link=anchor(url,'','show-episode');
            link.append(make('b','',t('Episode ','Bölüm ')+n),make('span','',text(a)));
            const date=text(a.closest('tr')?.querySelector('.episode-aired'));
            if (date) link.append(make('small','',date));
            const discussion=a.closest('tr')?.querySelector('[data-topic-id]')?.dataset.topicId;
            if (/^[1-9]\d{0,9}$/.test(discussion)) {
              const pair=make('div','episode-pair'),topic=anchor('/forum/?topicid='+discussion,t('Discuss','Tartış'));
              topic.setAttribute('aria-label',t('Discuss episode ','Bölümü tartış · ')+n);
              pair.append(link,topic);links.set(n,pair);
            } else links.set(n,link);
          }
          if (!links.size) return false;
          for (const a of doc.querySelectorAll('a[href*="episode?offset="]')) {
            const url=malURL(a),offset=url?.searchParams.get('offset');
            if (url?.pathname!==basePath || !/^\d{1,6}$/.test(offset) || !/^\d+\s*[-–]\s*\d+$/.test(text(a))) continue;
            const other=action(text(a),()=>loadPart(other,basePath+'?offset='+offset));
            other.setAttribute('aria-pressed',String(+(new URL(route,location.origin)).searchParams.get('offset')===+offset));
            ranges.set(offset,other);
          }
          open.hidden=true;reveal.hidden=false;
          pages.replaceChildren(...ranges.values(),note);
          episodes.replaceChildren(...links.values());episodes.scrollTop=0;
          episodes.classList.remove('spoilers');revealLabel();reveal.focus({preventScroll:true});
          return true;
        });
      }
      pages.append(open,note);head.insertBefore(reveal,head.lastChild);
      guide.append(head,pages,episodes);sections.set('guide',guide);
    }
    const facts=make('section','home-rail'),metaList=make('div','show-facts');
    for (const [k,label] of [['Japanese','Japonca'],['Aired','Yayın tarihleri'],['Status','Durum'],['Source','Kaynak'],['Duration','Süre'],['Studios','Stüdyolar'],['Rating','Yaş sınırı'],['Favorites','Favoriler']]) {
      const value=field(k);
      if (!value) continue;
      const info=make('div','');
      info.append(make('small','',t(k,label)),make('b','',value));metaList.append(info);
    }
    if (metaList.childElementCount) {
      facts.append(headingFor(t('Production & details','Yapım ve ayrıntılar')),metaList);
      sections.set('facts',facts);
    }
    const shortcuts=new Map();
    for (const [id,part,label] of [
      ['cast','characters',t('Cast','Kadro')],['similar','userrecs',t('Similar','Benzerler')],
      ['related','',t('Related','Bağlantılı')],['guide','episode',t('Episodes','Bölümler')],['facts','',t('Details','Ayrıntılar')]
    ]) {
      const target=sections.get(id);
      if (target) {
        target.tabIndex=-1;
        const item=action(label,()=>jump(target));
        if (['cast','similar','related'].includes(id)) item.className='show-jump';
        shortcuts.set(id,item);nav.append(item);
      } else if (part && (id!=='guide' || row.episodes!==1)) nav.append(anchor(path(part),label+' ↗'));
    }
    for (const [route,title] of [['video',t('Videos','Videolar')],['reviews',t('Reviews','İncelemeler')],['forum',t('Forum','Forum')]])
      nav.append(anchor(path(route),title+(route==='video'?' ↗':'')));
    nav.append(reviewAction(row.id,row.title));
    const hideLinks=hidden=>{for (const [id,item] of shortcuts) item.hidden=hidden.has(id);};
    ctx.changed=hideLinks;
    const prefs=configurePortal(ctx,sections);
    hideLinks(prefs.hidden);
    ctx.index([row,...similar,...related,...data.cast.flatMap(c=>[c,...c.voices])]);
    let started=false;
    function shelf() {
      markHeart(heart,row);
      heart.title=favorites.has(row.id)?t('Remove from local favorites','Yerel favorilerden çıkar'):t('Save to local favorites','Yerel favorilere ekle');
      heart.setAttribute('aria-label',heart.title);
      key.classList.toggle('saved-show',favorites.has(row.id));
      for (const link of page.querySelectorAll('.shelf-link')) link.classList.toggle('saved-show',favorites.has(Number(link.pathname.split('/')[2])));
    }
    portal={shelf,show(){
      if (!started) {started=true;loadFavorites().finally(()=>{heart.disabled=false;shelf();});}
    },hide(){
      stopFilm();
      for (const task of busy.values()) task.abort();
    }};
    showPortal(ctx);
  }

  function mountProfile() {
    const blocks=profileBlocks(document,owner);
    if (!blocks || location.hash || location.search) return;
    const {left,right,available,groups}=blocks;
    const listPath=kind=>'/'+kind+'list/'+owner;
    const reader=account();
    const ctx=openPortal(reader);
    const page=ctx.page;
    for (const group of groups) ctx.index(group.rows);
    const hero=make('section','profile-hero');
    const identity=make('div','identity');
    const portrait=make('div','portrait');
    portrait.innerHTML=icon('logo');
    const photo=picture(left.querySelector('.user-image img'));
    if (photo.length) portrait.append(poster({images:photo},true));
    const bio=make('div','profile-name');
    bio.append(make('h1','',owner));
    const links=make('div','profile-links');
    for (const kind of available) {
      const a=anchor(listPath(kind),kind==='anime'?t('Anime list','Anime listesi'):t('Manga list','Manga listesi'));
      a.id='open-'+kind;a.insertAdjacentHTML('beforeend',icon('right'));links.append(a);
    }
    bio.append(links);identity.append(portrait,bio);hero.append(identity);
    page.append(hero);
    const dashboard=make('div','activity-summary');
    const metrics=make('div','profile-figures'),statusBar=make('div','profile-bar'),menu=make('div','profile-status');
    const feed=make('section','recent'),tabs=make('div','profile-tabs');
    const sectionHead=make('div','section-head');
    const media=available.filter(k=>blocks.stats(k));
    const statusName={...labels,1:t('Watching','İzleniyor'),6:t('Planned','Planlandı')};
    const mediaName={anime:'Anime',manga:'Manga'};
    const localUpdate=value=>{
      if (!tr) return value;
      const words={'Plan to Watch':'Planlandı','Plan to Read':'Planlandı','Watching':'İzleniyor','Reading':'Okunuyor',
        'On-Hold':'Beklemede','Dropped':'Bırakıldı','Completed':'Tamamlandı','Scored':'Puan','Today':'Bugün','Yesterday':'Dün'};
      return value.replace(/Plan to Watch|Plan to Read|Watching|Reading|On-Hold|Dropped|Completed|Scored|Today|Yesterday/g,word=>words[word]);
    };
    const metric=(name,value)=>{
      if (!value) return;
      const node=make('div','');
      node.append(make('strong','',value),make('span','',name));metrics.append(node);
    };
    function showStatsFor(kind) {
      for (const btn of tabs.children) btn.setAttribute('aria-pressed',String(btn.dataset.media===kind));
      const section=blocks.stats(kind);
      const figures=[...section.querySelectorAll('.stats-data li')].map(el=>text(el.lastElementChild));
      const scores=[...section.querySelectorAll('.stat-score > div')].map(el=>text(el).split(':').at(-1).trim());
      const manga=kind==='manga';
      metrics.replaceChildren();menu.replaceChildren();statusBar.replaceChildren();
      metric(t('Titles','Yapım'),figures[0]);
      metric(manga?t('Chapters','Bölüm'):t('Episodes','Bölüm'),figures[2]);
      metric(t('Days','Gün'),scores[0]);
      metric(t('Mean score','Ort. puan'),scores[1]);
      for (const a of section.querySelectorAll('.stats-status li a[href]')) {
        if (safePath(a).toLowerCase()!==listPath(kind).toLowerCase()) continue;
        const n=Number(new URL(a.getAttribute('href'),location.origin).searchParams.get('status'));
        if (![1,2,3,4,6].includes(n)) continue;
        const count=text(a.nextElementSibling);
        if (!count) continue;
        const label=manga && n===1?t('Reading','Okunuyor'):statusName[n];
        const jump=anchor(listPath(kind)+'?status='+n,label,'status-jump');
        jump.dataset.status=n;jump.append(make('b','',count));menu.append(jump);
        const amount=Number(count.replace(/[^0-9]/g,''));
        if (amount) {
          const seg=make('i','');seg.dataset.status=n;seg.style.flexGrow=amount;seg.title=label+' · '+count;
          statusBar.append(seg);
        }
      }
      statusBar.hidden=!statusBar.childElementCount;
      feed.replaceChildren();
      const title=make('div','section-head');
      title.append(make('h2','',manga?t('Latest manga updates','Son manga güncellemeleri'):t('Latest anime updates','Son anime güncellemeleri')),
        anchor('/history/'+owner+'/'+kind,t('History','Geçmiş'),'profile-all'));
      const updates=make('div','recent-items');
      for (const el of right.querySelectorAll(':scope > .updates.'+kind+' .statistics-updates,:scope > #statistics .updates.'+kind+' .statistics-updates')) {
        const row=entry(el.querySelector('a.image'),kind);
        if (!row) continue;
        const a=anchor(row.url,'','recent-link'),copy=make('span','');
        const line=text(el.querySelector('.data > .fn-grey2'));
        copy.append(make('b','',row.title),make('small','',localUpdate(line)),make('time','',localUpdate(text(el.querySelector('.graph-content .fn-grey2')))));
        a.append(poster(row),copy);updates.append(a);
      }
      feed.append(title,updates);feed.hidden=!updates.childElementCount;
    }
    if (media.length) {
      for (const kind of media) {
        const btn=make('button','',mediaName[kind]);
        btn.dataset.media=kind;btn.onclick=()=>showStatsFor(kind);tabs.append(btn);
      }
      sectionHead.append(tabs,anchor('/profile/'+owner+'/statistics',t('All stats','İstatistikler'),'profile-all'));
      dashboard.append(sectionHead,metrics,statusBar,menu);hero.append(dashboard);
      showStatsFor(media[0]);
    }
    const taste=available.includes('anime')?tasteMap(blocks):null;
    if (reader.toLowerCase()!==owner.toLowerCase()) {
      const slot=make('section','duet-panel');
      slot.setAttribute('aria-label',t('Compare profiles','Profilleri karşılaştır'));
      page.append(slot);
      const duet=profileDuet(slot,blocks,reader,taste);
      portal={show:duet.show,hide(){duet.hide();taste?.hide();},clear(){duet.clear();taste?.clear();}};
    } else if (taste) {portal=taste;ctx.self=true;}
    if (groups.length) {
      const section=make('section','profile-collection'),heading=make('div','section-head');
      const strip=make('div','collection-strip'),choices=make('div','profile-tabs'),arrows=make('div','strip-controls');
      arrows.innerHTML=button('strip-prev','left',t('Previous favorites','Önceki favoriler'))+button('strip-next','right',t('Next favorites','Sonraki favoriler'));
      heading.append(make('h2','',t('Favorites','Favoriler')),choices,anchor('/profile/'+owner+'/favorites',t('View all','Tümü'),'profile-all'),arrows);
      section.append(heading,strip);page.append(section);
      const prev=$('#strip-prev'),next=$('#strip-next');
      const limits=()=>{
        prev.disabled=strip.scrollLeft<=1;
        next.disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-1;
      };
      const shift=d=>strip.scrollBy({left:d*Math.max(1,strip.clientWidth-strip.firstElementChild.offsetWidth),
        behavior:motionEnabled('effects')?'smooth':'instant'});
      prev.onclick=()=>shift(-1);next.onclick=()=>shift(1);
      strip.onscroll=limits;
      new ResizeObserver(limits).observe(strip);
      function showFavorites(group) {
        for (const el of choices.children) el.setAttribute('aria-pressed',String(el.dataset.kind===group.label));
        strip.replaceChildren();strip.scrollLeft=0;
        group.rows.forEach((row,i)=>{
          const a=anchor(row.url,'','profile-cover');
          a.setAttribute('aria-label',row.title);
          const label=make('span','');
          label.append(make('b','',row.title));
          if (row.sub) label.append(make('small','',row.sub));
          a.append(poster(row,i<5),label);
          if (!row.images.length) a.classList.add('missing');
          strip.append(a);
        });
        requestAnimationFrame(limits);
      }
      for (const group of groups) {
        const btn=make('button','',group.label);
        btn.dataset.kind=group.label;
        btn.append(make('small','',fmt.format(group.rows.length)));
        btn.onclick=()=>showFavorites(group);choices.append(btn);
      }
      showFavorites(groups[0]);
    }
    const sections=new Map();
    if (groups.length) sections.set('favorites',$('.profile-collection'));
    if (media.length) sections.set('updates',feed);
    if (taste) sections.set('taste',taste.section);
    const social=community(blocks,bio,links);
    if (social.childElementCount) sections.set('social',social);
    configurePortal(ctx,sections);
    showPortal(ctx);
  }
  // Intros belong to the visible gallery, never to the native loading or consent curtain.
  // Match the physical viewport, with a bounded draw buffer on high-DPI displays.
  function fitOpening(canvas,width,height) {
    const ratio=Math.min(devicePixelRatio||1,2,2160/Math.max(width,height),Math.sqrt(2359296/Math.max(1,width*height)));
    const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
  }
  // Ease back onto the 2.4 s timeline after a stalled frame, without extending playback.
  function openingClock(from=0,shown=from) {
    let previous=from;
    return elapsed=>{
      if(elapsed>=2400)return 2400;
      const delta=Math.max(0,elapsed-previous);
      const rate=1+Math.min(.55,Math.max(0,previous-shown)/240);
      previous=Math.max(previous,elapsed);
      shown=Math.min(previous,shown+Math.min(48,delta*rate));
      return shown;
    };
  }
  function openingScenes() {
    const names=['Ember Seal','Vermilion Sky','Azure Sight','Moon Sever','Astral Tide'];
    const current=()=>{const value=setting('intro');return names.includes(value)||value==='random'||value==='off'?value:names[0];};
    let stop=null,attempted=false,resumeAt=null,started=null;
    let lastPreview='',running='',paused='',pending=null,lastDrawn=0,preparing=false;
    const randomScene=last=>{
      const candidates=names.filter(name=>name!==last);
      return candidates[Math.floor(Math.random()*candidates.length)];
    };
    function controls() {
      const group=make('div','intro-options'),picker=make('details',''),title=make('summary','');
      const value=make('b',''),grid=make('div','intro-grid');
      const preview=action(t('Preview','Önizle'),()=>play(current()),'intro-preview');
      const note=make('small','',t('Once per tab · 2.4 s','Sekmede bir kez · 2,4 sn'));
      const display=name=>name==='random'?t('Random','Rastgele'):name==='off'?t('Off','Kapalı'):name;
      note.setAttribute('role','status');
      function refresh() {
        const name=current();
        value.textContent=display(name);
        note.textContent=name==='random'?t('New visit or reload · No repeats','Yeni girişte veya yenilemede · Tekrarsız'):t('Once per tab · 2.4 s','Sekmede bir kez · 2,4 sn');
        preview.disabled=name==='off';note.hidden=name==='off';
        for(const btn of grid.children)btn.setAttribute('aria-pressed',String(btn.dataset.intro===name));
      }
      const thumb=make('span','intro-still'),label=make('span','');
      label.append(make('small','',t('Opening animation','Açılış animasyonu')),value);
      title.append(thumb,label);
      function still(){
        const index=names.indexOf(current());
        thumb.replaceChildren();thumb.setAttribute('aria-hidden','true');
        if(index<0){thumb.textContent=current()==='off'?'—':'⇄';return;}
        const canvas=make('canvas','');canvas.width=160;canvas.height=90;
        try {createIntroRenderer()(canvas,index,1710);thumb.append(canvas);} catch { /* Keep label. */ }
      }
      const visible=new IntersectionObserver(entries=>{
        if(entries.some(e=>e.isIntersecting)){visible.disconnect();still();}
      });
      visible.observe(title);
      picker.append(title,grid);
      picker.ontoggle=()=>{
        if(!picker.open)return;
        requestAnimationFrame(()=>{
          if(picker.open)group.scrollIntoView({block:group.offsetHeight>group.parentElement.clientHeight?'start':'nearest',behavior:'instant'});
        });
        if(grid.childElementCount)return;
        for(const name of [...names,'random','off']){
          const pick=action(display(name),()=>{
            const saved=saveSetting('intro',name);
            refresh();
            if(!saved)note.textContent=t('Storage unavailable. This page only.','Kayıt yapılamadı. Yalnız bu sayfada geçerli.');
            still();
          });
          pick.dataset.intro=name;grid.append(pick);
          if(name==='random'){
            const mark=make('span','intro-shuffle');
            mark.innerHTML='<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3c7 0 10 16 17 16h4m-4-4 4 4-4 4M4 24h3c3 0 5-3 7-6m4-5c2-3 4-5 6-5h4m-4-4 4 4-4 4"/></svg>';
            pick.prepend(mark);
          }
        }
        refresh();
        try {
          const draw=createIntroRenderer();
          names.forEach((_,i)=>{
            const canvas=make('canvas','');canvas.width=252;canvas.height=142;
            draw(canvas,i,1710);grid.children[i].prepend(canvas);
          });
        } catch { /* Text choices still work without Canvas. */ }
      };
      refresh();group.append(picker,preview,note);
      return group;
    }
    function play(name,offset=null) {
      if(name==='random')name=randomScene(lastPreview||setting('lastIntro'));
      const index=names.indexOf(name);
      if (index<0 || app.hidden || document.hidden || hasDialog()) return;
      stop?.();
      if(offset===null)lastPreview=name;
      running=name;
      const cover=make('button','intro-screen'),canvas=make('canvas','');
      cover.type='button';cover.dataset.scene=name;
      cover.append(canvas,make('span','',t('Skip','Atla')+'  ·  Esc'));
      const events=new AbortController(),options={signal:events.signal,capture:true};
      let raf=0,timer=0,draw;
      function finish() {
        events.abort();clearTimeout(timer);cancelAnimationFrame(raf);cover.remove();stop=null;started=null;preparing=false;
        if(offset!==null && !root.activeElement && !app.hidden && !hasDialog())scroller.focus({preventScroll:true});
      }
      stop=finish;
      function size() {
        fitOpening(canvas,innerWidth,innerHeight);
      }
      cover.onclick=e=>{e.stopPropagation();finish();};
      window.addEventListener('keydown',e=>{
        if(e.ctrlKey || e.metaKey || e.altKey)return;
        if(['Escape',' ','Enter'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();}
        finish();
      },options);
      window.addEventListener('resize',size,options);
      window.addEventListener('pagehide',finish,options);
      document.addEventListener('visibilitychange',finish,options);
      reduceMotion.addEventListener('change',finish,options);
      const position=openingClock(offset??0,offset?lastDrawn:0);
      let start=performance.now()-(offset??0);
      if(offset!==null)started=start;
      function frame(now) {
        const elapsed=Math.max(0,now-start);
        if(elapsed>=2400 || !cover.isConnected || app.hidden){finish();return;}
        try {
          lastDrawn=position(elapsed);
          draw(canvas,index,lastDrawn);
          if(elapsed>2040)cover.style.opacity=String((2400-elapsed)/360);
          raf=requestAnimationFrame(frame);
        } catch {finish();}
      }
      // Compile the selected scene's drawing paths under the existing loading mark.
      // Compositing matters here: hidden canvases can defer rasterization to playback.
      function prepare() {
        const samples=[2140,860,1710,330];
        const mark=loadingRoot.querySelector('svg').cloneNode(true);
        cover.append(mark);cover.dataset.preparing='art';
        preparing=true;
        let part=0,steady=0,previous=performance.now();
        function warm() {
          if(!cover.isConnected || app.hidden){finish();return;}
          const now=performance.now();
          if(part<samples.length){
            try {draw(canvas,index,samples[part++]);} catch {finish();return;}
          } else steady=now-previous<40?steady+1:0;
          previous=now;
          // Composite the gallery before the fade, while the mask is still in place.
          if(cover.dataset.preparing==='art' && (steady>=3 || now-start>=980)){
            cover.dataset.preparing='gallery';steady=0;
          }
          if(steady<4 && now-start<1250){
            raf=requestAnimationFrame(warm);
            return;
          }
          mark.remove();delete cover.dataset.preparing;preparing=false;
          start=started=performance.now();
          clearTimeout(timer);timer=setTimeout(finish,2650);
          frame(start);
        }
        warm();
      }
      timer=setTimeout(finish,offset===0?3900:2650-(offset??0));
      try {
        size();draw=createIntroRenderer();root.append(cover);
        if(offset===0)prepare();else frame(performance.now());
      } catch {finish();}
    }
    function visible(open,blocked=false) {
      if(!open){
        root.querySelector('.intro-hold')?.remove();
        paused=running;
        resumeAt=blocked && started!==null ? (preparing?0:performance.now()-started) : null;
        stop?.();return;
      }
      if(nativeFirst)return;
      // A background tab can be composited before visibilitychange fires.
      // Do not expose the gallery while the first visible frame is pending.
      if(document.hidden){
        if(!attempted && !root.querySelector('.intro-hold'))root.append(make('div','intro-hold'));
        return;
      }
      root.querySelector('.intro-hold')?.remove();
      if(resumeAt!==null){
        const elapsed=resumeAt;resumeAt=null;
        if(elapsed<2100 && motionEnabled('effects'))play(paused,elapsed);
        return;
      }
      if(pending){pending();return;}
      if(attempted)return;
      attempted=true;
      const mode=current();
      try {
        if(sessionStorage.getItem('mpg.introSeen')){
          if(mode!=='random')return;
          const nav=performance.getEntriesByType('navigation')[0]?.type;
          const from=document.referrer || window.navigation?.activation?.from?.url || '';
          if(nav!=='reload' && (nav!=='navigate' || from.startsWith(location.origin+'/')))return;
        }
        sessionStorage.setItem('mpg.introSeen','1');
      } catch {return;}
      if(!motionEnabled('effects') || mode==='off')return;
      function begin(){
        if(stop || !motionEnabled('effects'))return;
        if(app.hidden || document.hidden || hasDialog()){
          pending=pick;
          return;
        }
        const selected=mode==='random'?randomScene(setting('lastIntro')):mode;
        play(selected,0);
        if(stop)saveSetting('lastIntro',selected);
      }
      // Serialize only simultaneous random picks, never wait for another tab to finish playback.
      function pick(){
        pending=null;
        if(mode==='random' && navigator.locks && typeof AbortSignal.timeout==='function'){
          const veil=make('div','intro-wait');
          root.append(veil);
          const release=()=>{veil.remove();begin();};
          try {
            navigator.locks.request('mpg.intro-pick',{signal:AbortSignal.timeout(150)},release).catch(release);
          } catch { release(); }
        } else begin();
      }
      pick();
    }
    return {controls,visible};
  }
  function createIntroRenderer() {
    const PI=Math.PI,T=2*PI,{sin,cos,abs,sqrt,pow}=Math, clamp=x=>Math.min(1,Math.max(0,x));
    function step(a,b,x){let n=clamp((x-a)/(b-a));return n*n*(3-2*n)}
    const out=(a,b,x)=>1-(1-clamp((x-a)/(b-a)))**4;
    let seed=92;
    const rnd=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    let c;
    function wrap(fn){c.save();fn();c.restore()}
    function at(x,y,a,s,fn){wrap(()=>{c.translate(x,y);c.rotate(a);c.scale(s,s);fn()})}
    function path(p,f,l,w=1){let a=typeof p==='string'?new Path2D(p):p;if(f){c.fillStyle=f;c.fill(a,'evenodd')}if(l){c.lineWidth=w;c.strokeStyle=l;c.stroke(a)}}
    function line(x,y,X,Y,l,w=1){c.beginPath();c.strokeStyle=l;c.lineWidth=w;c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
    function box(x,y,w,h,f){c.fillStyle=f;c.fillRect(x,y,w,h)}
    function disc(x,y,r,f,l,w=1,a=0,b=T){if(r<=0)return;let p=new Path2D;p.arc(x,y,r,a,b);path(p,f,l,w)}
    function stops(g,z){z.forEach((v,i)=>g.addColorStop(i/(z.length-1),v));return g}
    function lin(x,y,X,Y,...z){return stops(c.createLinearGradient(x,y,X,Y),z)}
    function halo(x,y,r,col,alpha=1,ratio=1){if(r<=0)return;wrap(()=>{c.translate(x,y);c.scale(1,ratio);c.globalAlpha*=clamp(alpha);let g=c.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,col);g.addColorStop(.28,col+'90');g.addColorStop(1,col+'00');box(-r,-r,2*r,2*r,g)})}
    function flare(x,y,s,f){at(x,y,0,s,()=>path('M0 -25 Q1 -2 16 0 Q1 1 0 25 Q-1 1 -16 0 Q-1 -1 0 -25',f))}
    const logo=new Path2D('M3.5 7.5Q3.5 4.5 6 5.5L12.4 9Q16 7.8 19.6 9L26 5.5Q28.5 4.5 28.5 7.5L27.1 19Q26.1 24 16 28Q5.9 24 4.9 19Z M7 12.6Q7 19 14.7 19Q13.4 13.5 7 12.6 M25 12.6Q25 19 17.3 19Q18.6 13.5 25 12.6');
    function mask(size,fill,l,w){at(0,0,0,size/25,()=>{c.translate(-16,-16);path(logo,fill,l,w)})}
    function glowline(x,y,r,f,amount){if(amount<=0)return;wrap(()=>{c.globalAlpha*=clamp(amount);halo(x,y,r,f,.52,.042);halo(x,y,r*.22,f,.65,.27);box(x-r,y-.65,2*r,1.3,lin(x-r,y,x+r,y,f+'00',f,'#ffffff',f,f+'00'));flare(x,y,r/195,'#fffce3')})}
    const grain=document.createElement('canvas');grain.width=grain.height=256;
    {let g=grain.getContext('2d'),im=g.createImageData(256,256);for(let i=0;i<im.data.length;i+=4){let v=rnd()*255;im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255}g.putImageData(im,0,0)}
    const filmPatterns=new WeakMap;
    function film(a){wrap(()=>{
     if(!filmPatterns.has(c))filmPatterns.set(c,c.createPattern(grain,'repeat'));
     c.globalAlpha=a;c.globalCompositeOperation='overlay';box(-1100,-500,2200,1000,filmPatterns.get(c))
    })}
    const dark='#100e0c';
    const memo=new Map;
    let density=1,lastScene=-1;
    function sceneScale(w,h,i){
     const s=Math.min(w/645,h/630,Math.max(w/1840,h/740,Math.min(w/780,h/675)));
     if(lastScene!==i || density!==s){memo.clear();density=s;lastScene=i}
     return s
    }
    function vignette(w,h,s){
     if(w/s>1850 || h/s>742){
      for(const side of [-1,1]){
       if(h/s>742)box(-w/s,side*304,2*w/s,side*(h/s),lin(0,side*304,0,side*396,'#100e0c00',dark));
       if(w/s>1850)box(side*825,-h/s,side*w/s,2*h/s,lin(side*825,0,side*994,0,'#100e0c00',dark));
      }
     }
    }
    function layer(key,w,h,fn,pixelsPerUnit=1){
     if(!memo.has(key)){
      const old=c,oldSeed=seed,el=document.createElement('canvas');
      const ratio=Math.min(1,density*(key==='ring'||key==='eye'?1.62:1.24)/pixelsPerUnit);
      el.width=Math.ceil(w*ratio);el.height=Math.ceil(h*ratio);
      try{
       c=el.getContext('2d');c.scale(el.width/w,el.height/h);c.lineJoin=c.lineCap='round';
       seed=734;fn();memo.set(key,el)
      }finally{seed=oldSeed;c=old}
     }
     return memo.get(key)
    }
    function seal(t){
    const draw=out(.06,.99,t),close=step(2.04,2.39,t),lock=step(.36,.97,t),spark=step(.34,.65,t)*(1-step(1.1,1.66,t));
    const gold='#ffba61',pale='#ffe4a2';
    box(-1100,-400,2200,800,'#100d0e');
    halo(0,-25,580,'#a4350a',.23+.17*spark);halo(0,12,290,'#f06711',.35+.45*spark);
    for(let i=0;i<290;i++){
     let a=rnd()*T,v=rnd(),r=100+rnd()**1.6*650+v*t*39,x=r*cos(a),y=r*sin(a)*.76-35*t*v;
     c.globalAlpha=(.16+v*.66)*step(0,.35,t)*(1-close)*(.66+.34*sin(i+t*4));
     if(i%7===0)halo(x,y,6+v*8,'#ff7012',.55);
     line(x,y,x+sin(a)*v*2,y-1-v**4*6,i%3?gold:'#fff2d5',.6+v**4*1.8);
    }
    c.globalAlpha=1;
    const sigils=['M-5 -7L0 7 5 -7M-5 1H5','M0 -9V9M-5 -6L0 0 5 -6','M-5 7L5 -6V6L-5 -6','M0 -8L5 0 0 8 -5 0ZM0 -8V8','M-5 6L4 -2 -3 -7M-5 -1L1 6','M-4 -7L4 -2 -4 3 2 7','M-5 -6V6L5 -7V6'];
    const ring=layer('ring',1080,1080,()=>{
     c.translate(540,540);c.scale(2,2);
     for(const r of [176,179,186,211,218,220])disc(0,0,r,null,r===211?pale:'#f59f52aa',r===218?1.4:.65);
     for(let i=0;i<180;i++)at(0,0,i*T/180,1,()=>{
     line(0,-216,0,i%5?-214:-210,pale,i%5?.7:1.2);
     if(i%5===0)at(0,-198,0,1,()=>path(sigils[(i/5)%7],null,pale,1.15));
     if(i%15===0)path('M0 -242L6 -222L0 -211L-6 -222ZM-11 -225L0 -205L11 -225',null,pale,.95);
     });
    },2);
    c.save();c.translate(0,-48*draw);
    at(0,0,0,(1.08-.15*draw+.016*t)*(1-close*.48),()=>{
     c.globalAlpha=draw;
     for(let j=0;j<3;j++){disc(0,0,258+j*44,null,'#ffb66031',.7,-PI/2,-PI/2+T*draw);disc(0,0,250+j*44,null,'#ffb66030',.5)}
     at(0,0,-.48+.39*draw+t*.091+close*.65,1,()=>{
      let p=new Path2D;p.moveTo(0,0);p.arc(0,0,300,-PI/2,-PI/2+T*draw);c.clip(p);c.drawImage(ring,-270,-270,540,540);
     });
     for(let j=0;j<8;j++)at(0,0,j*PI/4-.18*t,1,()=>{
      path('M0 -176 L124 -124 L176 0 L0 -176 L-124 124',null,'#ffac5b60',.85);
      line(0,-181,0,-164,pale,1);disc(0,-175,2.6,pale);
      if(j%2===0){halo(0,-175,27,'#f26812',.6);flare(0,-175,.64,'#fff3c3')}
     });
     for(let i=0;i<4;i++){
      let a=i*PI/2+.24*t;
      disc(0,0,157,null,pale,1.25,a,a+draw*1.4);
      disc(0,0,150,null,'#efac6a',.6,a+.08,a+draw*1.35+.08)
     }
     disc(0,0,119,'#1b0e09','#ffb45a88',.8);
     halo(0,-19,133,'#883212',.65);halo(0,0,102,'#f46a10',.25);
    });
    for(let i=0;i<2;i++)at(0,0,i*PI,1,()=>{
     let x=307+(1-draw)*360+55*close;
     line(x,0,890,0,lin(x,0,780,0,gold,'#ad500000'),.8);
     glowline(x+21,0,65,'#ffad4c',.78*draw*(1-close));
     for(let j=0;j<3;j++)at(x+30*j,0,0,1-j*.27,()=>path('M-9 0L0 4L9 0L0 -4Z',j===1?gold:'#2c1610',gold,.8));
    });
    at(0,-2,0,(.6+lock*.4)*(1-close*.45),()=>{
     c.globalAlpha=step(.14,.58,t)*(1-close);c.shadowBlur=18;c.shadowColor='#ff701499';
     mask(127,lin(-10,-55,18,67,'#fffbe7','#ffedc5','#ffc16a','#ef7938'),'#ffe5ab',.18);
     c.shadowBlur=0;
     wrap(()=>{c.scale(127/25,127/25);c.translate(-16,-16);c.clip(logo,'evenodd');let x=-22+step(.52,1.39,t)*75;box(-5,-1,43,36,lin(x-6,0,x+7,5,'#fff0','#ffffed','#fff0'))});
    });
    c.restore();
    wrap(()=>{
     const reveal=step(.36,.75,t)*(1-close);
     c.globalAlpha=reveal;
     c.textAlign='center';c.textBaseline='middle';
     c.font='600 46px Georgia, serif';
     const title='MyAnimeList', spacing=5+14*(1-step(.47,1.24,t));
     const widths=Array.from(title,ch=>c.measureText(ch).width+spacing);
     let x=-widths.reduce((a,b)=>a+b,0)/2;
     const y=236;
     halo(0,y,290,'#0e0806',.98,.32);
     for(let i=0;i<title.length;i++){
       const cx=x+widths[i]/2,a=.64+i*.074,p=step(a,a+.23,t),s=sin(p*PI);
       if(p<1)at(cx,y-10*p,.1*s,1.7+.45*s,()=>{
         c.globalAlpha=reveal*(1-p);path(sigils[(i*3+Math.floor(t*12))%7],null,gold,1.22)
       });
       halo(cx,y,42,'#ff9925',s*.85);
       if(p>0)wrap(()=>{
         c.globalAlpha=reveal*p;c.fillStyle=lin(0,y-20,0,y+24,'#fff9dc','#ffe6b1','#ffb659');
         c.fillText(title[i],cx,y+7*(1-p));flare(cx,y+23,.5*s,'#fff1bc')
       });
       x+=widths[i]
     }
     const u=step(.85,1.77,t);
     for(let j of [-1,1]){
      line(j*14,277,j*(14+106*u),277,lin(0,0,j*126,0,gold,'#ffa54200'),1)
     }
     at(0,277,PI/4,u,()=>box(-3,-3,6,6,pale))
    });
    film(.066)
    }
    function ink(t){
    const lift=out(0,1.62,t),end=step(1.88,2.42,t),red='#c63925',black='#171b1c';
    box(-1050,-400,2100,800,lin(0,-350,0,350,'#dbccae','#fff3d6','#eee3ca'));
    const scenery=layer('ridges',2160,1020,()=>{
     c.translate(1080,460);
     function ridge(y,amp,f,phase){
     const h=x=>y+amp*(.55*sin(x*.008+phase)+.16*cos(x*.026)+.058*cos(x*.074-phase)+.021*sin(x*.181)+.011*cos(x*.45))+.005*abs(x);
     let p=new Path2D;p.moveTo(-1000,500);for(let x=-1000;x<=1000;x+=2)p.lineTo(x,h(x)+rnd()*4);p.lineTo(1000,500);path(p,f);
     for(let i=0;i<900;i++){let x=rnd()*2000-1000,v=h(x);line(x,v,x+14*rnd(),v+40*rnd(),'#352f240b',1+rnd()*4)}
     }
     ridge(-12,115,'#c7bca4',1.4);ridge(62,136,'#a49e8e',.93);
     for(let j=0;j<19;j++)halo(rnd()*1450-725,72+rnd()*84,230,'#fff3d9',.78,.12);
     ridge(146,136,'#666a63',1.82);
     for(let j=0;j<34;j++)halo(rnd()*1800-900,182+rnd()*76,255,'#fff3db',.91,.15);
     ridge(254,168,'#3e4846',.38);ridge(338,124,'#20292a',.7);
    });
    at(-32,-101+137*(1-lift)-t*5,0,.59+.41*lift,()=>{
     disc(0,0,125,lin(0,-129,0,114,'#ae241b','#d83a21','#ee7036'));
     for(let i=0;i<380;i++){let a=rnd()*T,r=122+rnd()*3;disc(r*cos(a),r*sin(a),rnd()*1.55,'#bc27157a')}
     for(let i=0;i<23;i++){let x=rnd()*300-150,y=rnd()*220-110;line(x,y,x+rnd()*106,y,'#f1d6af36',rnd()*1.7)}
    });
    at(-32,-98+137*(1-lift)-t*5,0,.59+.41*lift,()=>{c.globalAlpha=step(.44,.98,t);mask(84,'#fff0d5')});
    c.drawImage(scenery,-1080-t*9,-460+53*(1-lift),2160,1020);
    for(let i=0;i<6;i++){
     let x=-600+i*210+30*t;halo(x,153+32*sin(i*7),243,'#fff4db',.8,.114)
    }
    const cliff=layer('temple',2300,1600,()=>{
     c.scale(2,2);c.translate(320,364);
     path('M-298 442L-184 244L-127 220L-102 182L-78 179L-48 103L-13 99L11 85L25 101L88 84L114 106L162 74L228 82L269 55L284 74L302 41L328 42L333 58L360 19L505 16L603 -46L745 -35L837 -76V453Z',black);
     for(let j=0;j<430;j++){let x=rnd()*670-174, y=122-x*.16+abs(Math.min(0,x))*.9;disc(x,y+rnd()*39,rnd()*14,black)}
     function pine(x,y,s){
     at(x,y,0,s,()=>{
     path('M-7 2Q15 -36 -11 -51Q-25 -67 -2 -120Q-19 -72 -3 -61Q23 -43 6 2Z',black);
     for(let j=0;j<12;j++){
     let h=-30-j*7.3,dx=(1-j/16)*(j%2?45:-48)*(.6+rnd()*.7),cx=-12+9*cos(j/2.1),top=h-10-rnd()*16;
     line(j<3?4:cx,h,dx+cx,top,black,1.4+(12-j)*.14);
     for(let n=0;n<4;n++){
      let q=dx+cx+(rnd()-.5)*28,u=top-rnd()*9;
      line(dx+cx,top,q,u,black,1);
      for(let k=0;k<34;k++){
       let f=rnd()-.5,v=(1-f*f*3)*rnd()*8;
       line(q+f*31,u-v,q+f*38,u-1-v-rnd()*3,black,.6+rnd()*1.85)
      }
     }
     }
     })
     }
     pine(163,111,1.09);pine(251,94,1.79);pine(-65,154,.59);pine(349,73,1.3);pine(490,62,1.88);pine(562,4,1.43);pine(624,14,2.74);
     for(let i=0;i<3;i++)at(5,99-i*54,0,1-i*.126,()=>{
     box(-49,-46,98,49,black);
     for(let j=-3;j<=3;j++)box(j*11-2,-25,4,14,'#e49255');
     path('M-103 -56 Q-70 -41 -8 -82L7 -82Q69 -41 103 -56Q85 -41 54 -38L46 -31H-46L-54 -38Q-84 -40 -103 -56Z',black);
     for(let j=-10;j<=10;j++)line(j*8,-45-(j/7)**2,j*8,-35-(j/3.4)**2,black,2);
     line(-62,-1,62,-1,black,5);line(-62,-11,62,-11,black,1.5);
     for(let x=-61;x<=61;x+=11)line(x,-14,x,0,black,1.3);
     });
     line(5,-67,5,-141,black,2);
     for(let j=0;j<7;j++)disc(5,-71-j*6.4,7-.65*j,black);
     disc(5,-121,3,black);
     for(let i=0;i<30;i++){let x=rnd()*815-171,y=93+abs(Math.min(x,0))*.94+rnd()*55;
     for(let j=0;j<47;j++){let off=rnd()*38,v=rnd()*210;line(x+off-v*.63,y+v,x+off-v*.63-rnd()*21,y+v+rnd()*85,'#c1b49006',.4+rnd()*2)}}
    },2);
    c.drawImage(cliff,-117+118*(1-lift)-14*t,-360+84*(1-lift)+t*4,1150,800);
    for(let i=0;i<10;i++){
     let x=-585+i*27+t*(123+i*2),y=-70-i*6+sin(i*7)*31-21*t,dy=5+sin(i+t*9)*8;
     at(x,y,-.21,.33+rnd()*.72,()=>path('M-17 '+(-dy)+' Q-7 -6 0 0Q8 -7 20 '+(-dy)+'Q8 -1 0 4Q-4 0 -17 '+(-dy),black))
    }
    const branch=layer('blossom',1600,900,()=>{
     c.scale(2,2);c.translate(740,345);
     const twig=(x,y,a,l,w,n)=>{
      const u=x+l*cos(a),v=y+l*sin(a);
      line(x,y,u,v,black,w);
      if(n>0){
       twig(u,v,a+.64*rnd()-.28,l*(.65+.27*rnd()),w*.69,n-1);
       twig(u,v,a+(rnd()>.5?1:-1)*(.41+.63*rnd()),l*.61,w*.55,n-1)
      }else for(let i=0;i<4;i++)at(u+36*(rnd()-.5),v+28*(rnd()-.5),rnd()*6,.33+rnd()*.68,()=>{
       for(let j=0;j<5;j++)at(0,0,T*j/5,1,()=>path('M0 0Q-5 -4 -2 -8L0 -7L2 -8Q5 -4 0 0',rnd()>.55?'#a12620':'#cf4931'));
       disc(0,0,1.7,'#ffcf89')
      })
     };
     twig(-762,-125,-.39,148,32,7);twig(-612,-320,.37,116,17,6);
    },2);
    c.drawImage(branch,-925+40*t+48*lift,-364+13*t,800,450);
    for(let i=0;i<47;i++){
     let x=rnd()*1950-1210+t*214,y=rnd()*770-400+sin(t*3+i)*44+t*28;
     at(x,y,t*2.4+i,.1+rnd()**3*1.16,()=>{c.scale(1,.28+.7*abs(cos(i+t*4)));path('M-16 0 Q-6 -9 13 -3L18 0Q0 8 -16 0',i%4?red:'#75201a')})
    }
    film(.144);
    let reveal=step(0,.62,t);
    function stroke(progress,dir){
     const p=new Path2D;
     for(let i=-26;i<=26;i++){
      const y=i*17,x=-dir*1500+dir*progress*3000+sin(i*.28)*63+rnd()*30-y*.6;
      if(i===-26)p.moveTo(x,y);else p.lineTo(x,y);
      for(let j=0;j<8;j++){
       let yy=y+18*rnd(),tip=x+dir*(rnd()**2*125+10);
       path('M'+(x-dir*23)+' '+(yy-7)+'L'+tip+' '+(yy-12)+'L'+(x-dir*18)+' '+(yy+3)+'Z',black)
      }
      for(let j=0;j<3;j++)disc(x+dir*rnd()*79,y+rnd()*17,rnd()*3.2,black)
     }
     p.lineTo(-dir*1600,470);p.lineTo(-dir*1600,-470);path(p,black)
    }
    if(reveal<1)stroke(1-reveal,-1);
    if(end>0)stroke(end,1)
    }
    function iris(time){
    const t=time/1.2;
    const open=step(.07,.53,t)*(1-step(1.56,1.96,t)),pulse=step(.45,.94,t)*(1-step(1.13,1.72,t));
    const ink='#080f1f';
    box(-1120,-500,2240,1000,lin(0,-370,0,360,'#0b1d36','#406782','#e9b3a3','#d99483'));
    at(0,0,0,.89+.135*out(0,.95,t)+.06*t,()=>{
     path('M-820 -160L110 -310L630 -240L700 41L422 181L274 187L102 306L-423 288Z',lin(100,-230,-20,325,'#364564','#b58992','#ffe2c7','#edb39f'));
     path('M-503 -36 Q-128 -333 335 -84L364 -10 Q195 -166 -12 -120Q-316 -12 -440 161L-478 220Z','#75475e70');
     path('M-448 -220 Q-214 -288 273 -163 Q-27 -264 -394 -286Z',ink);
     path('M-410 -198Q-234 -269 201 -155 Q-182 -246 -410 -198','#243348');
     let u=79-280*open,upper;
     // The two lids meet along the same cubic when the eye closes.
     upper='M-358 43 C-139 '+(101-open*286)+' 136 '+(135-open*422)+' 325 71';
     let lower=' C136 '+(135+open*70)+' -139 '+(101+open*104)+' -358 43';
     let aperture=new Path2D(upper+lower+'Z');
     path('M-375 26C-213 '+(u-28)+' 83 '+(u-95)+' 293 -25 Q-8 '+(u-216)+' -375 26','#6a374d77');
     path('M-353 164Q-240 222 -112 209Q-246 249 -353 164','#b16a72');
     wrap(()=>{
      c.clip(aperture);
      box(-410,-320,900,650,lin(0,-142,-8,173,'#3e5277','#a2b4cd','#fff8e8','#fff1d9'));
      path('M-358 43L-223 -55Q-318 47 -155 157L-360 173Z','#7287a997');
      path('M256 -142Q209 44 289 129L385 126 360 -100Z','#9883998a');
      const x=-82+79*out(.15,.71,t)+11*step(.8,1,t)-4*t,y=1+15*(1-open)-t*5;
      at(x,y,0,1,()=>{
       const detail=layer('eye',840,840,()=>{
        c.translate(420,420);c.scale(2.5,2.5);
        disc(0,0,161,ink);
        disc(0,0,153,lin(0,-164,0,152,'#060e20','#071f42','#075871','#02bfc8','#99fbe6'));
        for(let i=0;i<760;i++){
          let a=rnd()*T,r=54+rnd()*69,k=9+rnd()*31;
          line(cos(a)*r,sin(a)*r,cos(a+.01)*(r+k),sin(a+.01)*(r+k),['#0d28476b','#8ffce757','#c8fff733','#0018296b'][i%4],.24+rnd()*2.15)
        }
        for(let j=0;j<3;j++)disc(0,0,144+j*3,null,'#5afafd50',.85);
        disc(0,0,133,null,'#8cf5dfaa',1,.3,PI-.3);
        for(let j=0;j<40;j++){let a=PI*rnd(),r=95+rnd()*46;disc(r*cos(a),r*sin(a),rnd()*2.5,'#dbfff3ac')}
       },2.5);
       c.drawImage(detail,-168,-168,336,336);
       const focus=81-26*pulse-14*out(.27,.72,t);
       halo(0,0,141,'#00f8ff',pulse*.78);
       at(0,0,.45*t,.8+.2*pulse,()=>{
        for(let k=0;k<12;k++)at(0,0,k*T/12,1,()=>{
         line(0,-111,0,-119,'#b0fdff',1);
         path('M0 -108 L28 -78L54 -94L45 -61',null,'#9bf8efc5',.95);
         disc(0,-108,2.3,'#ddfff5')
        });
        disc(0,0,108,null,'#c2fffb99',.8);
        disc(0,0,93,null,'#a8efffdc',1);
       });
       disc(0,0,focus+8,'#0d3558','#f5e2ac',1.1);
       disc(0,0,focus,ink);
       halo(0,0,focus,'#2c9abc',.48);
       wrap(()=>{c.globalAlpha=.85*pulse;mask(49,'#d4fff6')});
       halo(-85,-61,71,'#4dcfff',.8);
       at(-82,-57,-.46,1,()=>{c.scale(1,.63);disc(0,0,26,'#fffef5');disc(-34,17,6,'#fffff5')});
       at(94,56,-.96,1,()=>{c.scale(1,.38);disc(0,0,22,'#fafff5')});
       disc(73,86,4,'#fff9ee');disc(88,-78,6,'#fff');
       flare(-65,-69,.86+pulse*.9,'#fff');
      });
      box(-410,-310,900,335,lin(0,-130,0,23,'#050c21d9','#0a173b00'));
      path('M-310 -116L81 -193L45 -40L-263 71Z','#d4fdff16');
     });
     path('M325 71'+lower,null,'#4d283e',4);
     path('M-359 44Q-314 105 -239 131L-302 101L-330 103L-321 89Z','#331b33');
     path(upper+'Q312 '+(30-45*open)+' 276 '+(14-66*open)+'C78 '+(146-489*open)+' -135 '+(52-290*open)+' -376 5L-428 -22Q-415 11 -381 37L-427 25Q-396 54 -315 62Z',ink);
     path(upper,null,ink,8);
     at(-326,28-54*open,0,1,()=>{
      path('M72 9Q-63 -12 -110 -111Q-101 -37 -55 -10L-105 -29Q-87 -5 -26 18L-104 13Q-59 44 16 20Z',ink);
     });
     for(let i=0;i<7;i++){
     let a=.055+i*.039,r=1-a;
     let x=-358*r**3-139*3*r*r*a+136*3*r*a*a+325*a**3;
     let y=43*r**3+(101-open*286)*3*r*r*a+(135-open*422)*3*r*a*a+71*a**3;
     at(x,y-4,0,1-i*.052,()=>path('M-7 0Q-45 -28 -54 -76Q-29 -25 18 -16Z',ink));
     }
     for(let i=0;i<15;i++){let x=rnd()*700-365;line(x,202+rnd()*20,x-15,240+rnd()*18,'#ad5e645e',1.4)}
     glowline(-53+47*t,-34,352,'#8cfaff',pulse**3*.46);
     for(let k of [-1,1])wrap(()=>{
       c.scale(k,1);c.translate(-8*t*k,0);
       path('M161 -436Q255 -118 449 409L914 439V-459Z',ink);
       path('M207 -384Q325 -43 427 93Q405 40 402 -70Q466 207 614 357L832 307V-445Z','#102842');
       path('M235 -387Q281 -65 381 211Q371 141 362 -46Q425 235 572 368Q482 210 459 -341Z','#081325');
       path('M295 -198L352 -84L342 -129L383 -76L360 -159L307 -243Z','#37617c');
       path('M392 -173L491 -79L452 -154L623 -52L489 -217Z','#294863');
       path('M200 -410Q210 -139 356 212 Q214 -93 200 -410','#266277');
     });
     const shift=15*sin(t*2)-22*t;
     c.translate(shift,0);
     path('M-590 -470L-486 237Q-387 -12 -64 -281Q-116 -243 -137 -160Q-79 -250 136 -404Z','#0a1629');
     path('M-445 196Q-386 -59 -57 -358Q-329 -78 -445 196Z','#468499');
     path('M-368 -404Q-322 -266 -258 -137L-290 -264L-123 -388Z','#162e4e');
     path('M-285 196 Q-308 -50 -109 -372Q-299 -93 -285 196Z','#0d192e');
     path('M-299 206Q-282 -33 -225 -128Q-292 -59 -299 206Z','#164059');
     path('M78 -427Q236 -227 188 187Q265 -86 149 -414Z',ink);
     path('M215 170Q259 -94 158 -396 Q276 -162 215 170Z','#235c77');
    });
    film(.076)
    }
    function ronin(t){
    const hit=step(.79,.92,t),fall=out(.9,2.34,t),rise=out(.03,.92,t),night='#080b16',silver='#b8e2ec',red='#f33037';
    box(-1100,-420,2200,840,lin(0,-375,0,373,'#070c1d','#213a59','#45617b','#111525'));
    halo(0,-55,515,'#82daff',.38);
    const moon=layer('moon',1040,1040,()=>{
     c.translate(520,520);c.scale(2,2);
     const p=new Path2D;p.arc(0,0,249,0,T);c.clip(p);
     box(-255,-255,510,510,lin(0,-240,0,250,'#e0fffe','#faffed','#91bbcc'));
     for(let i=0;i<630;i++){
      let x=rnd()*500-250,y=rnd()*500-250;
      if(sin(x*.03)+cos(y*.022)+sin((x+y)*.026)<.2)continue;
      halo(x,y,8+42*rnd(),'#408aaa',.06+rnd()*.1);
     }
     disc(0,0,248,null,'#fafff2',3);
    },2);
    c.save();c.translate(0,-36+117*(1-rise));c.scale(.88+.13*rise+.014*t,.88+.13*rise+.014*t);
    for(let side of [-1,1])wrap(()=>{
     c.rotate(-.34);c.translate(-side*fall*40,side*(fall*10+hit*2));c.rotate(side*fall*.025);
     c.beginPath();c.rect(-370,0,740,side*370);c.clip();c.rotate(.34);
     c.drawImage(moon,-260,-260,520,520);
     c.rotate(-.34);if(hit>0)box(-248,-1.8,496,3.6,red);
    });
    c.restore();
    for(let i=0;i<72;i++){
     let x=rnd()*1950-960+t*24,y=-290+rnd()*485;
     if(abs(x)<196)continue;
     halo(x,y,66+rnd()*246,'#0c1833',.16+rnd()*.48,.012+rnd()*.056)
    }
    wrap(()=>{
     c.rotate(-.34);let x=-1030+hit*2060;
     if(hit>0){
      halo(0,-32,910,'#ff1529',1-fall*.9,.064);
      c.globalAlpha=1-fall*.79;
      box(-980,-34,1960,3,lin(-980,0,980,0,'#eb0e1400',red,'#ffefbf',red,'#ef071200'));
      glowline(x,-33,480,'#ff292d',1-fall)
     }
    });
    const fw=fall*17;
    at(-16-fw,63+(1-rise)*155,0,.79+.22*rise+.028*t,()=>{
     const f=night;
     path('M-174 281L-84 137L-77 83L-115 68L-81 3L-66 -39L-37 -67L-8 -82L23 -64L40 -29L77 10L52 40L25 30L41 78L134 211L102 211L117 250L46 254L-5 120L-74 257Z',f);
     path('M-37 -42Q-62 56 -215 86L-157 89L-250 143Q-163 125 -64 109L-147 191Q-77 162 -9 93Z',f);
     path('M-78 109L-136 151L-91 129L-54 98L-76 159L-24 91ZM-26 115L-75 231L-18 137L51 232L-1 106Z','#172037');
     path('M-67 -23L-81 30L-61 2L-54 -31L-33 -55ZM-43 13L-24 53L28 31L-20 41ZM4 8L34 -4L29 -35Z','#29344a');
     path('M-101 38Q-137 -1 -191 -5Q-123 1 -91 10L-71 -23Z',f);
     path('M-15 -56L-21 -85L-46 -82L-30 -94L-60 -89L-30 -108L-46 -106Q-12 -144 16 -127L35 -130L28 -122L54 -117L39 -113L51 -94L32 -105L34 -92L41 -88L35 -85L32 -73L22 -73L18 -57Z',f);
     path('M-21 -110Q-40 -144 -80 -114Q-105 -100 -136 -114Q-96 -93 -76 -103Q-110 -82 -166 -100Q-103 -59 -57 -100Q-36 -125 -21 -103',f);
     line(24,-95,30,-96,'#ffefd8',1.8);
     for(let j=0;j<2;j++){
      let p=new Path2D;
      for(let k=0;k<=110;k++){
       let u=k/110,x=-u*(j?355:453),y=-59+u*(-57+j*83)+u*41*sin(u*8-t*6+j);
       if(!k)p.moveTo(x,y);else p.lineTo(x,y)
      }
      for(let k=110;k>=0;k--){
       let u=k/110;p.lineTo(-u*(j?355:453),-59+u*(-57+j*83)+u*41*sin(u*8-t*6+j)+(1-u)*(j?11:25))
      }
      path(p,j?'#9a1727':red)
     }
     path('M-32 -70L-1 -59L27 -72L23 -53L-11 -43L-41 -56Z',red);
     line(-191,141,51,-1,'#0b0b19',10);line(-185,134,36,3,'#50576b',1.5);
     at(56,10,1.13-1.48*hit,1,()=>{
      line(-51,0,47,0,f,9);line(32,-14,32,14,f,5);
      path('M36 -3Q264 -7 400 -30Q331 -8 49 3Z','#fffced','#172232',1.4);
      path('M36 2Q250 -2 400 -30Q328 -7 36 6Z',red);
      glowline(349*fall+46,1-23*fall*fall,136,'#ff443b',hit*(1-step(1.3,2,t)))
     });
    });
    for(let i=0;i<205;i++){
     let v=rnd(),x=(rnd()*2160-1080)-t*150*v,y=rnd()*770-375+48*sin(i+t*3);
     if(i<65){y=288+rnd()*90;path("M"+x+" "+y+"l"+(-21-v*89)+" "+(-164*v)+"L"+(x+12)+" "+y,night)}
     else at(x,y,-.5+t*2+i,v*v*.83,()=>path('M-12 1Q-6 -6 13 0Q8 6 -12 1',i%4?red:silver))
    }
    path('M-1050 212L-692 226L-659 182L-313 258L-113 204L26 212L94 186L367 258L533 203L990 153V420H-1050Z',night);
    for(let i=0;i<110;i++){let x=980-rnd()*1960,y=rnd()*800-400;line(x,y,x-18,y+30,'#cdfaff2b',.8)}
    film(.085)
    }
    function tide(t){
    const u=out(0,1.14,t),swim=t*2.37,stars='#ffe4a2',aqua='#81ffeb';
    const heavens=layer('sky',2080,860,()=>{
     c.translate(1040,430);
     box(-1040,-430,2080,860,lin(0,-380,0,210,'#070d27','#102448','#11567b','#48abae','#ffd4a7'));
     halo(37,18,577,'#40dacd',.5);
     for(let i=0;i<1600;i++){
      const x=rnd()*2080-1040,y=rnd()*596-425,r=rnd();
      if(i%51===0)halo(x,y,13,'#8cfaff',.62);
      disc(x,y,.3+r*r*1.23,r>.93?stars:'#c5fcff9e')
     }
     for(let j=0;j<2;j++){
      for(let x=-990;x<990;x+=3){
       const h=-222+82*cos(x*.006+j*3)+29*sin(x*.012+j*6)-.11*x;
       const l=42+68*(1+cos(x*.021+j))*.5+rnd()*51;
       const fill=j?'#67ffdb':'#659dde';
       line(x,h,x+41,h-l,lin(x,h,x+41,h-l,fill+'00',fill+'13',fill+'00'),5);
      }
     }
     for(let i=0;i<137;i++){
      const x=rnd()*2000-1000,y=99+42*rnd()+23*sin(x*.016);
      halo(x,y,36+rnd()*114,'#ffddcb',.34,.21);
     }
     for(let j=0;j<3;j++){
      const ridge=new Path2D;ridge.moveTo(-1040,198);
      for(let x=-1040;x<=1040;x+=3){
       let h=(21+sin(x*.028+j*4)*9+18*cos(x*.012+j*4)+3*sin(x*.147)+rnd()*4)*(1+j*.2)*step(32,354,abs(x));
       ridge.lineTo(x,165+j*11-h)
      }
      ridge.lineTo(1040,200);path(ridge,['#5283a188','#365376b0','#142f50df'][j])
     }
     box(-1040,187,2080,243,lin(0,187,0,405,'#61b0ac','#205675','#132e51','#070e29'));
     halo(26,190,457,'#ffdfb8',.89,.12);
     for(let j=0;j<850;j++){
      const y=188+232*rnd(),x=2000*rnd()-1000,s=1+(y-188)*.023;
      const tone=abs(x)<210?'#ffdab4':'#67e7ff';
      line(x,y,x+s*(3+rnd()*13),y,tone+(j%3?'45':'89'),.32+.26*s)
     }
    });
    c.drawImage(heavens,-1040,-430,2080,860);
    for(let i=0;i<60;i++){
     const y=192+166*rnd(),x=34+(rnd()-.5)*(70+(y-165)*.79)+6*sin(t*3+i);
     line(x,y,x+3+rnd()*16,y,'#ffefbda1',1+.64*sin(t*4+i))
    }
    for(let i=0;i<32;i++){
     const x=rnd()*1510-755,y=89-rnd()*423;
     flare(x,y,.09+.26*(.5+.5*cos(i+t*4))**4,'#ebfffa')
    }
    at(0,-41,0,u,()=>{
     for(let j=0;j<3;j++)disc(0,0,240+j*7,null,'#ffe0a688',j===2?1.5:.74,.15*j+t*.32,5.9+t*.32);
     for(let j=0;j<13;j++)at(0,0,T*j/13+.32*t,1,()=>{halo(0,-253,18,'#ffb168',.76);flare(0,-253,j%3?.33:.89,stars)});
    });
    for(let j=0;j<3;j++){
     const x=1130-((t*.48+.31*j)%1)*2120,y=-345+39*j+.24*(720-x);
     line(x,y,x+304,y-73,lin(x,y,x+304,y-73,'#fdffeb','#fff9ec00'),1.4);halo(x,y,19,'#bafdf9',.82)
    }
    at(-115+115*t+114*(u-1),-46-14*sin(t*2.7)+82*(1-u),-.14-.09*sin(t*2),.79+.26*u,()=>{
     const tail=48*sin(swim);
     for(let j=0;j<11;j++){
      const y=tail-5+2*j,yy=tail+sin(j)*26;
      path('M-284 '+y+' C-444 '+(yy+68*cos(swim+j*.24))+' -560 '+(yy-23)+' -890 '+(yy+52*sin(swim+j*.29)),null,j%3?'#92fff97a':'#fdf4cfa1',.84)
     }
     at(-297,tail+4,.23*cos(swim),1,()=>{
      path('M27 0 C-53 -2 -28 -67 -138 -94 Q-116 -87 -111 -65 Q-103 -31 -49 -9 Q-84 0 -121 32 Q-66 43 -34 23 Q-7 5 27 8',lin(-61,-71,-54,35,aqua,'#187a95','#0b2050','#70f0de'),aqua,1.5);
      path('M-113 -79Q-49 -38 -53 -24Q-80 -29 -113 -79M-105 30Q-52 29 -22 4Q-57 18 -105 30','#83f8e24c')
     });
     path('M-115 '+(tail*.64+20)+'Q-119 '+(tail*.58-50)+' -154 '+(tail*.58-58)+'Q-99 '+(tail*.58-72)+' -54 '+(tail*.5-4)+'Z','#12677a',aqua,1.5);
     const shape=new Path2D('M-295 '+tail+' C-160 '+(tail+4)+' -60 -124 166 -84 C233 -72 258 -23 243 14 C212 95 85 113 -44 66 Q-170 '+(tail+22)+' -295 '+(tail+9));
     path(shape,lin(0,-92,0,92,'#1ca8ac','#163966','#0f214d','#4b98aa'),aqua,2);
     wrap(()=>{
      c.clip(shape);
      const mist=layer('stardust',600,210,()=>{
       for(let j=0;j<360;j++){
        const x=rnd()*600,y=rnd()*210,r=rnd();
        if(j%12===0)halo(x,y,15,'#53ffd8',.55);
        disc(x,y,.43+1.1*r*r,j%5?aqua:stars)
       }
      });
      c.drawImage(mist,-300,-102,600,210);
      halo(231,-52,108,'#32f9ce',.37);
      path('M-125 60Q93 100 246 -5L262 110H-125Z',lin(0,18,0,94,'#d9ffeb','#8fcaec','#40adae'));
      for(let j=0;j<12;j++)path('M'+(246-7*j)+' '+(j*5-4)+'Q'+(187-j*6)+' '+(82+j*3)+' -47 '+(64+1.7*j),null,'#256889b0',1.3);
      path('M137 48 Q216 26 249 -7',null,'#102440',2);
      const pts=[[-116,0],[-49,-33],[-7,-15],[34,-62],[72,-33],[121,-51],[154,-27]];
      pts.forEach(([x,y],i)=>{c.globalAlpha=step(.18+.117*i,.53+.117*i,t);if(i)line(x,y,...pts[i-1],'#ffe7a7cc',1.3);halo(x,y,14,'#fed382',.75);flare(x,y,.24+.21*sin(i+t*3)**2,stars)})
     });
     at(65,32,-.32*cos(swim),1,()=>{
      path('M20 0C-49 15 -60 103 -153 127 Q-54 138 29 41 Q43 24 36 13',lin(-74,114,0,4,'#73fbe7','#185b8e','#122953'),aqua,1.15);
      for(let i=0;i<5;i++)path('M'+(7+5*i)+' '+(17+5*i)+'Q-69 '+(111+5*i)+' -133 124',null,'#8df3ea66',.92)
     });
     halo(163,15,17,'#ffb43c');disc(163,15,5,stars);disc(165,14,3,'#131f44');disc(162,12,1.6,'#ffffff');
    });
    for(let i=0;i<37;i++){
     let v=rnd(),x=rnd()*1520-760+45*sin(i+t*.83),y=220-rnd()*534-61*t*v;
     if(i%5===0)continue;
     if(y>72)halo(x,205+38*v,10,'#ffc46b',step(72,125,y)*step(202,149,y)*.64,3.5);
     at(x,y,.12*sin(i+t),.21+v*v*.77,()=>{c.globalAlpha=step(189,162,y)*(1-step(155,105,y)*(1-step(280,400,abs(x))));
      halo(0,0,59,'#ffac5a',.83);
      path('M-10 -11Q0 -16 10 -11L7 11Q0 14 -7 11Z',lin(0,-11,0,12,'#f48840','#ffd578','#fffdda'));
      line(-6,11,6,11,'#7e3214',2)
     })
    }
    at(-32,255+3*sin(5*t),.025*sin(4*t),1,()=>{
     const f='#081834';
     for(let j=0;j<44;j++){
      let x=rnd()*170-85,y=2+81*rnd();
      line(x+7*sin(t*4+j),y,x+20,y,j%4?'#081834b2':'#8afeda79',1+j%3)
     }
     path('M-103 -24Q-23 -2 105 -31Q91 -8 60 3H-59Q-84 0 -103 -24Z',f);
     path('M-93 -18Q-21 1 96 -24',null,'#ffc17b',1.7);
     path('M-29 -13L-12 -26L-14 -43L-5 -50L5 -46L16 -31L35 -16Z',f);
     disc(0,-55,11,f);path('M-6 -62Q-19 -60 -17 -46L-24 -37Q-10 -37 -6 -49M-7 -63Q3 -73 14 -55L9 -54Z',f);
     path('M3 -43Q-27 '+(-59+7*sin(6*t))+' -76 '+(-31+8*cos(4*t))+'Q-28 -43 1 -39','#ff924e');
     line(15,-29,57,-51,f,3);line(57,-51,57,-36,f,1);
     halo(57,-32,39,'#ffae58');disc(57,-32,6,stars);line(53,-39,61,-39,f,1.6);
     halo(59,22,21,'#ffb157',.89,1.7);
     for(let j=0;j<9;j++){let x=58+5*sin(t*3+j);line(x-7,6+j*4,x+6,6+j*4,stars,1)}
    });
    film(.062)
    }
    const scenes=[seal,ink,iris,ronin,tide];
    function render(canvas,i,time){
     const w=canvas.width,h=canvas.height;
     c=canvas.getContext('2d',{alpha:false});c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.lineCap=c.lineJoin='round';box(0,0,w,h,dark);
     if(time<=0)return;
     const scale=sceneScale(w,h,i);
     c.translate(w/2,h/2);c.scale(scale,scale);seed=92;
     scenes[i](time/1000);vignette(w,h,scale);
     c.setTransform(1,0,0,1,0,0);c.globalAlpha=1-step(0,160,time);box(0,0,w,h,dark);c.globalAlpha=1;
    }
    return render;
  }

  const opening=openingScenes();
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden && host.isConnected && !app.hidden && !previewOnly) {look.enter();opening.visible(true);}
  });
  const look=appearance();
  if (match) {
    panel.prepend(look.menu('runes',on=>setMotion(['runes'],on)));
    $('#version').append(feedbackLink());
  }
  const previews=quickPreviews(account() || (match && ['1','true'].includes(document.body.dataset.owner)?owner:''));
  try {
    if (previewOnly) {
      if (hasDialog() || nativeGate() || !firstCover.target.isConnected) return;
      host.id='mpg-preview';app.className='preview-only';app.hidden=false;
      app.classList.toggle('still',!motionEnabled('effects'));
      const hideTip=document.createElement('style');
      hideTip.textContent='html:has(> #mpg-preview[data-preview-open]) mal-tooltip,.hoverinfo[data-mpg-covered]{visibility:hidden!important;pointer-events:none!important}';
      document.head.append(hideTip);
      app.replaceChildren(toast);document.documentElement.append(host);
      previews.enter(firstCover);
    }
    else if (finderRoute && !nativeGate()) mountFinder();
    else if (reading) mountReading();
    else if (catalog) mountCatalog();
    else if (anime) {
      let data=animeInfo();
      const shell=document.querySelector('#content:empty, main[aria-busy="true"], [data-page="anime"]');
      if (shell && !expired && !nativeGate() && (!data || !shell.childElementCount || shell.getAttribute('aria-busy')==='true')) {
        // Some renderers populate the title after DOMContentLoaded. A brief,
        // bounded wait for a real page shell avoids covering login/error screens.
        await new Promise(resolve=>{
          let settle;
          const done=()=>{clearTimeout(settle);clearTimeout(timer);observer.disconnect();resolve();};
          const observer=new MutationObserver(()=>{
            if (hasDialog() || nativeGate()) return done();
            if (document.querySelector('[itemprop="description"], img[itemprop="image"], .synopsis, .detail-characters-list')) {
              clearTimeout(settle);settle=setTimeout(done,80);
            }
          });
          const timer=setTimeout(done,650);
          observer.observe(document.body,{subtree:true,childList:true});
        });
        data=animeInfo();
      }
      if (data) mountAnime(data);
    }
    else if (home) mountHome();
    else if (profile) mountProfile();
    else { await loadOrders(); await start(); }
  } finally {
    uncover(host.isConnected && app.hidden && requested);
  }

  function styles() {
    return `
    :host {
      all: initial !important; color-scheme: dark !important; direction:ltr !important;
      font: 15px/1.4 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif !important;
      color:#fff !important; text-align:left !important; --ease:cubic-bezier(.21,.8,.25,1);
      --gutter:clamp(20px,3.8vw,100px); --gap:clamp(15px,1.5vw,34px);
    }
    *,*::after,*::before {box-sizing:border-box}
    [hidden] {display:none!important}
    button,input,select {font:inherit;color:inherit}
    button,select,a {cursor:pointer}
    button,a {color:inherit;text-decoration:none; -webkit-tap-highlight-color:transparent;touch-action:manipulation}
    button {border:0;background:none;padding:0;display:inline-flex;justify-content:center;align-items:center;flex:none}
    button:disabled {opacity:.38;cursor:default}
    a:focus-visible,button:focus-visible,select:focus-visible,input:focus-visible {outline:3px solid #ffbb67;outline-offset:3px}
    svg {width:21px;height:21px;flex:none;display:block}
    .sr {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(100%)}
    .intro-hold,.intro-wait,.intro-screen {position:fixed;inset:0;z-index:2147483647;background:#100e0c;color:#fff;width:100%;height:100%;overflow:hidden}
    .intro-screen[data-preparing] {opacity:1}
    .intro-screen[data-preparing]::before {content:"";position:absolute;inset:0;background:#100e0c;z-index:1}
    .intro-screen[data-preparing] :is(svg,span) {z-index:2}
    .intro-screen[data-preparing] canvas {opacity:.005}
    .intro-screen[data-preparing] svg {position:absolute;width:44px;height:44px;opacity:.88}
    #app:has(~ .intro-screen[data-preparing="art"]) {visibility:hidden}
    .intro-screen canvas {width:100%;height:100%;display:block}
    .intro-screen span {position:absolute;bottom:18px;right:18px;font-size:12px;background:#100e0cb8;color:white;padding:6px 10px;border-radius:3px}
    .intro-options {display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 8px;align-items:start;margin:10px 0;text-align:left}
    .intro-options details {grid-column:1/-1;grid-row:1;min-width:0}
    .intro-options summary {margin-right:88px;cursor:pointer;font-size:13px;font-weight:600;min-height:40px}
    .intro-options summary:focus-visible {outline:2px solid currentColor}
    .intro-options summary b {display:block;font-size:14px;color:var(--look-accent,#ffbb76)}
    .intro-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:8px 0}
    .intro-grid button {display:grid;gap:5px;border:1px solid transparent;border-radius:3px;padding:4px;font-size:12px;min-width:0;background:#8881}
    .intro-grid button:is(:hover,[aria-pressed=true]) {border-color:currentColor}
    .intro-grid [data-intro="off"] {grid-column:1/-1;min-height:32px}
    .intro-shuffle {display:grid;place-items:center;aspect-ratio:252/142;width:100%;background:radial-gradient(ellipse at 50% 110%,#6a3215,#1f1411 85%);color:#ffc984}
    .intro-shuffle svg {width:29px;height:29px}
    .intro-grid canvas {display:block;width:100%;height:auto;border-radius:2px}
    .intro-options .intro-preview {grid-row:1;grid-column:2;position:relative;height:38px;min-height:38px;font-size:13px;font-weight:600;border:1px solid currentColor;border-radius:3px;padding:0 10px}
    .intro-options small {grid-column:1/-1;font-size:12px;opacity:.87}
    #app,#resume {position:fixed;z-index:2147483647}
    #app {inset:0;isolation:isolate;background:#100e0c;display:flex;flex-direction:column;overflow:hidden}
    .ambient,#sky {position:absolute;inset:0;pointer-events:none;overflow:hidden}
    .ambient {z-index:-1;background:radial-gradient(ellipse at 8% 12%,#432311 0,transparent 46%),radial-gradient(ellipse at 92% 86%,#3e1d0f,transparent 48%),#100e0d}
    .ambient:before,.ambient:after {content:"";position:absolute;width:72vh;height:72vh;border-radius:50%;border:1px solid #ffb16b23;box-shadow:0 0 0 5px #22160a33,0 0 0 6px #ffb16b14,0 0 55px #f5852818}
    .ambient:before {left:-38vh;top:-28vh}
    .ambient:after {right:-42vh;bottom:-31vh;transform:scale(1.3);opacity:.63}
    .drift {position:absolute;top:0;translate:-50% 0;color:var(--ink);animation:floatUp linear infinite}
    .rune {transform-origin:50% 50%}
    .rune svg {width:100%;height:auto;filter:drop-shadow(0 0 4px currentColor)}
    .rune:before,.rune:after {position:absolute;content:"";left:50%}
    .rune:before {top:calc(100% + 7px);height:35px;width:1px;background:linear-gradient(currentColor,transparent);opacity:.48}
    .rune:after {top:-9px;width:3px;height:3px;transform:rotate(45deg);background:currentColor;box-shadow:0 0 6px currentColor,-26px -20px 0 -1px,-36px -37px 0 -1px,36px 32px 0 -.5px,65px 73px 0 -1px}
    @keyframes floatUp {
      0% {transform:translate3d(0,calc(100vh + 48px),0) rotate(-9deg);opacity:0}
      12% {opacity:var(--strength)}
      31% {transform:translate3d(var(--wind),69vh,0) rotate(8deg);opacity:calc(var(--strength)*.66)}
      65% {transform:translate3d(calc(-1 * var(--wind)),35vh,0) rotate(-7deg);opacity:var(--strength)}
      88% {opacity:calc(var(--strength)*.85)}
      100% {transform:translate3d(0,-70px,0) rotate(6deg);opacity:0}
    }
    .mpg-feedback {display:flex;align-items:center;gap:8px;width:fit-content;min-height:34px;margin-top:7px;padding:5px 11px;font-size:13px;font-weight:600;color:inherit;text-decoration:none;border:1px solid color-mix(in srgb,currentColor 28%,transparent);border-radius:3px;background:color-mix(in srgb,currentColor 7%,transparent)}
    .mpg-feedback svg {width:16px;height:16px}
    .mpg-feedback:hover,.mpg-feedback:focus-visible {border-color:color-mix(in srgb,currentColor 52%,transparent);background:color-mix(in srgb,currentColor 14%,transparent)}
    #version {font-weight:650;color:#ffd0ac;border-bottom:1px solid #ffffff1c;padding-bottom:11px}
    #motion-info {color:#ebdbcd;line-height:1.5}
    #motion-tip {display:flex;align-items:center;justify-content:center;gap:12px;padding:0 12px 9px;font-size:14px;color:#ffe4d0}
    #motion-tip button {border-radius:4px;min-height:34px}
    #enable-motion {background:#ffab5c;color:#261407;padding:5px 11px;font-weight:600}
    #enable-motion:hover {background:white}
    #keep-still {width:34px}
    @media(max-width:600px) {
      #motion-tip {font-size:12px;gap:5px}
      #motion-tip span {max-width:38%}
      #enable-motion {padding:5px 7px;flex-shrink:1}
    }
    header {position:relative;z-index:10;flex:none;padding:clamp(20px,2.1vw,40px) var(--gutter) clamp(18px,1.8vw,34px)}
    .bar,.tools,.tools button,nav,#owner,.search,.size,.step,.cinemeta,.rating,.episodes,#resume {display:flex;align-items:center}
    .bar {justify-content:space-between;gap:20px;max-width:2360px;margin:auto}
    #owner {gap:13px;max-width:26%;min-width:0}
    #owner svg {width:46px;height:46px;transform:rotate(-9deg)}
    #owner span {min-width:0;display:grid;gap:2px}
    #owner b {font:700 clamp(21px,1.7vw,32px)/1.1 "Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;letter-spacing:-.04em;overflow-wrap:anywhere}
    #owner small {font-size:13px;color:#f3e8e0;font-weight:500;font-variant-numeric:tabular-nums}
    nav,.tools,.search,#resume,.step {gap:3px;border-radius:6px;padding:5px;background:#1c161278;border:1px solid #ffffff20;box-shadow:inset 0 1px #ffffff0c;}
    nav {flex-wrap:wrap;justify-content:center}
    .tab,.tools button,.step button,#clear {height:42px;min-width:42px;border-radius:4px;transition:background .19s,color .19s}
    .tab {padding:0 clamp(13px,1.32vw,30px);font-size:14px;letter-spacing:-.015em;font-weight:600;color:#f2e8df}
    button:not(:disabled):hover {background:#ffffff21;color:white}
    .tab[aria-pressed="true"],.tools button[aria-expanded="true"] {background:#ffa14f !important;color:#241205!important;box-shadow:0 3px 13px #0001}
    .tools {flex:none}
    #mal {font-size:13px;font-weight:750;gap:7px;padding:0 14px;margin-left:4px;position:relative}
    #mal:before {content:"";position:absolute;left:-4px;height:19px;width:1px;background:#ffffff36}
    #mal svg {width:17px;height:17px}
    #options {position:relative}
    #options.changed:after {content:"";position:absolute;top:6px;right:5px;background:#ff8c36;border-radius:100%;height:7px;width:7px}
    .search {max-width:580px;margin:18px auto 0;background:#1a150f93;padding-left:18px;gap:13px}
    .search input {flex:1;min-width:0;outline:none;border:0;background:none;padding:8px 0;font-size:16px}
    .search:focus-within {border-color:#fff9}
    .search input::placeholder {color:#e9dfd6}
    #results {font-size:13px;color:#f4e9e1}
    #order-help {font-size:14px;color:#f0dccb}
    #order-help small {font-size:13px;line-height:1.45}
    #forget-order {display:block;color:#ffb56d;padding-top:7px;font-weight:600}
    .panel {position:absolute;right:var(--gutter);top:calc(100% - 12px);width:min(340px,92vw);padding:23px;background:#1a1613ed;border:1px solid #ffffff28;border-radius:6px;box-shadow:0 18px 70px #0007;backdrop-filter:blur(30px);display:grid;gap:16px;max-height:60vh;overflow:auto}
    label {display:grid;gap:7px;font-weight:600;font-size:14px}
    select {width:100%;padding:10px;border:1px solid #ffffff24;background:#30271f;border-radius:4px;font-weight:400}
    .size {justify-content:space-between}
    .size input {width:21px;height:21px;accent-color:#ff9a4f}
    .reset,#retry {padding:11px 15px;border-radius:4px;background:#ffffff13;font-weight:600}
    #resume {bottom:24px;right:24px;padding:12px 21px;gap:10px;background:#211913;color:#fff;font-weight:600;box-shadow:0 4px 24px #0005}
    #resume:hover {background:#412e1e}
    .note {text-align:center;font-size:14px;color:#ffe2c7;padding:0 0 12px}
    .note button {margin-left:8px;padding:6px 12px}
    #scroll {flex:1;min-height:0;overflow:auto;overflow-x:hidden;scrollbar-color:#ffffff55 transparent;scrollbar-width:thin;outline:none;overscroll-behavior:contain;scroll-padding-block:24px}
    .grid {display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,clamp(210px,17vw,325px)),1fr));gap:var(--gap);padding:clamp(17px,1.5vw,33px) var(--gutter) 70px;max-width:calc(2360px + 2 * var(--gutter));margin:auto}
    .large .grid {grid-template-columns:repeat(auto-fill,minmax(min(100%,clamp(275px,21vw,410px)),1fr))}
    .poster,.slide {position:relative;aspect-ratio: .707;display:block;min-width:0;isolation:isolate;outline-offset:5px;container-type:inline-size}
    .poster,.frame,.slide {border-radius:5px}
    .poster.active {z-index:3}
    .frame,.slide {overflow:hidden;background:#2d2219;box-shadow:0 8px 23px #0a060433}
    .frame {position:absolute;inset:0;transition:transform .33s var(--ease),box-shadow .32s}
    .frame:after,.slide:after {content:"";position:absolute;inset:0;z-index:3;border-radius:inherit;box-shadow:inset 0 0 0 1px #ffffff26;pointer-events:none}
    .active .frame {transform:scale(1.05);box-shadow:0 17px 42px #0008,0 0 0 1.5px #ffffffc9;transition-duration:.22s,.32s}
    .halo,.sheen,.sheen:after {position:absolute;pointer-events:none}
    .halo {inset:0 -11%;z-index:-1;animation:bloom .88s var(--ease) both;
      background:radial-gradient(ellipse closest-side,#ffae54 66%,#ff9f476e 83%,transparent 100%)}
    .glints {position:absolute;pointer-events:none;inset:-2.4%;z-index:4}
    .glints i {position:absolute;background:#fff;clip-path:polygon(50% 0,59% 37%,100% 50%,59% 63%,50% 100%,41% 63%,0 50%,41% 37%);animation:twinkle 1.08s ease both}
    .glints i:first-child {width:22px;height:25px;left:72%;top:-11px;animation-delay:.14s}
    .glints i:nth-child(2) {width:9px;height:11px;left:82%;top:-5px;animation-delay:.24s;background:#fff3d5}
    .glints i:last-child {width:13px;height:17px;left:-6px;bottom:19%;animation-delay:.32s;background:#ffdbad}
    @keyframes twinkle {0%{opacity:0;transform:translateY(5px) scale(.1)}42%{opacity:.95;transform:translateY(0) scale(1)}100%{opacity:0;transform:translateY(-8px) scale(.3)}}
    .sheen {inset:-50%;z-index:1;transition:transform .22s var(--ease);background:radial-gradient(ellipse 27% 25% at 50% 50%,#fff8de48,#ffd88216 57%,transparent),linear-gradient(117deg,transparent 42%,#ffe8b819 47%,#ffffff34 49%,#ffd5bf18 52%,transparent 56%);animation:glow .32s ease-out both}
    .sheen:after {content:"";inset:0;background:linear-gradient(118deg,transparent 42%,#fff1ce29 48%,#ffffff08 49%,#ffe9c619 50%,transparent 56%);animation:glance 1.12s var(--ease) both}
    @keyframes bloom {0%{opacity:0;transform:scaleX(.86)}55%{opacity:.55;transform:scaleX(1.03)}100%{opacity:.32;transform:none}}
    @keyframes glow {from{opacity:0}to{opacity:var(--warmth,.7)}}
    @keyframes glance {from{transform:translateX(-56%)}to{transform:translateX(56%)}}
    .still .active .frame {transform:none}
    .still .frame,.still .info {transition:none}
    .still .info {transform:none}
    .art,.fallback {position:absolute;inset:0;width:100%;height:100%;display:block}
    .art {object-fit:cover;opacity:0;transition:opacity .15s}
    .art.ready {opacity:1}
    .frame:not(.missing) .fallback,.slide:not(.missing) .fallback {color:transparent}
    .fallback {padding:10%;display:flex;justify-content:center;align-items:center;font-size:19px;line-height:1.2;text-align:center;font-weight:600;overflow-wrap:anywhere;color:#e1d6cc;background:linear-gradient(150deg,#483022,#241b15)}
    .frame:before {content:"";position:absolute;inset:0;z-index:1;opacity:0;background:linear-gradient(180deg,#0905030a 4%,#0806043d 27%,#100c09e8 78%,#100d0afb);transition:opacity .26s}
    .active .frame:before {opacity:1}
    .info {position:absolute;bottom:0;left:0;right:0;padding:10cqw 7.5cqw 8cqw;max-height:calc(100% - 54px);overflow:auto;overflow-wrap:anywhere;scrollbar-width:thin;z-index:2;opacity:0;pointer-events:none;transform:translateY(12px);transition:transform .3s var(--ease),opacity .22s;color:#fff;font-size:clamp(13px,5.2cqw,17px);background:linear-gradient(transparent,#100d0ae6 14%,#100d0abb)}
    .active .info,.active .go {opacity:1;transform:none}
    .active .info {pointer-events:auto}
    .rating {gap:5px;font-size:.9em;font-weight:600}
    .rating svg,.cinemeta svg {width:1.08em;height:1.08em;color:#ffda84}
    .discovery-note {font-size:.93em;color:#ffcc82;margin-top:.24em;font-weight:600}
    .rating strong {font-size:1.24em}
    .rating .orbit,.cinemeta .orbit {width:1.55em;height:1.55em;color:var(--gold,#ffd285)}
    #app:not(.still) :is(.active,.cinemeta) .arc {animation:rate .85s var(--ease) both}
    @keyframes rate {from{stroke-dasharray:0 100}}
    #app:not(.still) .active .complete:before {content:"";position:absolute;left:0;top:-1px;width:3px;height:3px;pointer-events:none;background:#fff9d4;border-radius:50%;box-shadow:6px -5px #ffe699,15px 3px #fff0c5,25px -8px #ffdba2,30px 0 #ffad47,42px -3px #ffdb8c,52px 3px #fff2ca;animation:finishDust .56s 1.04s ease-out both}
    @keyframes finishDust {from{opacity:0;transform:translateX(28px)}32%{opacity:1}to{opacity:0;transform:translate(-2px,-13px)}}
    .status:has(.laurel) {display:inline-flex;gap:.3em;align-items:center;color:#ffe5a8}
    .status:has(.laurel):before {display:none}
    .laurel {display:inline-block;vertical-align:middle;position:relative;color:#ffd27a;flex:none}
    .laurel svg {width:1.66em;height:1.66em}
    .watching .laurel {margin-right:.42em}
    .track.complete {position:relative}
    .track.complete .fill {background:linear-gradient(90deg,#ff852b,#ffca60 58%,#fff3c1)}
    #app:not(.still) :is(.active,.watching) .laurel {animation:crown .54s var(--stamp,.86s) var(--ease) both}
    #app:not(.still) :is(.active,.watching) .check {stroke-dasharray:1;animation:seal .32s calc(var(--stamp,.86s) + .13s) ease-out both}
    .watching {--stamp:.14s}
    #app:not(.still) .active .complete:after {content:"";position:absolute;inset:0;pointer-events:none;transform-origin:right;background:#fffadc;box-shadow:0 0 9px 2px #ffaa32a8;animation:echo .58s .89s ease-out both}
    @keyframes crown {from{opacity:0;transform:translateY(3px) scale(.52)}50%{opacity:1;transform:scale(1.23);filter:drop-shadow(0 0 4px #ffb356)}to{transform:none}}
    @keyframes seal {from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
    @keyframes echo {from{transform:scaleX(0);opacity:0}25%{opacity:.85}to{transform:scaleX(1);opacity:0}}
    /* Brushed copper trim with two narrow travelling highlights. */
    .rim {display:none}
    :is(.gilded,.shedding) .rim {display:block;position:absolute;inset:0;z-index:4;pointer-events:none;overflow:hidden;border-radius:inherit;
      --trim:linear-gradient(115deg,#fff4c9,#ffbd5d 22%,#e58735 55%,#fff1ac);
      background:var(--trim) top/100% 2px,var(--trim) bottom/100% 2px,linear-gradient(#ffedaf,#cb671f) left/2px 100%,linear-gradient(#cc641f,#fff2b5) right/2px 100%;background-repeat:no-repeat}
    .gilded:after {box-shadow:inset 0 0 0 3px #4d230e9c, inset 0 0 14px 2px #ff9e303d}
    #app:not(.still) .gilded.lit .rim:before,#app:not(.still) .gilded.lit .rim:after {content:"";position:absolute;top:0;left:-36%;height:2px;width:34%;background:linear-gradient(90deg,transparent,#ffef9d 32%,#fff 68%,transparent);box-shadow:0 0 7px #ffaf30;animation:trace 6s ease-in-out infinite;animation-delay:inherit}
    #app:not(.still) .gilded.lit .rim:after {top:auto;bottom:0;animation-direction:reverse}
    @keyframes trace {0%,12%{transform:none}58%,100%{transform:translateX(412%)}}
    #app:not(.still) .active .gilded .rim {animation:temper .85s var(--ease)}
    @keyframes temper {0%,100%{filter:brightness(1)}42%{filter:brightness(1.65)}}
    .rating .personal {margin-left:auto;max-width:55%;text-align:right}
    .info h2 {font:700 clamp(18px,9cqw,34px)/1.08 "Segoe UI Variable Display","Segoe UI",sans-serif;letter-spacing:-.036em;margin:3cqw 0}
    .info h2,.eng,.cinename {text-wrap:balance}
    .hint {display:none}
    @media (hover:none),(pointer:coarse) {
      .poster:not(.active) .hint {display:grid;place-items:center;color:white;background:#140d08bb;border:1px solid #fff6;position:absolute;bottom:10px;right:10px;width:25px;height:25px;border-radius:3px;font:bold 16px/1 Georgia,serif}
    }
    .eng {color:#f5e8dd;font-size:.93em;margin-bottom:3cqw}
    .meta {font-weight:600;white-space:pre-wrap}
    .genres {color:#e1d5cd;font-size:.94em;margin-top:1cqw}
    .episodes {justify-content:space-between;gap:6px;margin-top:6.5cqw;font-size:.94em;font-weight:600;font-variant-numeric:tabular-nums}
    .status:before {content:"";display:inline-block;background:var(--stat,#ffa155);width:.58em;height:.58em;border-radius:100%;margin-right:.5em}
    .s1 {--stat:#69ecba}.s2 {--stat:#88c7ff}.s3 {--stat:#ffd675}.s4 {--stat:#ff8982}
    .track {margin-top:2.7cqw;height:4px;border-radius:1px;background:#ffffff35}
    .fill {position:relative;height:100%;border-radius:inherit;background:linear-gradient(90deg,#ff772d,#ffb054 74%,#ffe5b3);transform-origin:left}
    #app:not(.still) .active .fill {animation:catchUp .81s .1s cubic-bezier(.18,.7,.28,1) both}
    #app:not(.still) .active .fill:before,#app:not(.still) .active .fill:after {content:"";position:absolute;right:0;top:50%;pointer-events:none}
    #app:not(.still) .active .fill:before {width:5px;height:5px;border-radius:50%;background:white;box-shadow:0 0 5px white,0 0 11px 3px #ffa341;animation:comet 1.2s ease-out both}
    #app:not(.still) .active .fill:after {width:2px;height:2px;border-radius:50%;color:#ffa341;background:white;box-shadow:-6px -5px currentColor,-12px 2px white,-17px -4px currentColor,4px -7px white,6px 1px currentColor;animation:motes .56s .84s ease-out both}
    @keyframes catchUp {from{transform:scaleX(0)}to{transform:scaleX(1)}}
    @keyframes comet {0%,100%{opacity:0;transform:translate(50%,-50%) scale(.6)}30%,70%{opacity:1;transform:translate(50%,-50%) scale(1)}}
    @keyframes motes {from{opacity:0;transform:scale(.1)}24%{opacity:1}to{opacity:0;transform:translateY(-5px) scale(1.36)}}
    /* The fracture sits on the glass, never in the links or the tab order. */
    .glass {position:absolute;inset:0;z-index:3;pointer-events:none;overflow:hidden}
    .poster .glass {mask-image:linear-gradient(#000 35%,#0009 55%,#0006 72%,#0003 96%)}
    .impact {position:absolute;left:var(--impact-x);top:var(--impact-y);width:102%;aspect-ratio:1;transform:translate(-50%,-50%)}
    .impact i,.fracture {position:absolute;display:block;pointer-events:none}
    .strain {inset:32%;border-radius:50%;background:radial-gradient(circle,#fff3d977,transparent 28%,#ffd38a12 55%,#fff4d65c 66%,transparent 71%);animation:press .84s cubic-bezier(.65,.02,.8,.43) both}
    .strain:before,.strain:after {content:"";position:absolute;inset:4%;border-radius:50%;border:1px solid transparent;border-top-color:#fff2dcce;border-right-color:#ffd9a380;transform:rotate(-22deg)}
    .strain:after {inset:14%;transform:rotate(154deg);border-top-color:#ffe6c6}
    .spark {inset:49.4% 34%;background:linear-gradient(90deg,transparent,#ffd58c9c,#fff,#ffebd0aa,transparent);transform:rotate(-28deg);animation:compress .84s ease-in both}
    .spark:before {content:"";position:absolute;inset:-5px 44%;border-radius:50%;background:#fff;box-shadow:0 0 8px 2px #ffb658,0 0 20px 6px #ff912685}
    @keyframes press {0%{opacity:0;transform:scale(.86) rotate(-30deg)}35%{opacity:.55}90%{opacity:1}100%{transform:scale(.16) rotate(95deg);opacity:1}}
    @keyframes compress {from{opacity:0;transform:rotate(-29deg) scale(.16)}85%{opacity:.95;transform:rotate(-29deg) scale(.85)}to{opacity:1;transform:rotate(-29deg) scale(.55)}}
    .broken .strain {animation:shock .37s ease-out both}
    .broken .spark {animation:flash .26s ease-out both}
    @keyframes shock {from{opacity:.96;transform:scale(.14)}to{opacity:0;transform:scale(1.42)}}
    @keyframes flash {0%{opacity:1;transform:rotate(-29deg) scale(1.7)}100%{opacity:0;transform:rotate(-29deg) scale(.58)}}
    .impact .fracture {inset:0;width:100%;height:100%;fill:none;stroke-linejoin:round;stroke-linecap:round;animation:snap .22s cubic-bezier(.1,.65,.33,1) both}
    @keyframes snap {0%{clip-path:circle(2%)}32%{clip-path:circle(29%)}100%{clip-path:circle(71%)}}
    .seam {stroke:#020614b0;stroke-width:1.65;transform:translate(.55px,.8px)}
    .fissure {stroke:#fff5d6e6;stroke-width:.92}
    .vein {stroke:#ffe7bbb0;stroke-width:.57;animation:split .15s .05s both}
    .facet {fill:#ffce8338}
    .chip {fill:#f7feffdc}
    @keyframes split {from{opacity:0}to{opacity:1}}
    .shard {fill:#fffef3;animation:scatter .5s ease-out both}
    @keyframes scatter {0%{opacity:0;transform:scale(.35)}18%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--turn)) scale(.2);opacity:0}}
    .tremor {animation:tension .19s ease-in both}
    @keyframes tension {
      0%,100%{translate:0 0}
      18%{translate:-.7px .4px} 35%{translate:1px -.3px}
      52%{translate:-1.3px -.5px} 68%{translate:1.6px .7px} 85%{translate:-2px 0}
    }
    .pieces,.pane,.pane svg,.pieces:after,.glass.restored:after {position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
    .pieces {overflow:hidden;isolation:isolate;background:radial-gradient(circle at var(--x) var(--y),#fff2c2 0,#eca153 1.5%,#923708 7%,#341407 16%,#130b06 36%,#0a0807 65%)}
    .pane {animation:reform var(--return) both}
    .pane canvas {width:100%;height:100%;display:block}
    .pane svg {fill:none;stroke:#ffdd9e;stroke-width:.75;animation:edgeFire var(--return) both}
    .pane:nth-of-type(even) svg {stroke:#fff3da;stroke-width:.46}
    .pane:after {content:"";position:absolute;inset:0;background:linear-gradient(122deg,transparent 34%,#fff3d544 54%,transparent 65%);opacity:0;animation:facetLight var(--return) both}
    .pane:nth-of-type(even):after {animation-direction:reverse}
    @keyframes facetLight {0%,100%{opacity:0;transform:translateX(-60%)}34%{opacity:.84}70%{opacity:.35;transform:translateX(60%)}}
    .flake {position:absolute;z-index:1;top:var(--y);left:var(--x);width:5px;height:12px;clip-path:polygon(0 0,100% 49%,35% 100%);background:linear-gradient(108deg,#fff5db,#ffc275b0 53%,#fff9e955 55%);animation:collect 1.07s var(--delay) both}
    .flake:nth-of-type(odd) {width:3px;height:7px}
    @keyframes collect {0%,100%{transform:scale(0);opacity:0}25%,58%{opacity:.97;transform:translate(var(--fx),var(--fy)) rotate(var(--spin))}92%{opacity:0;transform:rotate(15deg) scale(.2)}}
    @keyframes reform {
      0%{transform:none;animation-timing-function:cubic-bezier(.12,.74,.18,1)}
      28%{transform:translate3d(var(--tx),var(--ty),0) rotate(var(--spin)) rotateY(var(--fold)) scale(.97)}
      56%{transform:translate3d(calc(var(--tx)*1.09),calc(var(--ty)*1.12),0) rotate(calc(var(--spin)*1.13)) rotateY(var(--fold)) scale(.96);animation-timing-function:cubic-bezier(.57,.05,.36,1)}
      87%{transform:translate3d(calc(var(--tx)*-.045),calc(var(--ty)*-.045),0) rotate(0deg) rotateY(0deg) scale(1.002)}
      100%{transform:none}
    }
    @keyframes edgeFire {0%,100%{opacity:0}14%{opacity:.94}52%{opacity:.42}86%{opacity:1}}
    .pieces:after {content:"";background:radial-gradient(circle at var(--x) var(--y),#fffadd 0,#ffbb4b99 5%,transparent 24%);animation:forge 1.35s both}
    @keyframes forge {0%,87%{opacity:1}24%,72%,100%{opacity:0}}
    .scattered .impact {display:none}
    .scattered:not(.restored):after,.glass.restored:after {content:"";position:absolute;pointer-events:none}
    .scattered:not(.restored):after {left:var(--impact-x);top:var(--impact-y);width:2px;height:2px;background:white;box-shadow:-7px -23px 1px #fff,-38px -10px #ffc882,21px 9px #ffd991,9px 44px 1px #ffc065,24px -31px #fff,-19px 21px white,-29px -52px #ff9a52,51px 17px #ffe7bd;animation:embers 1.06s both}
    @keyframes embers {0%,100%{opacity:0;transform:scale(.24)}28%{opacity:1;transform:scale(1.15) rotate(-5deg)}57%{opacity:.95;transform:scale(1.39) rotate(1deg)}}
    .glass.restored:after {background:linear-gradient(113deg,transparent 27%,#ffcf881c 45%,#fff7db96 51%,#ffb56633 53%,transparent 72%);animation:anneal .42s ease-out both}
    @keyframes anneal {from{transform:translateX(-94%)}to{transform:translateX(94%)}}
    .go {position:absolute;z-index:2;right:5cqw;top:5cqw;background:#120d0888;backdrop-filter:blur(15px);display:grid;place-items:center;width:14cqw;height:14cqw;border-radius:4px;opacity:0;transition:opacity .25s}
    .go svg {width:8cqw;height:8cqw}
    @container (max-width:200px) {
      .info {padding:7cqw; font-size:12px}
      .info h2 {font-size:17px}
      .eng,.go {display:none}
      .episodes {flex-wrap:wrap;gap:1px;margin-top:4cqw}
      .rating {flex-wrap:wrap;gap:3px}
      .rating .personal {max-width:100%}
    }
    #stage,.empty {display:flex;align-items:center;justify-content:center;flex-direction:column;min-height:100%}
    #stage {padding:22px 0 28px;overflow:hidden}
    .empty {color:#eadfd5;text-align:center;padding-bottom:8vh}
    .empty svg {width:52px;height:52px}
    .empty h2 {margin:20px 0;font-size:25px}
    #reel {position:relative;width:min(37vh,31vw,540px);aspect-ratio:.707;perspective:1550px;transform-style:preserve-3d;touch-action:pan-y}
    .slide {position:absolute;inset:0;box-shadow:0 24px 50px #0c080559;z-index:calc(5 - var(--a));transform:translateX(calc(var(--d) * 79% + var(--sign) * 23%)) translateZ(calc(var(--a) * -135px)) rotateY(calc(var(--sign) * -26deg)) scale(calc(1 - var(--a) * .067));filter:brightness(calc(1 - var(--a) * .22));transition:transform .48s var(--ease),filter .4s}
    .slide[data-distance="0"] {box-shadow:0 20px 53px #0006,0 0 0 1.5px #ffffff75}
    .slide:not([data-distance="0"]):hover {filter:brightness(.95)}
    .summon-canvas,.rune-field,.filigree {position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden}
    .rune-field {z-index:1;color:#ffe39b}
    .rune-field i {position:absolute;top:100%;display:block;opacity:0}
    .rune-field svg {width:100%;height:auto;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
    .rune-light .lit .rune-field i {animation-name:inscription;animation-timing-function:linear;animation-iteration-count:infinite}
    @keyframes inscription {
      0% {opacity:0;transform:translate(0,0)}
      15%,82% {opacity:.10}
      52% {transform:translate(28%,-62cqw) rotate(8deg)}
      100% {opacity:0;transform:translate(-22%,-146cqw) rotate(-9deg)}
    }
    .filigree {z-index:5}
    .filigree svg {position:absolute;width:20%;height:auto;fill:none;stroke:#ffde86;stroke-width:1.2;color:#fff2c1;filter:drop-shadow(0 1px 1px #572e0f)}
    .filigree svg:nth-child(2) {right:0;transform:scaleX(-1)}
    .filigree svg:nth-child(3) {bottom:0;transform:scaleY(-1)}
    .filigree svg:last-child {right:0;bottom:0;transform:scale(-1)}
    .slide.summoning:not(.settling)[data-distance],.frame.summoning:not(.settling) {background:transparent;box-shadow:none}
    .summoning:not(.settling)>:not(.summon-canvas,.rim,.filigree),.summoning:not(.settling):after,.summoning:not(.settling):before {visibility:hidden!important}
    .summoning:not(.inlay) :is(.rim,.filigree) {visibility:hidden}
    .summon-canvas {z-index:3;display:block;transition:opacity .45s ease}
    .settling .summon-canvas {opacity:0}
    /* Four strokes meet halfway along each edge as the seal opens. */
    :is(.summoning.inlay,.shedding) .rim {
      mask:radial-gradient(ellipse at top left,#000 65%,transparent 72%) top left,
           radial-gradient(ellipse at top right,#000 65%,transparent 72%) top right,
           radial-gradient(ellipse at bottom left,#000 65%,transparent 72%) bottom left,
           radial-gradient(ellipse at bottom right,#000 65%,transparent 72%) bottom right;
      mask-repeat:no-repeat;mask-size:60% 60%;
    }
    #app:not(.still) .summoning.inlay .rim {
      animation:joinEdges .85s ease-in-out both;animation-delay:0s!important
    }
    @keyframes joinEdges {from{mask-size:0% 0%;opacity:0}40%{opacity:1;filter:brightness(1.6)}to{mask-size:60% 60%;filter:brightness(1)}}
    .inlay .filigree svg {animation:etchGlow .85s ease both}
    .inlay .filigree path:first-child {stroke-dasharray:1;animation:etch .78s ease-out both}
    .inlay .filigree path:last-child {animation:glow .5s .21s ease-out both;--warmth:1}
    @keyframes etch {from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
    @keyframes etchGlow {0%{opacity:0}36%{opacity:1;filter:drop-shadow(0 0 4px #ffad38) brightness(1.5)}}
    /* Let only the gold escape the bounds of this poster. */
    .tile:has(.shedding) {z-index:2}
    .frame.shedding,.slide.shedding {overflow:visible}
    .shedding :is(.art,.fallback,.info,.rune-field) {border-radius:inherit}
    .shedding:after {transition:box-shadow .58s ease}
    .shedding .sheen {display:none}
    .shedding .gold-dust {position:absolute;z-index:6;pointer-events:none}
    .shedding .rune-field {animation:runesOut 1.24s ease-out both}
    @keyframes runesOut {from{opacity:1}to{opacity:0;transform:translateY(-3%)}}
    .shedding .filigree {animation:fadeGold .57s .13s ease-in both}
    @keyframes fadeGold {to{opacity:0}}
    .shedding .filigree path:first-child {stroke-dasharray:1;animation:etch .48s .14s ease-in reverse both}
    .shedding .rim {animation:shedEdges .56s linear both;animation-delay:0s!important}
    @keyframes shedEdges {from{mask-size:56% 56%}to{mask-size:0% 0%;opacity:.25}}
    /* Two orbits mark the shared fraction. The label and counts remain readable without motion. */
    .profile-view .profile-hero {padding:clamp(20px,2.2vw,42px) 0}
    .profile-view .portrait {width:clamp(124px,11.5vw,204px)}
    .profile-view h3 {margin:0;font-size:19px;letter-spacing:-.025em}
    .profile-view p {margin:0}
    .profile-view :is(input,select) {background:#16120f;color:#fff7f0;border:1px solid #fff3;border-radius:4px;padding:9px 11px;min-width:0;max-width:100%}
    .profile-view input::placeholder {color:#c6bdb5}
    .profile-view .warm {background:#ffa458;color:#221102;border-radius:4px;font-weight:650;min-height:40px;padding:8px 15px;gap:8px}
    .profile-view .warm:hover {background:#ffcb90;color:#291000}
    .duet-panel {padding:clamp(18px,1.65vw,34px) 0;position:relative;border-bottom:1px solid #f7d3b42b}
    .pair-form,.duet-summary,.duet-core,.duet-actions,.pair-options,.shared-covers,.pair-button,.duet-row {display:flex;align-items:center}
    .pair-form {gap:10px;flex-wrap:wrap}
    .pair-tip {font-size:16px;font-weight:600;margin-right:auto}
    .pair-form input {width:min(240px,100%);flex:0 1 auto}
    .duet-summary {gap:3%;justify-content:space-between;align-items:stretch}
    .duet-core {min-width:0;gap:clamp(19px,2.1vw,43px);flex:1;overflow-wrap:anywhere}
    .taste-seal {position:relative;isolation:isolate;display:grid;place-content:center;text-align:center;width:clamp(127px,10.75vw,200px);flex:none;aspect-ratio:1;color:#ffe3ad;background:radial-gradient(closest-side,#9e52151a 40%,#f693312e 80%,transparent 100%)}
    .taste-seal svg {position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:#ffbd7729;transform:rotate(-90deg)}
    .taste-seal circle:first-child {stroke-width:3}
    .taste-seal .gauge {stroke:#ffb455;stroke-width:3;stroke-dasharray:var(--match) 100;stroke-linecap:butt}
    .taste-seal circle:last-child {stroke:#ffce8b77;stroke-dasharray:1 4.02655;stroke-width:3}
    .taste-seal:before,.taste-seal:after {content:"";position:absolute;inset:1%;border-radius:50%;border:1px solid #f6ac5260;mask-image:conic-gradient(#000 25%,transparent 25% 30%,#000 30% 44%,transparent 44% 60%,#000 60% 90%,transparent 90%)}
    .taste-seal:after {inset:2%;border-color:#9be7ca;transform:rotate(-54deg);mask-image:conic-gradient(#000,transparent 22%)}
    #app:not(.still) .taste-seal:before {animation:sealOrbit 22s linear infinite}
    #app:not(.still) .taste-seal:after {animation:sealOrbit 14s linear infinite reverse}
    #app:not(.still) .taste-seal .gauge {animation:tasteFill 1.1s var(--ease)}
    @keyframes tasteFill {from{stroke-dasharray:0 100}}
    @keyframes sealOrbit {to{transform:rotate(360deg)}}
    .sync-value {font-size:clamp(32px,2.65vw,52px);line-height:1;letter-spacing:-.05em;font-weight:700}
    .taste-seal small {margin-top:5px;font-size:clamp(11px,.85vw,15px);color:#ffce8e;font-weight:600}
    .duet-info {min-width:0}
    .duet-info h2 {line-height:1.12;overflow-wrap:anywhere}
    .duet-info p {margin:7px 0 9px;color:#e5d6ca;font-size:14px}
    .duet-actions {gap:4px 6px;flex-wrap:wrap;margin-left:-9px}
    .pair-button {gap:7px;min-height:35px;border-radius:4px;padding:5px 9px;color:#ffe7d4;font-size:14px;font-weight:550}
    .pair-button b {color:#ffbc7c;font-size:15px}
    .pair-button:disabled {opacity:.7}
    .pair-button[aria-expanded=true] {background:#f398401f;box-shadow:inset 0 -2px #ffb36f}
    .pair-options {gap:7px;position:absolute;right:0;top:clamp(20px,1.8vw,35px)}
    .pair-options button {font-size:12px;color:#e3c7ae;font-weight:500;min-height:29px}
    .shared-favorites {flex:0 1 clamp(300px,28vw,470px);padding-left:2.5%;border-left:1px solid #ffffff1c;min-width:0}
    .shared-favorites>span {display:block;padding-top:42px;font-size:14px;color:#dcc8b7}
    .shared-favorites .pair-button {margin-left:-7px;font-size:15px;max-width:calc(100% - 90px)}
    .shared-favorites>small {font-size:12px;color:#cab7a9;display:block;margin-top:5px}
    .shared-covers {gap:8px;margin-top:4px}
    .single-shared {min-width:0;flex:1;padding-left:5px;max-width:210px}
    .single-shared b {display:-webkit-box;-webkit-line-clamp:3;overflow:hidden;-webkit-box-orient:vertical;overflow-wrap:anywhere}
    .single-shared small {color:#ffd39d}
    .shared-covers .mini-cover {flex:none}
    .mini-cover {display:block;position:relative;overflow:hidden;border-radius:3px;background:#2c211d;aspect-ratio:.706;width:calc((100% - 32px)/5);max-width:80px}
    .mini-cover:hover {outline:1px solid #ffbf79}
    .mini-cover.missing:after {content:attr(aria-label);padding:3px;display:block;font-size:11px;overflow-wrap:anywhere}
    .duet-results {margin-top:22px}
    .duet-list {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:10px 20px;margin-top:15px}
    .duet-row {gap:13px;max-width:580px;border-top:1px solid #fff2;padding:10px 0;min-width:0}
    .duet-row .art {position:static;width:54px;height:74px;flex:none;border-radius:3px}
    .duet-row span {overflow-wrap:anywhere;min-width:0}
    .duet-row b {letter-spacing:-.015em;line-height:1.3}
    .duet-row:hover b {color:#ffbd7c}
    .duet-row small {display:block;font-size:14px;color:#ffbf84;margin-top:5px}
    .gap-number {margin-left:auto;font-size:20px;color:#facda5;flex:none}
    .mint {color:#94e3c4}
    .more-pairs {display:flex;margin:10px auto 0;color:#ffbc7c;padding:8px 15px}
    @media(max-width:1100px) {
      .duet-summary {flex-wrap:wrap;gap:16px}
      .shared-favorites {flex-basis:100%;display:flex;gap:12px;align-items:center;border:none;padding:0}
      .shared-favorites>span {padding:0}
      .shared-favorites>small {margin-top:0}
      .shared-covers {margin-top:0}
      .mini-cover {width:46px}
      .pair-options {position:static;justify-content:end}
      .pair-options .profile-all {margin-left:0}
      .duet-actions {margin-left:-7px}
    }
    @media(max-width:700px) {
      .profile-view .portrait {width:clamp(78px,23vw,116px)}
      .pair-tip {flex-basis:100%}
      .pair-form input {flex:1;width:0}
      .duet-summary {display:grid;gap:10px}
      .duet-summary {grid-template-columns:auto minmax(0,1fr);gap:10px 14px}
      .duet-core {display:contents}
      .shared-favorites {grid-column:1/-1;grid-row:3}
      .duet-actions {grid-row:4}
      .duet-core>p {grid-column:1/-1}
      .taste-seal {width:98px;grid-row:1/3}
      .sync-value {font-size:25px}
      .taste-seal small {font-size:10px}
      .duet-info {display:contents}
      .duet-info h2 {font-size:21px;align-self:end}
      .duet-info p {margin:0;align-self:start;font-size:13px}
      .duet-actions {grid-column:1/-1}
      .duet-actions .pair-button {font-size:13px;min-height:32px;padding:4px 7px}
      .shared-favorites {flex-wrap:wrap;gap:3px 10px}
      .shared-favorites>small {font-size:11px}
      .shared-covers {order:3;flex-basis:100%;margin-top:3px}
      .shared-covers:empty {display:none}
      .mini-cover {width:min(16.2vw,70px)}
    }

    .profile-name h1:has(+.member-since) {margin-bottom:7px}
    .member-since {display:flex;align-items:center;flex-wrap:wrap;gap:4px 14px;font-size:14px;color:#e8cdb7;margin:0 0 14px}
    .member-since a,.native-jump,.expand-bio {color:#ffbd81}
    .native-jump {margin-left:auto;font-size:14px}
    .jump-details {color:#f4ceb0;font-weight:600;padding-inline:9px;border-radius:4px;min-height:38px}
    .community {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,450px),1fr));gap:26px 4%;margin-top:32px;border-top:1px solid #f7d3b42b;padding-top:25px;outline:none}
    .community:empty {display:none}
    .community>div {min-width:0}
    .community h2 {overflow-wrap:anywhere}
    .community .about-copy {font-size:15px;line-height:1.65;margin:12px 0;color:#f1e7de;overflow-wrap:anywhere}
    .creator-links,.friends-row,.badges-row {display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:14px}
    .creator-links>* {font-size:15px;border-radius:3px;padding:10px 13px;background:#ffffff0e;margin:0}
    .creator-links b {color:#ffbf84;margin-left:15px}
    .creator-links a:hover {background:#ffab4e21}
    .friends-row {gap:17px}
    .friend-link {min-width:0;max-width:110px;text-align:center}
    .friend-link i {position:relative;display:grid;place-items:center;overflow:hidden;width:54px;height:54px;margin:auto;background:#ffffff16;border-radius:4px;color:#ffba80;font-weight:600;font-style:normal}
    .friend-link span {display:block;font-size:13px;margin-top:5px;text-overflow:ellipsis;overflow:hidden;white-space:nowrap}
    .friend-link:hover,.member-since a:hover {color:#ffb76f}
    .badges-row .badge-art {width:62px;height:62px;object-fit:contain;position:static}
    @media(max-width:600px){
      .member-since {font-size:12px;margin-bottom:9px}
      .jump-details {font-size:13px;padding:3px 6px}
      .profile-name .profile-links {gap:4px}
      .friends-row {gap:12px}
    }

    .profile-view #sky {opacity:.52}
    .profile-view header {padding:16px var(--gutter);border-bottom:1px solid #ffffff19}
    .profile-head,.profile-page {max-width:1840px;margin:auto}
    .profile-head,.profile-head strong,#profile-native,.profile-links,.profile-links a,.section-head,.profile-tabs,.strip-controls,.status-jump,.profile-status {display:flex;align-items:center}
    .profile-head {justify-content:space-between;gap:10px}
    .profile-head strong {font-size:17px;letter-spacing:-.035em;gap:9px}
    .profile-head strong svg {width:34px;height:34px;transform:rotate(-9deg);color:#ffb16b}
    #profile-native,.strip-controls button {height:37px;border:1px solid #fff3;border-radius:4px;background:#201a16ba}
    #profile-native {gap:8px;font-weight:600;padding:0 12px;font-size:14px}
    #profile-native svg,.profile-links svg {width:17px;height:17px}
    .profile-page {width:calc(100% - 2 * var(--gutter));padding-bottom:55px}
    .profile-hero {display:flex;align-items:center;gap:4%;padding:clamp(28px,3.8vw,70px) 0;border-bottom:1px solid #f7d3b42b}
    .identity {display:flex;align-items:center;gap:clamp(18px,2vw,36px);flex:1;min-width:0}
    .portrait {position:relative;flex:none;width:clamp(140px,14vw,225px);aspect-ratio:1.14;display:grid;place-items:center;overflow:hidden;border-radius:5px;box-shadow:0 12px 42px #0006,0 0 0 1px #ffe3c936;background:#352316}
    .portrait>svg {width:45%;height:auto;color:#fda95c92}
    .portrait .art {object-position:50% 40%}
    .profile-name {min-width:0}
    .profile-name h1 {font-size:clamp(32px,3.6vw,74px);line-height:1.08;letter-spacing:-.055em;overflow-wrap:anywhere;margin:0 0 22px}
    .profile-links {gap:8px;flex-wrap:wrap}
    .profile-links a {gap:10px;font-weight:650;font-size:15px;background:#ffffff15;padding:11px 16px;border-radius:4px}
    .profile-links a:first-child {background:#ffa14f;color:#211003}
    .profile-links a:hover {background:#ffcf90;color:#281509}
    .activity-summary {width:49%;max-width:800px;min-width:0}
    .profile-figures {display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;margin:12px 0 17px}
    .profile-figures strong {display:block;letter-spacing:-.035em;font-size:clamp(23px,2.2vw,45px);font-weight:650;line-height:1.25}
    .profile-figures span,.recent-link time {font-size:13px;color:#d5c6bb}
    .profile-status {gap:7px 14px;flex-wrap:wrap;justify-content:space-between}
    .status-jump {gap:5px;font-size:13px;color:#ecdfd4}
    .status-jump:hover {text-decoration:underline;text-underline-offset:4px}
    .status-jump:before {content:"";width:7px;height:7px;background:var(--tone);border-radius:1px}
    .status-jump b {color:white;font-weight:650}
    .profile-bar {display:flex;overflow:hidden;height:6px;border-radius:2px;margin-bottom:12px}
    .profile-bar i {min-width:2px;background:var(--tone)}
    .profile-view [data-status="1"] {--tone:#86d7bb}
    .profile-view [data-status="2"] {--tone:#ff9d49}
    .profile-view [data-status="3"] {--tone:#f3d387}
    .profile-view [data-status="4"] {--tone:#e77a69}
    .profile-view [data-status="6"] {--tone:#9d9b96}
    .profile-collection,.recent {margin-top:clamp(22px,2.1vw,38px)}
    .section-head {gap:clamp(12px,2vw,33px);flex-wrap:wrap}
    .profile-page h2 {margin:0;letter-spacing:-.04em;font-size:clamp(23px,2vw,36px);font-weight:650}
    .profile-tabs {flex-wrap:wrap;gap:6px}
    .profile-tabs button {font-weight:600;font-size:15px;border-radius:4px;color:#e5d8cc;height:36px;padding:0 12px;gap:7px}
    .profile-tabs button[aria-pressed=true] {background:#ff9d4922;color:#ffb675}
    .profile-tabs small {font-size:12px;opacity:.92}
    .profile-all {margin-left:auto;font-size:14px;color:#ffc089;font-weight:600}
    .profile-all:hover {text-decoration:underline}
    .strip-controls {gap:6px}
    .strip-controls button {width:38px}
    .strip-controls svg {width:18px}
    .collection-strip {display:flex;gap:var(--gap);padding:20px 0 13px;overflow:auto;scrollbar-width:thin;scrollbar-color:#ca987750 transparent;scroll-snap-type:x proximity}
    .profile-cover {position:relative;isolation:isolate;overflow:hidden;border-radius:5px;scroll-snap-align:start;background:#30241a;flex:none;width:clamp(156px,14.25vw,284px);aspect-ratio:.707;outline-offset:-4px}
    .profile-cover .art {transition:opacity .23s,transform .56s var(--ease)}
    .profile-cover>span {position:absolute;inset:0;padding:9%;display:flex;flex-direction:column;justify-content:end;opacity:0;background:linear-gradient(transparent 20%,#100c0980 55%,#0d0906f7);transition:opacity .26s;overflow-wrap:anywhere}
    .profile-cover b {font-size:clamp(16px,1.25vw,22px);line-height:1.2;letter-spacing:-.02em;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}
    .profile-cover small {color:#ffce97;margin-top:7px}
    .profile-cover:after {content:"";position:absolute;inset:0;border:1px solid #ffffff26;border-radius:inherit}
    .profile-cover:is(:hover,:focus-visible,.missing)>span {opacity:1}
    .profile-view:not(.still) .profile-cover:is(:hover,:focus-visible) .art {transform:scale(1.065)}
    .profile-cover:is(:hover,:focus-visible):after {border-color:#ffbc71}
    .still .profile-cover :is(.art,span) {transition:none}
    .recent-items {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(310px,100%),1fr));gap:var(--gap);margin-top:18px}
    .recent-link {display:flex;gap:15px;align-items:center}
    .recent-link .art {position:static;width:66px;height:94px;border-radius:3px;flex:none}
    .recent-link b {font-size:15px;font-weight:600;line-height:1.35;overflow-wrap:anywhere}
    .recent-link:hover b {color:#ffc489}
    .recent-link small,.recent-link time {display:block}
    .recent-link small {color:#ffc083;margin-top:6px}
    @media(max-width:1050px) {
      .profile-hero {display:grid;gap:26px}
      .activity-summary {max-width:none;width:auto}
      .portrait {width:146px}
      .profile-links a {padding:9px 13px}
      .profile-collection .profile-tabs {order:3;flex-basis:100%}
    }
    @media(max-width:600px) {
      .profile-head strong {font-size:14px;gap:5px}
      .profile-head strong svg {width:26px;height:26px}
      #profile-native {font-size:13px;padding:0 8px;gap:4px}
      .profile-links a {padding:9px 10px;font-size:13px}
      .profile-links svg {display:none}
      .portrait {width:clamp(78px,23vw,116px);aspect-ratio:.85}
      .identity {gap:13px}
      .profile-name h1 {font-size:29px;margin-bottom:13px}
      .profile-hero {gap:20px;padding:20px 0}
      .profile-figures {gap:10px;margin:9px 0 12px}
      .profile-figures strong {font-size:21px}
      .profile-figures span {font-size:12px}
      .profile-tabs {gap:3px}
      .profile-tabs button {padding:0 8px;font-size:14px}
      .profile-status {justify-content:flex-start}
      .collection-strip {padding:12px 0;width:100%}
      .profile-cover {width:41vw}
      .profile-cover>span {opacity:1;padding:7%;background:linear-gradient(transparent 52%,#0b0a09e8)}
      .profile-cover b {font-size:14px;-webkit-line-clamp:3}
      .profile-cover small {display:none}
      .profile-head strong {max-width:51%}
    }
    .signature {position:absolute;right:14px;bottom:12px;z-index:3;font:500 10px/1.2 "Segoe UI",sans-serif;
      letter-spacing:.035em;color:#e5c5a58c;pointer-events:none;user-select:none}
    @media(min-width:761px) and (max-width:1950px) {
      .signature {writing-mode:vertical-rl;transform:rotate(180deg);right:clamp(6px,1.25vw,22px);bottom:18px}
    }
    .tile:has(.summoning) .similar,.tile:has(.summoning) .like:not(:hover,:focus-visible) {opacity:0}
    #reel,.slide,#ticks {user-select:none;cursor:grab}
    .slide,.slide img {-webkit-user-drag:none}
    #reel.turning .slide,.still .slide {transition:none}
    #reel.turning,.turning .slide {cursor:grabbing}
    #reel.turning .slide {opacity:clamp(0,(3.5 - var(--a))*2,1)}
    #ticks {width:142px;height:18px;position:relative;overflow:hidden;margin-top:clamp(12px,2.3vh,30px);touch-action:pan-y;mask-image:linear-gradient(90deg,transparent,#000 30%,#000 70%,transparent)}
    #ticks:before {content:"";position:absolute;inset:2px -25px;background:repeating-linear-gradient(90deg,#eedab598 0 1px,transparent 1px 24px) center top / 100% 10px no-repeat,repeating-linear-gradient(90deg,#ffe4bb65 0 1px,transparent 1px 6px) center top / 100% 5px no-repeat;transform:translateX(var(--tick,0))}
    #ticks i {position:absolute;top:0;left:calc(50% - 3px);height:15px;width:7px;background:#ffb567;clip-path:polygon(50% 0,100% 40%,50% 100%,0 40%)}
    #caption {display:grid;gap:9px;text-align:center;justify-items:center;margin:8px auto 22px;width:min(92%,1100px)}
    .cinemeta,.watching {font-weight:500;color:#faf1e7;font-size:clamp(14px,1.1vw,20px)}
    .cinemeta {gap:16px;flex-wrap:wrap;justify-content:center}
    .cinemeta strong {display:flex;align-items:center;gap:5px}
    .cinename {font:700 clamp(29px,3.1vw,58px)/1.08 "Segoe UI Variable Display","Segoe UI",sans-serif;letter-spacing:-.04em;overflow-wrap:anywhere;max-width:100%}
    .watching {color:#f4e3d6}
    .step {gap:14px}
    .step span {font-weight:600;font-variant-numeric:tabular-nums;font-size:14px}
    @media(max-width:1150px) {
      .bar {flex-wrap:wrap;gap:15px}
      #owner {max-width:calc(100% - 252px)}
      nav {order:3;width:100%;background:none;box-shadow:none;border:none;justify-content:flex-start;padding:0}
      .tab {height:38px;padding:0 17px}
      header {padding-bottom:11px}
      .grid {grid-template-columns:repeat(4,minmax(0,1fr))}
      .large .grid {grid-template-columns:repeat(3,minmax(0,1fr))}
    }
    @media(max-width:870px) {
      .grid {grid-template-columns:repeat(3,minmax(0,1fr))}
      .large .grid {grid-template-columns:repeat(2,minmax(0,1fr))}
      .poster,.frame,.slide {border-radius:4px}
      #reel {width:min(46vw,34vh)}
    }
    @media(max-width:610px) {
      :host {--gutter:15px;--gap:12px}
      .grid {grid-template-columns:repeat(2,minmax(0,1fr));padding-top:8px}
      .large .grid {grid-template-columns:minmax(0,1fr)}
      #owner svg {width:33px;height:33px}
      #owner {gap:8px;max-width:calc(100% - 201px)}
      #owner b {font-size:19px}
      #owner small {font-size:12px}
      .tools {gap:0;padding:3px}
      .tools button {height:39px;min-width:39px}
      #mal {padding:0 8px;font-size:12px}
      #mal svg {display:none}
      .bar {gap:14px 7px}
      .tab {font-size:13px;padding:0 11px}
      nav {flex-wrap:nowrap;justify-content:flex-start;overflow:auto;scrollbar-width:none;border-radius:0;margin:0 -15px;padding:4px 15px;width:calc(100% + 30px)}
      header {padding:16px var(--gutter) 6px}
      .search {margin-top:7px}
      .panel {top:100%;right:4vw}
      #reel {width:min(59vw,34vh)}
      .cinemeta {gap:8px;font-size:13px}
      .watching {font-size:13px}
      #caption {gap:12px}
    }
    @media(max-width:365px) {
      #owner svg {display:none}
      #owner {max-width:calc(100% - 192px)}
      .tools button {height:37px;min-width:37px}
    }
    @media(max-height:540px) {
      header {padding-top:8px;padding-bottom:5px}
      .bar {gap:4px}
      .search {margin-top:2px}
      .panel {max-height:48vh}
    }
    #status-select {display:none}
    .tile {position:relative;min-width:0}
    .poster {user-select:none;-webkit-user-drag:none}
    .sorting,.sorting * {cursor:grabbing!important;user-select:none}
    .sorting .tile button {visibility:hidden}
    .lifted .poster {opacity:.3}
    .landing .poster {outline:2px solid #ffbb63;outline-offset:5px;box-shadow:0 0 24px #ff8b3080}
    .carry {position:fixed;z-index:30;top:0;left:0;pointer-events:none;width:94px;aspect-ratio:.707;background:#24170e;border:2px solid #ffcf84;box-shadow:0 10px 28px #0009;border-radius:4px;display:grid;place-items:center;overflow:hidden;font-weight:600;text-align:center}
    .carry canvas {width:100%;height:100%;object-fit:cover}
    .carry b:not(:empty) {position:absolute;bottom:5px;background:#ffb058;color:#251203;padding:3px 7px;border-radius:2px;font-size:13px}
    .like,#return,.feature-actions button {height:40px;min-width:40px;border-radius:4px;display:inline-flex;gap:9px;font-weight:600}
    .tile .like {position:absolute;top:10px;left:10px;z-index:5;color:white;background:#1e140dd6;opacity:0;transition:opacity .16s,background .16s}
    .tile .like:hover,.tile .like:focus-visible {background:#24190f}
    .like[aria-pressed=true],#saved[aria-pressed=true],#saved:hover {color:#ff9346}
    .like[aria-pressed=true] svg,#saved[aria-pressed=true] svg,.collection svg {fill:currentColor}
    .tile:hover .like,.tile:focus-within .like,.tile .like[aria-pressed=true] {opacity:1}
    @media(hover:hover) and (pointer:fine) {
      .tile:not(:hover):not(:focus-within) .like[aria-pressed=false] {pointer-events:none}
    }
    #saved span:not(:empty) {margin-left:6px;font-weight:650;font-size:13px}
    #saved:has(span:not(:empty)) {padding:0 9px}
    #return {padding:0 15px;background:#ffffff0e;border:1px solid #ffffff29}
    .toast {display:flex;align-items:center;gap:18px;position:absolute;z-index:14;bottom:24px;left:50%;transform:translateX(-50%);background:#fff8ee;color:#21160d;border-radius:5px;padding:12px 20px;font-weight:600;text-align:center;width:max-content;max-width:90%;box-shadow:0 6px 25px #0004;pointer-events:none}
    .empty p {color:#f0e2d7;margin:0 12px 16px}
    .empty p:empty {display:none}
    .local-note {font-size:.9em;margin-top:15px;color:#ffd3a0}
    #stats {gap:12px;width:min(360px,92vw);max-height:70vh}
    #stats h2 {font-size:23px;letter-spacing:-.6px;margin:0}
    #stats small {color:#e3d6cd;font-size:13px}
    .metrics {display:grid;grid-template-columns:1fr 1fr;gap:15px;padding:3px 0 16px;border-bottom:1px solid #ffffff23}
    .metric {display:grid}
    .metric strong {font-size:24px;font-weight:650;font-variant-numeric:tabular-nums}
    .genre-row {position:relative;display:flex;justify-content:space-between;gap:12px;padding:3px 1px 10px;font-size:14px}
    .genre-row:after {content:"";position:absolute;inset:auto 0 0;height:3px;background:linear-gradient(90deg,#ff8a33 var(--share),#ffffff23 var(--share))}
    #showcase {position:relative;isolation:isolate;display:flex;align-items:center;touch-action:pan-y;min-height:clamp(275px,25vw,440px);width:calc(100% - 2 * var(--gutter));max-width:2360px;margin:10px auto 20px;border-radius:6px;background:#19130e;overflow:hidden;box-shadow:inset 0 0 0 1px #ffffff1c}
    .feature {position:relative;z-index:1;padding:clamp(25px,3vw,64px);max-width:62%;display:grid;justify-items:start;gap:12px}
    .collection {display:flex;gap:9px;align-items:center;font-weight:650;color:#ffa465}
    #feature-title {font:700 clamp(32px,4.2vw,74px)/1.06 "Segoe UI Variable Display","Segoe UI",sans-serif;letter-spacing:-.036em;overflow-wrap:anywhere;max-width:100%;text-wrap:balance}
    #feature-meta {color:#f8eadd;font-size:clamp(14px,1vw,18px);white-space:pre-wrap}
    .feature-actions {display:flex;gap:7px;align-items:center;margin-top:16px;flex-wrap:wrap}
    .feature-actions button {background:#ffffff1a}
    .feature-actions button:not(:disabled):hover {background:#ffffff30}
    #feature-open {background:#ffffff21;color:white;padding:0 17px}
    #stack {position:absolute;right:6%;z-index:1;background:transparent;touch-action:pan-y;width:26%;top:0;height:100%;perspective:1100px}
    #stack .art {height:auto;width:min(56%,calc(16vw - 6px));max-height:81%;aspect-ratio:.707;inset:50% auto auto 24%;translate:0 -50%;transform-origin:50% 80%;border-radius:5px;box-shadow:0 8px 32px #11080388,0 0 0 1px #ffffff62}
    #stack .art:last-child {transform:rotate(-4deg)}
    #stack .art:nth-last-child(2) {transform:translateX(41%) rotate(14deg) scale(.93)}
    #stack .art:nth-last-child(3) {transform:translateX(-43%) rotate(-17deg) scale(.91)}
    @media(hover:none),(pointer:coarse) { .tile .like {opacity:1} }
    @media(max-width:1200px) {
      .tools {gap:1px}
      .tab {padding:0 11px}
    }
    @media(max-width:870px) {
      #stack {width:28%;height:220px;top:50%;transform:translateY(-50%)}
      #owner {max-width:calc(100% - 410px)}
      #return {order:3}
      .tile .like {height:35px;min-width:35px;left:7px;top:7px}
    }
    @media(max-width:670px) {
      .bar {display:grid;grid-template-columns:minmax(0,1fr) repeat(5,auto);gap:9px 2px}
      .tools {display:contents}
      .bar #owner {max-width:none;gap:5px}
      #owner b {font-size:17px}
      .bar nav {display:none}
      #status-select {display:block;background:#1d1814;color:white;min-width:0;height:40px;grid-column:1/5;grid-row:2;padding:0 10px;border-radius:4px}
      .bar #return {grid-column:1/5;grid-row:2;order:0;max-width:100%;width:100%;margin:0;padding:4px 0;overflow:auto;flex-wrap:nowrap;scrollbar-width:none;border-radius:0}
      #random {grid-row:2;grid-column:5}
      #insights {grid-row:2;grid-column:6}
      .bar #mal {margin-left:0;padding:0 5px}
      .bar #mal svg,#mal:before,#saved span {display:none}
      .bar #saved {padding:0}
      .tab {padding:0 10px}
      .tools button {min-width:36px}
      #stack .art:nth-last-child(2) {transform:translateX(31%) rotate(13deg) scale(.91)}
    }
    @media(max-width:480px) {
      .bar #owner svg {display:none}
      #owner small {font-size:11px}
    }


    /* Quiet poster controls. Keep the utility buttons clear of long titles. */
    .tile .similar {position:absolute;z-index:5;left:57px;top:10px;opacity:0;width:40px;height:40px;border-radius:4px;color:white;background:#1e140de8;transition:opacity .16s,background .16s}
    .tile:hover .similar,.tile:focus-within .similar,.tile:has(.active) .similar {opacity:1}
    .tile .similar:not(:disabled):hover,.tile .similar:focus-visible {background:#392717}
    .tile .similar:disabled {display:none}
    .tile:not(:hover):not(:focus-within):not(:has(.active)) .similar {pointer-events:none}
    @media(hover:none),(pointer:coarse) {
      .tile:not(:has(.active)) .similar:not(:focus) {pointer-events:none;opacity:0}
    }
    .tile:has(.active) .like {opacity:1}
    .shared {display:flex;align-items:flex-start;gap:7px;margin:6px 0;color:#f0e1d4;font-weight:500;font-size:clamp(13px,1.05vw,17px);line-height:1.45;overflow-wrap:anywhere}
    .shared svg {color:#ffa465;width:17px;height:17px;margin-top:1px}
    .match-note {color:#ffbb80;font-weight:600;font-size:14px}
    .toast:has(button:not([hidden])) {pointer-events:auto;padding-block:6px}
    .toast button {font-weight:700;text-decoration:underline;text-underline-offset:3px;min-height:36px}
    .toast button:hover {color:#943104}
    .toast button:focus-visible {outline-color:#36271b}
    .match-title {display:block;font-size:clamp(15px,1.24vw,20px);font-weight:650;letter-spacing:-.018em;line-height:1.25;margin-top:14px;overflow-wrap:anywhere}
    .match-title:hover,#feature-title:hover,.cinename:hover {text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
    #transfer {border-top:1px solid #ffffff24;padding-top:12px;display:grid;gap:9px;font-size:14px}
    #transfer div {display:flex;gap:8px}
    #transfer button {flex:1;background:#ffffff12;padding:10px 4px;border-radius:4px;font-weight:600}
    #transfer button:hover {background:#ffffff25}
    #transfer small {font-size:13px;color:#f3e6dc}
    #stage-similar {gap:8px;padding:0 13px;border-left:1px solid #ffffff38;font-size:14px;font-weight:600}
    #filters,#related,#shelf-bar {width:calc(100% - 2 * var(--gutter));max-width:2360px;margin:0 auto;flex:none;display:flex;gap:10px;align-items:center}
    #filters {overflow:auto;scrollbar-width:thin;padding:6px 4px 10px;white-space:nowrap;gap:7px}
    #filters b {font-size:13px;font-weight:600;color:#f9eee4;margin-right:5px}
    #filters button,#related-back {border-radius:4px;gap:8px;font-size:14px;background:#1a140eb3;border:1px solid #ffffff32;padding:9px 13px;font-weight:600}
    #filters button {font-size:13px;padding:6px 9px}
    #filters svg {width:15px;height:15px}
    #filters button:hover,#related-back:hover {background:#443223}
    #related {gap:22px;margin-bottom:13px;padding:13px 0;border-block:1px solid #ffffff24}
    .seed {min-width:0;display:flex;gap:14px;align-items:center}
    .seed .art {position:static;width:40px;height:56px;border-radius:3px;flex:none}
    .seed div {min-width:0}
    .seed small {font-size:13px;font-weight:600;color:#ffbe82}
    .seed strong {display:block;font-weight:700;font-size:clamp(18px,1.75vw,32px);letter-spacing:-.03em;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .explain {margin-left:auto;font-size:14px;font-weight:500;color:#f2e5db;text-align:right;flex:none}
    /* The featured art and shelf controls follow the selected favorite. */
    .backdrop,.backdrop:after {position:absolute;inset:0;pointer-events:none}
    .backdrop .art {left:auto;width:68%;object-position:50% 26%;mask-image:linear-gradient(to right,transparent,#000 50%);filter:saturate(.88)}
    .backdrop:after {content:"";background:linear-gradient(90deg,#15100d 8%,#15100dc7 40%,#15100d2e 77%),linear-gradient(0deg,#15100db8,transparent 75%)}
    #feature-similar {background:#ffa14f;color:#1c1109;padding:0 17px}
    #feature-similar:not(:disabled):hover {background:#ffe1b7}
    #feature-open:hover {background:#ffffff38}
    #stack:focus-visible {outline-offset:-6px}
    #shelf-bar {justify-content:space-between;margin-bottom:6px}
    #shelf-bar b {font-size:clamp(18px,1.5vw,30px);letter-spacing:-.03em}
    #shelf-bar span {font-size:14px;color:#e3d7ca;margin-left:10px}
    #shelf-sort {width:auto;background:transparent;border-color:transparent;padding:7px 0 7px 8px;font-size:14px;color:#f9eee6;font-weight:500}
    #shelf-sort:hover {background:#ffffff17}
    #shelf-sort option {background:#231c16}
    @media(max-width:1000px) {
      #feature-open {padding:0 11px}
      .feature-actions {gap:6px}
      .feature-actions button {font-size:13px;gap:6px}
      #feature-similar {padding:0 10px}
      #stack .art {width:58%;max-height:none}
      #stack {right:8%}
    }
    @media(max-width:870px) {
      .tile .similar {left:48px;top:7px;width:35px;height:35px}
      .info {max-height:calc(100% - 44px)}
      #related {gap:12px}
      #related-back {padding:8px;gap:4px}
      .explain {max-width:22%;font-size:13px}
    }
    @media(max-width:760px) {
      .feature {max-width:none;width:100%;display:block;padding:18px}
      .collection,#feature-title,#feature-meta {max-width:60%}
      #feature-title {display:block;font-size:clamp(24px,5vw,32px);margin:10px 0}
      #feature-meta {font-size:13px;white-space:normal}
      #stack {right:7%;width:32%;height:min(60%,174px);top:36%}
      #stack .art {left:14%;width:min(70%,127px);max-height:96%}
      #stack .art:nth-last-child(3) {display:none}
      .feature-actions {margin-top:24px}
      #showcase {min-height:225px;margin-bottom:12px}
      #feature-open {font-size:0;gap:0;padding:0}
      #stage-similar {padding:0 10px}
      .step {gap:5px}
      #shelf-bar {margin-bottom:1px}
      #shelf-sort {max-width:48%;font-size:13px}
    }
    @media(max-width:670px) {
      #related {display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 10px;padding:9px 0;margin-bottom:6px}
      #related-back {grid-row:1/3;max-width:94px;font-size:13px}
      .seed {gap:7px}
      .seed .art {display:none}
      .seed strong {font-size:17px}
      .explain {max-width:none;margin:0;text-align:left;font-size:12px}
      #filters {padding-block:5px}
      .shared {font-size:12px;gap:4px;margin:5px 0}
      .shared svg {width:14px;height:14px}
      #stage-similar {font-size:0;gap:0}
      .toast {font-size:13px;gap:10px;padding:10px 14px}
      .panel,#stats {max-height:min(63vh,calc(100dvh - 205px))}
    }
    @media(max-width:480px) {
      .feature {padding:16px 12px}
      #showcase {min-height:192px}
      #shelf-bar b {font-size:16px}
      #shelf-bar span {font-size:13px;margin-left:6px}
      .collection {font-size:14px;gap:5px}
      .feature-actions {gap:5px;margin-top:19px}
      .feature-actions button {min-width:37px;height:38px}
      #feature-similar {padding:0 8px;font-size:13px}
      #stack .art {width:min(75%,88px);max-height:90%;left:1%}
      #stack .art:nth-last-child(2) {transform:translateX(25%) rotate(10deg) scale(.9)}
      .match-title {font-size:14px;margin-top:10px}
      .feature-actions button:not(#feature-similar) {background:#241b14e8;border:1px solid #ffffff30}
    }
    @media(max-width:760px) {
      .signature {position:static;align-self:flex-end;padding:2px var(--gutter) 4px;font-size:9px}
    }
    #compare {gap:7px;padding:0 10px;font-size:14px;font-weight:600}
    #compare svg {width:23px;height:23px}
    #duet,#compare-form {width:calc(100% - 2 * var(--gutter));max-width:2360px;margin:0 auto 10px;padding:13px 0;display:flex;align-items:center;gap:12px;flex-wrap:wrap;border-block:1px solid #ffd0a126;flex:none}
    #compare-form {font-size:14px}
    #compare-message {flex:1;min-width:160px;color:#ffe8d4}
    #reader {padding:9px;border-radius:4px;border:1px solid #ffca9261;background:#18120f;max-width:100%;min-width:0}
    #compare-run {background:#ffa14f;color:#211409;font-weight:650;border-radius:4px;padding:9px 16px}
    #compare-run:hover {background:#ffcb91;color:#211409}
    #compare-cancel {height:39px;min-width:39px}
    #duet {justify-content:space-between;gap:4px 20px;position:relative}
    #duet:not([hidden]) ~ .empty {min-height:0;padding:6vh 0}
    .focus #duet {display:none}
    #duet-head {display:flex;align-items:center;gap:15px;min-width:0}
    #affinity {width:66px;aspect-ratio:1;display:grid;place-items:center;flex:none;border-radius:50%;font-size:20px;font-weight:700;letter-spacing:-.04em;color:#ffdaaa;background:radial-gradient(circle closest-side,#291b13 85%,transparent 88%),conic-gradient(#ff9940,#ffda8d var(--portion),#ffffff19 0);box-shadow:0 0 0 3px #201610,0 0 0 4px #ffce8f33}
    #duet-title {display:block;font-size:clamp(16px,1.34vw,24px);letter-spacing:-.025em;overflow-wrap:anywhere}
    #duet-detail,#duet-hint {font-size:14px;color:#e4d6ca}
    #duet-hint {flex-basis:100%;padding-left:81px}
    #duet-groups {display:flex;flex-wrap:wrap;gap:3px}
    #duet-groups button {gap:9px;border-radius:4px;padding:0 14px;background:#ffffff0b}
    #duet-groups button:hover {background:#ffffff1e}
    #duet-groups b {font-size:13px;font-variant-numeric:tabular-nums;color:#ffc489}
    #duet-groups [aria-pressed=true] b {color:#54321b}
    .pair {margin:7px 0 9px;display:flex;align-items:center;gap:5px;font-size:14px;font-variant-numeric:tabular-nums}
    .pair strong,.pair b {font-weight:650}
    .pair strong:first-child {color:#a7e8dc}
    .pair span,.pair strong:last-child {color:#ffbe7e}
    .pair span {white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
    .pair b {font-size:12px;color:#f2e4da;white-space:nowrap;background:#fff1;padding:2px 6px;margin:0 1px;border-radius:3px}
    #caption .pair {justify-content:center;font-size:17px;gap:9px;margin:0;max-width:100%}
    #duet:not([hidden]) ~ #stage {padding:10px 0 17px}
    #duet:not([hidden]) ~ #stage #reel {width:min(32vh,31vw,490px)}
    #duet:not([hidden]) ~ #stage #caption {gap:6px;margin-bottom:14px}
    @media(max-width:870px) {
      #duet:not([hidden]) ~ #stage #reel {width:min(59vw,32vh)}
    }
    @media(max-width:1150px) {
      #compare {padding:0}
      #compare span {display:none}
    }
    @media(max-width:1200px) {
      #duet {gap:13px}
      #duet-head {flex-basis:100%}
      #duet-hint {padding-left:0}
    }
    @media(max-width:870px) {
      #duet-groups button {padding:0 9px;font-size:13px;gap:6px}
      .pair {font-size:13px;gap:4px}
    }
    @media(max-width:670px) {
      #compare {grid-row:2;grid-column:4}
      .bar:has(#compare:not([hidden])) :is(#status-select,#return) {grid-column:1/4}
      #duet {gap:10px;padding:12px 0}
      #duet-groups {display:grid;width:100%;grid-template-columns:repeat(2,minmax(0,1fr))}
      #duet-groups button {padding:0 5px;height:auto;min-height:38px;line-height:1.2}
      #affinity {width:54px;font-size:17px}
      #duet-hint,#duet-detail {font-size:13px}
      #compare-form {display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px}
      #compare-message {grid-column:1/3}
      #compare-cancel {grid-area:1/3}
      #reader {grid-column:1/2;width:100%}
      #compare-run {grid-column:2/4}
      .pair {flex-wrap:wrap;margin-top:5px;font-size:12px}
      .pair span {max-width:52%}
    }
    @media(max-height:500px) {
      .panel,#stats {top:0;max-height:98dvh}
      #related {padding-block:4px;margin-bottom:0}
      .seed img.art {display:none}
    }
    .portal-brand {flex:none}
    .profile-view header {padding-block:13px;z-index:8;background:#130e091e}
    .profile-head {gap:clamp(12px,2.6vw,42px)}
    .profile-head strong {white-space:nowrap;max-width:none}
    .profile-head .portal-nav,.portal-tools,.portal-search,.quick-match {display:flex;align-items:center;gap:12px}
    .profile-head .portal-nav {gap:clamp(12px,1.55vw,35px)}
    .portal-nav a,.user-link,.portal-tools button {font-weight:600;color:#ebded4;font-size:14px}
    .portal-nav a:hover,.user-link:hover,.portal-brand:hover {color:#ffba7f}
    .portal-tools {margin-left:auto;gap:6px;min-width:0}
    .portal-tools button,.user-link {padding:0 10px;border-radius:4px;height:37px}
    .portal-tools button[aria-expanded="true"] {background:#ff9c4622;color:#ffc58d}
    .user-link {max-width:160px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:37px;color:#ffc48e}
    #customize {gap:7px}
    .mobile-profile,#portal-menu {display:none}

    .duet-panel .pair-button:not(:disabled) {background:#fff1}
    .duet-panel .pair-button:not(:disabled):hover {background:#ffb87327}
    .duet-panel .pair-button[aria-expanded=true] {background:#ffb87333}
    .pair-options button {padding-inline:7px;background:#ffffff0b;border-radius:3px}
    .duet-panel:has(.pair-options button:nth-child(2)) .pair-options {position:static;justify-content:flex-end;margin-top:10px}
    .pair-options button.profile-all {margin-left:0}
    .duet-panel .shared-favorites .pair-button {margin-left:0;max-width:calc(100% - 98px)}
    .portal-search,.portal-prefs {position:absolute;z-index:9;right:max(var(--gutter),calc(50% - 920px));top:calc(100% + 1px);gap:8px;padding:17px;background:#1d1814;box-shadow:0 24px 60px #05030285;border:1px solid #fff2;border-radius:5px;max-height:calc(100dvh - 95px);overflow:auto;overscroll-behavior:contain}

    .portal-prefs .section-head {justify-content:space-between}
    .portal-prefs h2 {margin:0;font-size:20px;letter-spacing:-.025em}
    .portal-search {width:min(620px,calc(100vw - 24px));display:grid;grid-template-columns:auto minmax(80px,1fr) auto}
    .portal-search>* {min-height:41px}
    .instant-results {grid-column:1/-1}
    .instant-results:empty {display:none}
    .quick-match {padding:7px 0;border-top:1px solid #fff1;font-weight:600;overflow-wrap:anywhere}
    .quick-match:hover {color:#ffbf81}
    .quick-match .art {position:static;width:34px;height:48px;border-radius:2px}
    .home-view .profile-page {padding-bottom:90px}
    .home-rail {margin-top:clamp(22px,2vw,40px);min-width:0}
    .home-view:not([data-scene=nostalgia]) .profile-page {
      --shelf-pad:clamp(10px,1.45vw,26px);
      --shelf-rule:color-mix(in srgb,var(--look-text) 6.6%,transparent)
    }
    .home-view:not([data-scene=nostalgia]) :is(.personal-block,.local-shelf) {
      margin-inline:calc(-1 * var(--shelf-pad));padding-inline:var(--shelf-pad)
    }
    .home-view:not([data-scene=nostalgia]) :is(.home-rail,.tonight) {
      margin:clamp(14px,1.5vw,26px) calc(-1 * var(--shelf-pad)) 0;
      padding:clamp(12px,1.1vw,19px) var(--shelf-pad);
      background:color-mix(in srgb,var(--look-panel) 34.2%,transparent);
      border:0;border-radius:5px;box-shadow:inset 0 0 0 1px var(--shelf-rule)
    }
    .home-view:not([data-scene=nostalgia]) .home-rail>.section-head {
      padding-bottom:clamp(9px,.85vw,15px);border-bottom:1px solid var(--shelf-rule)
    }
    .home-view:not([data-scene=nostalgia]) .home-strip {padding-block:clamp(11px,1vw,18px) 5px}
    .home-view:not([data-scene=nostalgia]) .tonight {background:color-mix(in srgb,var(--look-panel) 43.2%,transparent)}
    .home-view:not([data-scene=nostalgia]) .spotlight {border-bottom:0}
    .genre-picks .genre-head {display:flex;align-items:center;gap:12px 18px;flex-wrap:wrap}
    .genre-picks .genre-head h2 {font-size:clamp(20px,1.6vw,29px);letter-spacing:-.035em}
    .genre-head select {width:auto;min-width:155px;max-width:100%;height:36px;font-size:14px;border:1px solid color-mix(in srgb,var(--look-text) 17%,transparent);background:var(--look-field);color:var(--look-title);border-radius:4px;padding:0 10px}
    .genre-head .profile-tabs {gap:3px;margin-left:auto}
    .genre-head .profile-tabs button {font-size:14px}
    .genre-status:not(:empty) {border-top:1px solid var(--shelf-rule,var(--look-line));margin-top:13px;padding-top:10px;display:flex;align-items:center;gap:8px;justify-content:space-between;font-size:14px;color:var(--look-muted)}
    .genre-position {font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}
    .genre-actions .genre-back {font-size:14px;color:var(--look-link);min-height:34px}
    .genre-actions {display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-end}
    .genre-actions .genre-more {font-size:14px;color:var(--look-link);font-weight:600;min-height:34px}
    .genre-actions .genre-more:hover {text-decoration:underline}
    .genre-filters,.genre-chips,.genre-chips button {display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}
    .genre-chips:empty,.genre-progress:empty {display:none}
    .genre-chips button {color:var(--look-link);background:color-mix(in srgb,var(--look-accent) 10%,transparent);border:1px solid color-mix(in srgb,var(--look-accent) 30%,transparent);border-radius:4px;padding:0 9px;height:36px;font-size:14px;font-weight:600}
    .genre-chips button:hover {border-color:currentColor}
    .genre-chips button span {font-size:18px;font-weight:400}
    .genre-clear,.genre-actions :is(.genre-retry,.genre-pause,.genre-refresh) {font-size:13px;color:var(--look-link);min-height:32px;padding-inline:4px}
    .genre-clear:hover,.genre-actions button:hover {text-decoration:underline}
    .genre-status {flex-wrap:wrap}
    .genre-progress {margin-left:auto;font-variant-numeric:tabular-nums;font-size:13px;white-space:nowrap}
    .genre-actions {margin-left:auto}
    .genre-progress:not(:empty)+.genre-actions {margin-left:0}
    @media(max-width:650px){
      .genre-filters {flex:1 0 100%}
      .genre-chips button {font-size:13px;height:32px}
      .genre-status .genre-actions {flex:1 0 100%;justify-content:space-between;gap:5px}
    }
    .genre-results .shelf-link>small {display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;color:var(--look-link);margin-top:4px;font-size:13px}
    @media(max-width:650px){
      .genre-picks .genre-head {gap:9px;justify-content:space-between}
      .genre-head select {min-width:0;flex:1 1 138px}
      .genre-head .profile-tabs {margin:0;flex:1 0 100%}
      .genre-status:not(:empty) {flex-wrap:wrap;gap:3px;font-size:13px}
      .genre-actions:has(.genre-more) {flex:1 0 100%;justify-content:space-between}
      .genre-head .profile-tabs button {flex:1;padding:0 4px}
    }
    .home-rail .section-head h2 {overflow-wrap:anywhere}
    .home-strip {display:flex;gap:clamp(12px,1.36vw,26px);padding:19px 0 11px;overflow:auto;scrollbar-color:#ca987755 transparent;scrollbar-width:thin;scroll-snap-type:x proximity}
    .shelf-link {display:block;flex:0 0 var(--cover-size,clamp(156px,12vw,248px));min-width:0;scroll-snap-align:start;outline-offset:-2px}
    .cover-face {display:block;aspect-ratio: .704;overflow:hidden;position:relative;border-radius:4px;isolation:isolate;background:#261d17}
    .cover-face:after {content:"";position:absolute;inset:0;border-radius:inherit;border:1px solid #ffeddb26;pointer-events:none}
    .cover-face.missing {background:repeating-linear-gradient(135deg,#38291e,#38291e 16px,#2c2118 16px,#2c2118 23px)}
    .shelf-link b {font-size:clamp(14px,1.04vw,19px);letter-spacing:-.015em;line-height:1.32;font-weight:620;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;margin-top:10px}
    .shelf-link>small {color:#faca9f}
    .shelf-link:is(:hover,:focus-visible) {color:#ffc083}
    .shelf-link:is(:hover,:focus-visible) .cover-face:after {border-color:#ffb36c}
    .rank-number {position:absolute;left:0;bottom:0;right:0;line-height:1;padding:22% 6% 4%;font-weight:740;letter-spacing:-.06em;font-size:clamp(31px,3.6vw,64px);color:#fff6eb;text-shadow:0 3px 16px #1a0d0790;background:linear-gradient(transparent,#160c0361 40%,#110d09de)}
    .rating-tag {position:absolute;right:7px;top:7px;padding:3px 7px;border-radius:3px;font-weight:660;font-size:13px;background:#130f0ef0;color:#ffdb91}
    .rail-progress {position:absolute;bottom:0;height:4px;background:#ffa04e}
    .story-list {display:grid;grid-template-columns:repeat(auto-fill,minmax(min(360px,100%),1fr));gap:16px 30px;margin:18px 0 8px}
    .story-list a {padding-top:12px;border-top:1px solid #ffffff1f}
    .story-list small {margin:0 0 4px}
    .story-list b {display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
    .story-list .art {object-fit:cover}
    .spotlight {position:relative;isolation:isolate;display:flex;align-items:center;border-bottom:1px solid #ffe3cb25;min-height:clamp(320px,26.5vw,510px);overflow:hidden}
    .spot-copy {padding:clamp(24px,2.2vw,44px) 0;position:relative;width:43%;pointer-events:none}
    .spot-copy>* {pointer-events:auto}
    .spot-sources,.spot-actions,.spot-actions .warm {display:flex;align-items:center;gap:5px;flex-wrap:wrap}
    .spot-sources button {font-size:clamp(13px,1vw,17px);min-height:33px;font-weight:575;letter-spacing:-.01em;color:#ebdacb;border-radius:4px;padding:4px 9px}
    .spot-sources button[aria-pressed="true"] {background:#ffac5a20;color:#ffc78b;box-shadow:inset 0 -2px #ffa347}
    .spot-title {display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;font-weight:700;font-size:clamp(39px,3.92vw,84px);margin:clamp(16px,1.5vw,32px) 0 12px;line-height:1.065;letter-spacing:-.05em;text-wrap:balance;overflow-wrap:anywhere}
    .spot-title.long-name {font-size:clamp(29px,2.9vw,60px)}
    .spot-facts {font-size:clamp(14px,1.12vw,21px);color:#f3d9c3;line-height:1.6;overflow-wrap:anywhere}
    .spot-actions {margin-top:clamp(18px,1.8vw,37px);gap:7px}
    .spot-actions a.warm {padding:11px 21px;margin-right:10px;gap:10px}
    .spot-actions .warm svg {width:17px}
    .spot-actions button {width:38px;height:40px;border:1px solid #ffdab52b;background:#15100a50;border-radius:4px}
    .spot-actions .spin-spot {margin-left:6px;border:none;color:#ffb972}
    .spot-index {font-size:13px;font-variant-numeric:tabular-nums;min-width:41px;text-align:center;color:#f2d8c5}
    .spot-frames {overflow:clip;cursor:grab;position:absolute;inset:0 0 0 39%;isolation:isolate;display:flex;align-items:stretch;justify-content:center;gap:clamp(9px,.9vw,24px);user-select:none;touch-action:pan-y;mask-image:linear-gradient(90deg,transparent,#000 14%,#000 96%,transparent);translate:var(--pull,0) 0}
    .spot-frames:active,.spot-frames:active .blade {cursor:grabbing}
    .blade {border-radius:0;width:33%;display:block;position:relative;overflow:hidden;transform:skew(-11deg);transform-origin:center;background:#281a12;touch-action:pan-y}
    .blade-art {position:absolute;inset:0 -19%;display:grid;place-items:center;transform:skew(11deg);pointer-events:none}
    .blade-art .art {object-position:center 34%}
    .blade:before {content:"";position:absolute;inset:0;z-index:1;border-left:1px solid #ffca906b;pointer-events:none}
    .blade:after {content:"";position:absolute;inset:0;z-index:2;background:#110b08;opacity:min(.62,calc(.36 * var(--level)));pointer-events:none}
    .blade.lead {width:37%}
    .blade:hover:after {opacity:0}
    .home-view:not(.still) :is(.blade:after,.cover-face .art,.blade-art .art,.mini-cover .art) {transition:opacity .36s,transform .66s var(--ease)}
    .home-view:not(.still) :is(.blade:hover .art,.shelf-link:is(:hover,:focus-visible) .art) {transform:scale(1.055)}
    .profile-view:not(.still) .cover-face:before,.profile-view:not(.still) .profile-cover:before {content:"";position:absolute;z-index:1;inset:0;pointer-events:none;transform:translateX(-140%) skew(-18deg);background:linear-gradient(90deg,transparent 20%,#fff5de30,transparent 75%)}
    .profile-view:not(.still) :is(.shelf-link,.profile-cover):is(:hover,:focus-visible) .cover-face:before,
    .profile-view:not(.still) .profile-cover:is(:hover,:focus-visible):before {transform:translateX(140%) skew(-18deg);transition:transform .87s var(--ease)}
    @media(min-width:2100px){.shelf-link {flex-basis:var(--cover-size,238px)}}
    @media(max-width:1100px) {
      #customize span {display:none}
        .profile-head .portal-nav {gap:12px}
      .portal-tools {gap:3px}
      .user-link {max-width:135px}
      .portal-tools button,.user-link {padding-inline:7px}
    }
    @media(max-width:940px) {
      .profile-head .portal-nav {display:none}
      #portal-menu {display:flex;width:36px;height:38px;border-radius:4px}
      #portal-menu[aria-expanded=true] {background:#ff9f4024;color:#ffc282}
      .portal-nav .mobile-profile {display:block}
      .profile-head .portal-nav.open {display:flex;align-items:stretch;flex-direction:column;gap:1px;padding:6px;min-width:195px;max-width:90vw;position:absolute;top:100%;left:var(--gutter);border-radius:5px;border:1px solid #fff2;background:#211a15;box-shadow:0 15px 35px #0008}
      .portal-nav.open a {padding:12px 15px;overflow-wrap:anywhere}
      .portal-nav.open a:hover {background:#fff1}
    }
    @media(max-width:830px) {
      .profile-head .portal-nav {display:none}
      .portal-brand span {display:none}
      .spot-copy {width:49%}
      .spot-frames {left:48%}
      .spot-frames .blade {width:50%}
      .spot-frames .blade:nth-child(3) {display:none}
      .spot-title {font-size:35px}
      .spot-actions {gap:4px}
      .spot-actions a.warm {padding:8px 12px;margin-right:2px}
      .spot-actions button {width:34px}
    }
    @media(max-width:690px) {
      .spotlight {display:grid;grid-template-columns:100%}
      .spot-frames {position:relative;inset:auto;width:100%;height:clamp(144px,42vw,270px);mask-image:linear-gradient(90deg,transparent,#000 4%,#000 97%,transparent)}
      .spot-frames .blade {width:31%}
      .spot-frames .blade.lead {width:39%}
      .spot-frames .blade:nth-child(3) {display:block}
      .spot-copy {padding:12px 0 17px;width:100%}
      .spot-sources {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px 6px}
      .spot-sources:has(button:nth-child(5)) {grid-template-columns:repeat(3,minmax(0,1fr))}
      .spot-sources button {line-height:1.16;overflow-wrap:anywhere;background:#ffffff08}
      .duet-panel .shared-favorites .pair-button {max-width:100%}
      .spot-sources button {padding-inline:7px}
      .spot-title,.spot-title.long-name {font-size:clamp(24px,5.9vw,34px);margin:11px 0 6px}
      .spot-actions {margin-top:13px;gap:6px}
      .spot-actions a.warm {font-size:14px;padding:8px 10px}
      .spot-actions .spin-spot {margin-left:0}
      .spot-index {min-width:26px}
      .shelf-link {flex-basis:var(--cover-size,clamp(114px,36vw,178px))}
      .profile-view header {padding-block:9px}
      .profile-view .profile-head {gap:7px}
      .portal-prefs,.portal-search {right:12px}
      .portal-search {grid-template-columns:1fr auto}
      .portal-search input {grid-row:1;grid-column:1/-1}
      .portal-tools .user-link {font-size:13px;padding-inline:5px}
      .spot-sources:has(button:nth-child(5)) button {padding-inline:4px}
      .duet-actions {margin:0;gap:4px}
      .duet-panel .duet-actions button {min-height:37px}
      .profile-name .jump-details {display:none}
    }
    @media(max-width:460px) {
      .portal-tools .user-link {display:none}
    }
    @media(max-width:400px) {
      #profile-native {font-size:12px;padding:0 6px}
      #profile-native svg {display:none}
      .portal-tools button {padding-inline:5px}
      .spot-actions a.warm svg {display:none}
      .spot-actions button {width:31px}
      .spot-actions {gap:3px}
      .spot-actions a.warm {padding-inline:9px}
      .spot-index {font-size:12px}
    }

    .profile-page>.omitted {display:none!important}
    .portal-prefs {scrollbar-width:thin;scrollbar-color:#cf945c50 transparent}
    .pref-row,.pref-choices,.order-line,.order-line label {display:flex;align-items:center;gap:7px}
    .pref-row {justify-content:space-between;flex-wrap:wrap;font-size:14px;margin-top:12px}
    .pref-row span {font-weight:550}
    .pref-alert:not(:empty) {color:#ffd09d;padding-top:13px}
    .pref-choices {gap:2px}
    .pref-choices button {font-size:13px;padding:6px 9px;min-height:34px;border-radius:4px;background:#ffffff09}
    .pref-choices button[aria-pressed=true] {color:#ffbe80;background:#ff9e501f}
    .portal-prefs input[type=checkbox] {accent-color:#ffa14f;height:17px;width:17px;margin:0;cursor:pointer}
    .order-list {margin-top:6px}
    .order-line {border-bottom:1px solid #fff1;font-size:14px;gap:3px}
    .order-line label {flex:1;min-height:37px;cursor:pointer}
    .order-line button,#prefs-close {width:37px;height:36px;border-radius:3px}
    .order-line button {background:#fff1;margin:3px 1px}
    .order-line label {min-height:42px}
    .order-line svg {width:20px;height:20px;transform:rotate(90deg)}
    .order-line button:disabled {opacity:.25}

    .portal-prefs select {padding:6px 10px}
    [data-covers="small"] {--cover-size:clamp(122px,9.5vw,191px)}
    [data-covers="large"] {--cover-size:clamp(194px,16.8vw,325px)}
    .profile-view[data-covers="small"] .profile-cover {width:var(--cover-size)}
    .profile-view[data-covers="large"] .profile-cover {width:var(--cover-size)}
    .home-view[data-layout="compact"] .spotlight {min-height:250px}
    .home-view[data-layout="compact"] .spot-title {font-size:clamp(25px,2.6vw,46px)}
    .home-view[data-layout="compact"] .spot-copy {width:55%}
    .home-view[data-layout="compact"] .spot-frames {left:59%}
    .home-view[data-layout="compact"] .home-rail {margin-top:24px}
    .home-view[data-layout="compact"] .home-strip {display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,285px),1fr));gap:13px 20px;max-height:395px;padding-top:12px;overflow-y:auto;scroll-snap-type:none}
    .home-view[data-layout="compact"] .shelf-link {display:flex;align-items:center;gap:12px;border-top:1px solid #ffffff14;padding-top:9px}
    .home-view[data-layout="compact"] .shelf-link b {margin:0}
    .home-view[data-layout="compact"] .cover-face {width:62px;flex:none}
    .home-view[data-layout="compact"] .rating-tag {display:none}
    .home-view[data-layout="compact"] .rank-number {font-size:23px}
    .home-view[data-layout="compact"] .shelf-link>small {margin-left:auto;font-size:13px}
    .home-view[data-layout="reel"] .spotlight {display:flex;flex-direction:column;justify-content:center;text-align:center;overflow:visible}
    .home-view[data-layout="reel"] .spot-frames {position:relative;inset:auto;height:clamp(260px,25vw,476px);width:100%;mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}
    .home-view[data-layout="reel"] .spot-copy {width:100%;padding:0 0 22px}
    .home-view[data-layout="reel"] :is(.spot-sources,.spot-actions) {justify-content:center}
    .home-view[data-layout="reel"] .spot-title {font-size:clamp(26px,2.6vw,48px);margin:10px 0}
    .home-view[data-layout="reel"] .spot-actions {margin-top:13px}
    .home-view[data-layout="reel"] .blade {display:block;position:absolute;width:auto;height:83%;aspect-ratio:.704;top:8%;z-index:calc(6 - var(--level));border-radius:5px;box-shadow:0 13px 32px #0c0808a8;transform:translateX(calc(var(--i)*92%)) translateY(calc(var(--level)*1.4%)) rotate(calc(var(--i)*3deg)) scale(calc(1 - var(--level)*.078))}
    .home-view[data-layout="reel"] .blade:after {opacity:calc(var(--level)*.15)}
    .home-view[data-layout="reel"] .blade:hover:after {opacity:0}
    .home-view[data-layout="reel"] .blade-art {transform:none;inset:0}
    .home-view[data-layout="reel"] .lead:before {border:1px solid #ffcd88a6;border-radius:5px}
    @media(max-width:690px){
      [data-covers="small"] {--cover-size:clamp(96px,29vw,140px)}
      [data-covers="large"] {--cover-size:clamp(136px,46vw,220px)}
      .home-view[data-layout="compact"] .spot-copy {width:100%}
      .home-view[data-layout="compact"] .spot-frames {display:none}
      .home-view[data-layout="compact"] .spotlight {min-height:0}
      .home-view[data-layout="reel"] .spot-frames {height:clamp(195px,55vw,290px)}
      .portal-prefs {font-size:13px}
    }

    .home-view .spot-heart[aria-pressed=true] svg {fill:#ffa458;color:#ffa458}
    .spot-actions button:disabled {opacity:.38}
    .tonight,.night-pick,.night-link,.list-note {display:flex;align-items:center;gap:18px}
    .tonight {padding:19px 0;border-bottom:1px solid #ffe3cb26;justify-content:space-between}
    .night-controls h2 {font-size:clamp(21px,1.8vw,32px)}
    .night-controls .profile-tabs {display:flex;align-items:center;margin-top:10px;gap:3px}
    .night-controls .profile-tabs button {font-size:14px;padding:0 10px}
    .night-pick {justify-content:space-between;flex:0 1 44%;min-width:0;border-left:1px solid #fff2;padding-left:3%}
    .night-link {flex:1;min-width:0;gap:15px}
    .night-link .art {position:static;flex:none;width:63px;height:88px;border-radius:3px}
    .night-link span {display:block;overflow-wrap:anywhere}
    .night-link b {font-size:clamp(16px,1.2vw,22px);line-height:1.25;letter-spacing:-.02em;display:-webkit-box;-webkit-line-clamp:2;overflow:hidden;-webkit-box-orient:vertical}
    .night-link:hover b,.night-link small {color:#ffc692}
    .night-link small {display:block;font-size:14px;margin-top:6px}
    .night-reroll {color:#ffbf7d;width:44px;height:44px;border:1px solid #ffc88e45;border-radius:4px}
    /* Anime detail. The three slices use the actual cast portraits. */
    .anime-view .profile-page {max-width:1780px;overflow-wrap:anywhere}
    .show-hero {display:grid;grid-template-columns:clamp(190px,16vw,325px) minmax(0,1fr) 34%;column-gap:clamp(24px,2.7vw,54px);align-items:center;padding:clamp(26px,3vw,60px) 0;position:relative}
    .show-hero.no-panels {grid-template-columns:clamp(190px,16vw,325px) minmax(0,1fr)}
    .show-key {grid-row:1/3;position:relative;aspect-ratio:.704;width:100%;border-radius:4px;background:#382319;box-shadow:0 12px 35px #0a05056b,0 0 0 1px #ffffff26}
    .show-key .art {border-radius:inherit}
    .show-key.missing:after {content:'✧';display:grid;place-items:center;height:100%;font-size:65px;color:#e8a85e}
    .show-key.saved-show {box-shadow:0 0 0 2px #f5c672,0 0 24px #ffaa3e4f}
    .show-copy {grid-area:1/2;align-self:end;min-width:0}
    .show-stats,.show-stats strong,.show-actions,.show-nav,.cast-tools,.show-player .section-head,.episode-controls,.show-choices {display:flex;align-items:center;flex-wrap:wrap;gap:12px}
    .show-stats {color:#edcfb4;font-size:clamp(14px,1vw,20px);gap:7px 19px}
    .show-stats strong {color:#ffcd79;font-size:clamp(20px,1.6vw,30px);font-weight:700;gap:7px}
    .show-stats svg {width:1.35em;height:1.35em}
    .show-copy h1 {margin:.23em 0 .21em;font-size:clamp(36px,3.3vw,66px);letter-spacing:-.052em;line-height:1.03;text-wrap:balance}
    .show-copy h1.long-title {font-size:clamp(28px,2.5vw,49px)}
    .show-alias {font-size:clamp(15px,1.19vw,21px);color:#e4cbb6;line-height:1.28;margin-bottom:10px}
    .show-info,.show-genres {font-size:clamp(15px,1.1vw,21px);line-height:1.58;font-weight:560;white-space:pre-wrap}
    .show-genres {color:#ffb878}
    .show-actions {margin-top:clamp(14px,1.4vw,24px);gap:9px}
    .show-actions button,.cast-load,.show-icon,.close-film,.show-choices button,.episode-controls button {padding:9px 14px;border:1px solid #ffffff30;background:#180f0966;min-height:41px;border-radius:4px;gap:8px;font-weight:600;font-size:15px}
    .show-actions button.warm {min-height:43px;padding-inline:20px;border:0}
    .show-actions .show-icon,.show-icon,.close-film {min-width:42px;padding-inline:9px}
    .show-actions svg {width:18px;height:18px}
    .show-actions .show-icon svg {width:22px;height:22px}
    .show-actions button:not(.warm):hover,.show-icon:hover,.close-film:hover,.cast-load:hover,.show-choices button:hover,.episode-controls button:hover {background:#fbac5826;border-color:#ffb16599}
    #show-heart[aria-pressed=true] svg {fill:currentColor;color:#ffa152}
    .show-about {grid-area:2/2;align-self:start;min-width:0}
    .show-about p {margin:17px 0 0;color:#e0d4cc;line-height:1.55;font-size:clamp(15px,1.06vw,20px)}
    .show-about:not(.expanded) p {display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
    .show-more {color:#ffc48b;font-size:14px;margin-top:5px;font-weight:600;min-height:24px}
    .show-panels {grid-area:1/3/3/4;display:flex;overflow:hidden;gap:5px;align-self:stretch;min-height:280px;max-height:min(33vw,550px);margin-right:0;mask-image:linear-gradient(90deg,transparent,#000 13%,#000 90%,transparent);padding-inline:4%;align-self:center;height:100%}
    .show-panels button {transform:skew(-7deg);flex:1 1 0;min-width:0;overflow:hidden;position:relative;background:#382115;border-inline:1px solid #ffb35b47}
    .show-panels .art {object-position:50% 29%;transform:skew(7deg) scale(1.35);filter:saturate(.82) brightness(.86)}
    .show-panels span {position:absolute;inset:auto -1px 0;padding:75px 14px 18px;color:white;background:linear-gradient(transparent,#120d09fa);opacity:0;font-size:clamp(16px,1.2vw,23px);font-weight:700}
    .show-panels small {display:block;color:#ffd5ab;font-weight:500;font-size:.85em}
    .show-panels button:is(:hover,:focus-visible) {flex-grow:2.3;outline-offset:-4px}
    .show-panels button:is(:hover,:focus-visible) .art {filter:none;transform:skew(7deg) scale(1.22)}
    .show-panels button:is(:hover,:focus-visible) span {opacity:1}
    .anime-view:not(.still) .show-panels :is(button,.art,span) {transition:flex-grow .5s var(--ease),transform .6s var(--ease),opacity .32s,filter .4s}
    .show-nav {gap:6px 25px;border-block:1px solid #efc9a72b;padding:10px 0}
    .show-nav :is(button,a) {color:#f6ebe0;font-weight:600;font-size:15px;min-height:34px;display:inline-flex;align-items:center}
    .show-nav a {color:#e1cbb8;font-size:14px}
    .show-nav :is(button,a):hover,.show-more:hover,.related-entry:hover,.cast-unit a:hover,.show-episode:hover {color:#ffc089}
    .list-editor {background:radial-gradient(ellipse at 0 0,#432718,transparent 60%),#1b1511;color:#fff5eb;border:1px solid #ffc89a45;border-radius:5px;width:min(94vw,490px);max-width:none;max-height:94dvh;padding:clamp(15px,3vw,27px);box-shadow:0 22px 86px #07040199}
    .list-editor::backdrop {background:#090602c9}
    .edit-top,.edit-line,.edit-counter,.read-meta,.read-tools,.read-links,.read-filter,.reading-pages {display:flex;align-items:center;gap:12px}
    .edit-top {align-items:flex-start;margin-bottom:18px}
    .edit-top .art {position:static;width:57px;height:80px;flex:none;border-radius:3px}
    .edit-name {flex:1;overflow-wrap:anywhere;align-self:center;min-width:0}
    .edit-name span,.read-section {font-weight:600;color:#ffb474}
    .edit-name h2 {font-size:23px;letter-spacing:-.04em;margin:3px 0;line-height:1.15}
    .list-editor button,.edit-line select,.edit-line input,.read-search {height:39px;min-width:34px;background:#ffffff0d;border-radius:3px;font-weight:600}
    .list-editor .edit-close {font-size:23px;background:none}
    .edit-line {justify-content:space-between;gap:6px;flex-wrap:wrap;margin-top:16px;font-weight:600}
    .edit-line select,.edit-line input,.read-search {border:1px solid #fff3;background:#130f0cc9;padding:0 10px}
    .edit-line select {max-width:100%;width:192px}
    .edit-line select option {background:#201a16}
    .edit-counter {gap:5px;font-variant-numeric:tabular-nums}
    .edit-counter button {font-size:20px}
    .edit-counter span {min-width:49px;color:#e5ccba}
    .edit-counter input {appearance:textfield;text-align:center;width:72px;padding:2px}
    .edit-counter input::-webkit-inner-spin-button {appearance:none}
    .edit-bar,.read-bar {display:flex;overflow:hidden;background:#ffffff18;border-radius:1px;height:4px;margin-top:15px}
    .edit-bar i {background:#ffad61}
    #app:not(.still) .edit-bar i {transition:width .24s var(--ease)}
    .edit-line>button,.list-editor .edit-done {background:none;color:#ffc085;font-size:14px}
    .edit-rating {display:grid;grid-template-columns:repeat(10,1fr);gap:4px;margin-top:6px}
    .edit-rating button {min-width:0;position:relative}
    .edit-rating button.rated {background:#633614;color:#ffe1ba}
    .edit-rating button[aria-pressed=true],.list-editor .edit-save {background:#ffa455;color:#241204}
    .list-editor .edit-save {width:100%;height:45px;margin-top:22px}
    .list-editor .edit-save:not(:disabled):hover,.edit-rating button:not(:disabled):hover {background:#ffbd7e;color:#211005}
    .edit-msg:not(:empty) {margin-top:14px;color:#ffca9c}
    .edit-msg a {display:inline-block;padding-block:7px}
    .tile .edit-entry {position:absolute;top:10px;right:10px;z-index:5;width:40px;height:40px;background:#1e140dea;color:white;border-radius:4px;opacity:0;pointer-events:none}
    .tile .edit-entry svg {width:21px;height:21px}
    .tile:is(:hover,:focus-within,:has(.active)) .edit-entry {opacity:1;pointer-events:auto}
    .tile .edit-entry:hover {background:#3c2618;color:#ffb274}
    .anime-view .profile-page.reading {display:grid;grid-template-columns:clamp(175px,18vw,250px) minmax(0,1fr);max-width:1260px;gap:clamp(28px,5vw,84px);align-items:start;padding-top:clamp(26px,4vw,64px);color:#f9eee6;--read-font:18px}
    [data-covers=small] .reading .read-copy {font-size:16px}
    [data-covers=large] .reading .read-copy {font-size:21px}
    .read-side {display:flex;flex-direction:column;align-items:stretch;gap:2px;position:sticky;top:22px;max-height:calc(100dvh - 140px);overflow:auto;scrollbar-width:thin;padding:4px}
    .read-back .art {position:static;aspect-ratio:.706;height:auto;border-radius:4px;margin-bottom:16px}
    .read-back span,.read-side>a:first-child {color:#ffb471;font-weight:650}
    .read-side a,.read-side button,.read-links a,.read-links button,.read-filter button,.reading-pages a,.read-empty button {font-size:15px;font-weight:600;text-align:left;padding:8px 0;justify-content:start;border-radius:3px}
    .read-jump {border-top:1px solid #fff2;margin-top:14px;padding-top:12px}
    .read-jump:empty {display:none}
    .read-jump button {display:flex;width:100%;font-size:14px;color:#decfc3}
    .read-main h1 {margin:4px 0 22px;font-size:clamp(32px,3.8vw,55px);font-weight:700;line-height:1.08;letter-spacing:-.05em}
    .read-tools,.read-meta,.read-filter,.read-links,.reading-pages {flex-wrap:wrap;color:#d7c5b9;gap:7px 16px;font-size:14px}
    .read-tools {margin:20px 0 24px}
    .read-search {height:42px;min-width:0;max-width:100%;width:265px;color:#fff;font-weight:400;font-size:16px}
    .read-search::placeholder {color:#c5b7ae}
    .reading-pages {margin-left:auto;justify-content:space-between;gap:20px}
    .read-main>.reading-pages {margin-top:17px}
    .read-bar {height:5px;margin:10px 0}
    .read-bar i {background:currentColor}
    .reading .recommended {color:#9ce3bf}
    .reading .not-recommended {color:#ff9c88}
    .reading .mixed-feelings {color:#ffce79}
    .read-filter button {border-bottom:2px solid transparent;padding:7px 2px;border-radius:0}
    .read-filter [aria-pressed=true] {border-color:currentColor}
    .read-review,.read-post,.read-board,.read-topic {padding:28px 0;border-top:1px solid #ffe2c229;position:relative}
    .read-post:focus {outline:0;border-top-color:#ffa455}
    .read-title {display:block;font-weight:650;line-height:1.22;letter-spacing:-.023em;font-size:23px;margin-bottom:10px;color:#fff8f0}
    .read-review.illustrated {padding-left:136px;min-height:215px}
    .read-title .art {width:112px;height:159px;inset:29px auto auto 0;border-radius:3px}
    .read-meta .art {position:static;width:40px;height:40px;border-radius:3px}
    .read-name {font-weight:650;color:#fff7ee;font-size:17px}
    .read-score,.read-number {margin-left:auto;color:#ffd294;font-size:18px;font-weight:650;font-variant-numeric:tabular-nums}
    .read-number {font-size:15px}
    .read-copy {max-width:76ch;font-size:var(--read-font);line-height:1.68;letter-spacing:.002em;margin-top:16px;color:#f3e7dd;overflow-wrap:anywhere}
    .read-copy.excerpt {display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;max-height:6.72em}
    .read-links {margin-top:12px;gap:6px 19px}
    .read-more,.read-copy a,.reading-pages a,.read-empty button,.read-spoiler summary {color:#ffb679}
    .read-links span {margin-left:auto}
    .read-copy blockquote {border-left:3px solid #ffac60cc;background:#fff1;padding:13px 18px;margin:12px 0;font-size:.94em;color:#e6d7ca}
    .read-copy blockquote blockquote {padding:6px 8px}
    .read-spoiler summary {cursor:pointer;min-height:34px;font-weight:600}
    .read-spoiler[open] summary {color:#ffddbd}
    .read-spoiler summary:focus-visible {outline:2px solid #ffb679}
    .read-copy .inline-poster {max-width:100%;max-height:320px;display:block}
    .read-board h2 {font-size:26px;color:#ffbc85}
    .read-board p {color:#dccabe;margin:6px 0 12px}
    .read-topic {display:flex;align-items:center;justify-content:space-between;gap:18px;padding:19px 0}
    .read-topic .read-title {margin-bottom:6px;font-size:20px}
    .read-topic .read-name {font-size:14px}
    .read-replies {flex:none;text-align:right;max-width:34%;font-variant-numeric:tabular-nums}
    .read-replies b,.read-replies small {display:block;font-size:14px}
    .read-replies small {color:#d7c5b9;margin-top:4px}
    .read-board .read-topic {padding:12px 0;border-top:0}
    .read-empty {padding:16px 0}
    .read-empty button {margin-left:18px}
    .reading a:hover,.reading button:hover {color:#ffb475;text-decoration:underline;background:none}
    @media (min-width:941px) and (max-width:1280px) {
      .profile-head .portal-nav {gap:9px}
      .portal-nav a {font-size:13px}
      .profile-head .portal-tools {gap:4px}
      .profile-head .user-link {max-width:105px}
      .profile-head .portal-brand span {display:none}
    }
    @media (max-width:760px) {
      .anime-view .profile-page.reading {display:block;--read-font:17px;padding-top:14px}
      .read-side {position:static;max-height:none;flex-flow:row wrap;align-items:center;gap:1px 13px;overflow:visible;padding:3px 3px 9px;margin-bottom:14px}
      .read-side a,.read-side button {flex:none;font-size:14px}
      .read-back {display:flex;gap:9px;align-items:center;width:100%}
      .series-reading .read-back {width:auto}
      .series-reading .read-back span {display:none}
      .series-reading .read-back::after {content:'← Anime';color:#ffb471}
      .series-reading .read-side {margin-bottom:0;gap:0 13px}
      .series-reading .read-side a,.series-reading .read-side button {padding:4px 0}
      .read-back .art {width:38px;height:54px;margin:0}
      .read-jump {display:none}
      .read-main h1 {font-size:31px}
      .read-meta,.read-filter,.read-links {gap:5px 11px}
      .read-tools {margin:15px 0}
      .read-topic {gap:10px;flex-wrap:wrap}
      .read-replies {display:flex;max-width:none;gap:9px;align-items:baseline}
      .read-review.illustrated {padding-left:0}
      .illustrated .read-title {display:flex;align-items:center;gap:15px;font-size:20px}
      .illustrated .read-title .art {position:static;width:55px;height:78px}
      .read-copy blockquote {padding:8px 12px}
      .read-search {width:100%}
      .tile .edit-entry {width:34px;height:35px;right:7px;top:7px}
    }
    @media(max-width:450px) {
      .edit-rating {grid-template-columns:repeat(5,1fr)}
      .edit-line select,.edit-counter {width:100%}
      .edit-counter {justify-content:space-between}
      .edit-counter input {flex:1;min-width:0}
    }
    .show-player {padding:16px 20px;background:#181310;color:white;border-radius:5px;width:min(92vw,1000px);max-width:100%;max-height:94vh;border:1px solid #fdc69f52;overflow:auto}
    .show-player::backdrop {background:#080605da}
    .show-player h2 {margin:0;font-size:20px;flex:1;min-width:120px;overflow-wrap:anywhere}
    .show-player .show-nav {border:0;padding-block:8px 0}
    .show-player .show-nav .profile-all {margin:0}
    .show-screen {width:100%;max-height:63vh;aspect-ratio:16/9;margin:12px auto;background:#000}
    .show-screen iframe {width:100%;height:100%;display:block;border:0}
    .show-choices button[aria-pressed=true],.episode-controls button[aria-pressed=true] {color:#ffb671;background:#ffab4d1c;border-color:#ffac5f88}
    .show-choices button {white-space:normal;max-width:100%;overflow-wrap:anywhere}
    .cast-grid {align-items:start;scroll-padding-inline:1px}
    .cast-unit {flex:0 0 var(--cover-size,clamp(144px,11.9vw,228px));min-width:0;scroll-snap-align:start}
    .cast-lead {display:block;aspect-ratio:.77;width:100%;position:relative;border-radius:4px;overflow:hidden;background:#261a13}
    .cast-lead .art {object-position:50% 25%}
    .cast-lead b {position:absolute;inset:auto 0 0;background:linear-gradient(transparent,#0c0806ef 76%);padding:58px 11px 10px;color:#fff;font-weight:650;line-height:1.15;font-size:clamp(15px,1.16vw,22px);text-shadow:0 1px 4px #000}
    .cast-lead small {position:absolute;top:7px;left:7px;font-size:12px;background:#130e0bd9;border-radius:3px;padding:2px 6px;color:#ffd595}
    .cast-voice {display:flex;align-items:center;gap:9px;margin-top:9px;color:#eddacf}
    .cast-voice b {font-size:clamp(14px,1vw,19px);font-weight:500;line-height:1.17}
    .cast-voice .art {width:31px;height:38px;position:static;flex:none;border-radius:3px;object-position:50% 24%}
    .cast-tools:not(:has(input[hidden])) {margin-top:17px}
    .cast-tools :is(input,select) {max-width:100%;min-width:0;border:1px solid #f8d7bf47;background:#211b17;color:white;border-radius:4px;padding:8px 12px;min-height:39px}
    .cast-tools select {width:auto}
    .cast-tools input {width:296px}
    .cast-tools input::placeholder {color:#d1bca9}
    .cast-note {color:#fec78f}
    .cast-grid.expanded {display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,var(--cover-size,clamp(144px,11.9vw,228px))),1fr));overflow:visible;scroll-snap-type:none}
    .show-cast:has(.expanded) .strip-controls {display:none}
    .anime-view:not(.still) :is(.cover-face,.cast-lead) .art {transition:transform .52s var(--ease),opacity .2s}
    .anime-view:not(.still) :is(.shelf-link,.cast-lead):is(:hover,:focus-visible) .art {transform:scale(1.055)}
    .anime-view .shelf-link.picked .cover-face {box-shadow:inset 0 0 0 3px #ffa042,0 0 12px #ed8e40aa}
    .shelf-link.saved-show .cover-face:before {content:'♥';position:absolute;color:#ffc072;background:#110c09dc;right:7px;top:7px;z-index:1;border-radius:3px;padding:2px 7px;font-size:18px}
    .related-list,.show-facts {display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr));gap:0 26px;margin-top:14px}
    .related-entry,.show-facts div {display:flex;gap:14px;align-items:center;border-top:1px solid #efc9a72b;padding:12px 0}
    .related-entry .art {width:46px;height:64px;position:static;flex:none;border-radius:3px}
    .related-entry svg {margin-left:auto;color:#b59a80}
    .related-list small,.show-facts small,.show-episode small {display:block;color:#ebbc97;font-size:14px;margin-bottom:4px}
    .related-list b,.show-facts b {font-weight:600;font-size:16px}
    .show-facts div {display:block}
    .show-episodes {max-height:min(58vh,570px);overflow:auto;scrollbar-width:thin;scrollbar-color:#a57452 transparent}
    .episode-controls {margin:12px 0}
    .show-episode {display:flex;align-items:center;gap:22px;padding:13px 8px;border-top:1px solid #efc9a72b}
    .episode-pair {display:flex;gap:12px;align-items:center;border-top:1px solid #efc9a72b}
    .episode-pair .show-episode {flex:1;border:0;min-width:0}
    .episode-pair a:last-child {color:#ffb679;padding:10px 8px;font-weight:600}
    .episode-pair a:last-child:hover {text-decoration:underline}
    .show-episode b {min-width:92px;font-weight:600}
    .show-episode small {margin:0 0 0 auto}
    .show-episodes:not(.spoilers) .show-episode span {display:none}
    @media(max-width:1120px) {
      .show-hero {grid-template-columns:184px minmax(0,1fr) 29%;gap:0 20px}
      .show-panels {min-height:248px}
      .show-copy h1 {font-size:32px}
      .show-actions button,.show-actions button.warm {font-size:14px;padding-inline:11px}
      .show-actions{gap:7px}
    }
    @media(max-width:960px) {
      .show-hero,.show-hero.no-panels {grid-template-columns:clamp(174px,24vw,223px) minmax(0,1fr)}
      .show-panels {display:none}
    }
    @media(max-width:670px) {
      .show-hero,.show-hero.no-panels {grid-template-columns:30% minmax(0,1fr);padding:21px 0;column-gap:15px;align-items:start}
      .show-key {grid-row:1}
      .show-copy {display:contents}
      .show-hero :is(.show-stats,.show-alias,.show-info,.show-genres,h1) {grid-column:2}
      .show-key {grid-row:1/6}
      .show-about {grid-area:7/1/8/-1}
      .show-actions {grid-area:6/1/7/-1}
      .show-stats {font-size:12px;gap:4px 10px}
      .show-stats strong {font-size:17px}
      .show-info,.show-genres,.show-alias {font-size:13px;line-height:1.4}
      .show-alias {margin:2px 0 4px}
      .show-copy h1,.show-copy h1.long-title {font-size:clamp(22px,5.8vw,30px);margin:5px 0}
      .show-about p {font-size:14px;margin-top:11px}
      .show-nav {gap:2px 17px;padding:7px 0}
      .show-nav :is(button,a) {font-size:14px}
      .show-actions button,.show-actions button.warm {font-size:14px;gap:5px;padding-inline:9px}
      .anime-view .section-head {gap:10px 14px}
      .anime-view .home-rail {margin-top:26px}
      .anime-view .section-head h2 {width:100%}
      .anime-view .section-head .profile-all {margin-left:0}
      .anime-view .strip-controls {margin-left:auto}
      .cast-unit {flex-basis:var(--cover-size,36vw)}
      .cast-grid.expanded {grid-template-columns:repeat(2,minmax(0,1fr))}
      .cast-lead b {font-size:14px;padding:36px 7px 8px}
      .cast-voice {gap:6px}
      .cast-voice b {font-size:13px}
      .show-player {padding:10px}
      .show-player .section-head {justify-content:space-between}
      .show-player h2 {flex-basis:100%}
      .show-episode {flex-wrap:wrap;gap:6px}
    }
    @media(max-width:410px) {
      .show-actions button,.show-actions button.warm {font-size:13px;padding-inline:8px;min-height:40px}
      .show-actions button.warm svg,.show-manage svg {display:none}
      .show-actions .show-icon {min-width:36px}
      .cast-voice .art {width:25px;height:32px}
    }
    .anime-view.still :is(.art,.show-panels button,.show-panels span) {transition:none}

    .catalog-intro {display:flex;align-items:center;gap:clamp(17px,2.4vw,54px);padding:clamp(21px,2.1vw,42px) 0;border-bottom:1px solid #fbd7b32b}
    .catalog-intro .art {position:static;flex:none;width:clamp(85px,10vw,171px);aspect-ratio:.8;height:auto;object-position:50% 22%;border-radius:4px}
    .catalog-caption small {color:#ffb774;font-size:16px}
    .catalog-intro h1 {font-size:clamp(30px,3.3vw,62px);line-height:1.06;letter-spacing:-.045em;margin:0}
    .catalog-caption small+h1 {margin-top:7px}
    .catalog-links,.catalog-filter {display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px}
    .catalog-links {margin-top:15px}
    .catalog-links a {color:#f5d9c5;font-size:15px;min-height:32px;display:flex;align-items:center;border-bottom:2px solid transparent}
    .catalog-links a:hover,.catalog-links a[aria-current] {color:#ffbc85;border-color:#ff9d46}
    .catalog-filter {padding:20px 0}
    .catalog-filter input {width:min(300px,100%)}
    .catalog-filter select {width:auto}
    .catalog-filter span {margin-left:auto;font-variant-numeric:tabular-nums;color:#eecbb1}
    .post-buttons,.writing-head,.post-format,.post-controls {display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    .post-source {display:flex;flex-direction:column;gap:3px;margin:0 0 15px;color:#ffddc0;background:#ffbc7510;border-left:3px solid #ffac61;padding:12px 13px}
    .post-source blockquote {flex:auto;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;max-height:14dvh;overflow:auto;margin:0;font-size:15px;line-height:1.5}
    .post-source button {align-self:flex-end;padding:5px 0;font-size:14px;color:#ffb378;font-weight:600}
    .post-buttons {margin-top:12px}
    .post-buttons button,.post-format button,.read-tools .write-review,.post-login {font-weight:600;color:#ffbd84;border-radius:3px;background:#ffb26910;min-height:36px;padding:6px 13px;border:1px solid #ffb26938}
    .read-tools .post-primary,.read-tools .write-review {background:#ffa356;color:#271406;padding:10px 16px;min-height:40px}
    .read-tools .post-primary:hover,.read-tools .write-review:hover {background:#ffbf84;color:#241206}
    .writing-window {width:min(94vw,680px);max-width:none;max-height:94dvh;overflow:auto;background:radial-gradient(ellipse at 0 0,#432718,transparent 56%),#1b1511;color:#fff2e7;border:1px solid #ffc28e66;border-radius:5px;padding:clamp(15px,2vw,25px);box-shadow:0 22px 85px #060301a3}
    .writing-window::backdrop {background:#080503cf}
    .writing-head {align-items:flex-start;justify-content:space-between;flex-wrap:nowrap;margin-bottom:18px}
    .writing-head>div {min-width:0;overflow-wrap:anywhere}
    .writing-head small {color:#ffc68e;font-weight:600;font-size:14px}
    .writing-head h2 {margin:4px 0 0;font-size:clamp(21px,2vw,29px);line-height:1.16;letter-spacing:-.04em}
    .writing-head .quick-close {font-size:24px;height:36px;width:36px;border-radius:3px;background:#fff1}
    .post-format {margin-bottom:9px;gap:7px}
    .post-format button:first-child {font-weight:800}
    .post-format button:nth-child(2) {font-family:Georgia,serif;font-style:italic}
    .post-preview {margin-left:auto}
    .writing-window textarea,.post-copy {font:16px/1.55 "Segoe UI",sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;background:#110d0b;color:#fff7ee;border:1px solid #ffd3a945;border-radius:3px;display:block;padding:15px;width:100%;height:clamp(155px,31dvh,360px);overflow:auto;resize:vertical}
    .writing-window textarea:focus-visible {outline:2px solid #ffb572;outline-offset:2px}
    .post-copy blockquote {margin:0 0 12px;padding:8px 12px;border-left:3px solid #ffb774;color:#ffdbbc}
    .post-controls {justify-content:space-between;gap:14px;margin-top:15px}
    .post-controls small,.post-notice {color:#e1c9b6;font-size:14px}
    .post-notice {margin:12px 0 4px;overflow-wrap:anywhere}
    .post-notice.error {color:#ffb092}
    .post-notice a {display:inline-block;padding:6px}
    .review-window {width:min(96vw,950px)}
    .review-form {background:#1b1511;border:none;width:100%;height:65dvh;margin-top:10px;display:block}
    @media(max-width:480px) {
      .post-format button {padding:5px 9px;font-size:14px}
      .read-tools .post-primary,.read-tools .write-review {order:-1}
    }
    .read-poll {margin:20px 0 24px;padding:18px 23px;background:linear-gradient(110deg,#332116,#211a15 75%);border-left:2px solid #ffab60;border-radius:3px}
    .poll-head,.poll-foot,.poll-list {display:flex;align-items:center;gap:12px;flex-wrap:wrap}
    .poll-head {justify-content:space-between;color:#ffc28c;font-size:14px;font-weight:600}
    .profile-page .poll-head h2 {color:#fff5ed;font-size:21px;letter-spacing:-.025em}
    .poll-list {margin-top:16px;gap:8px}
    .poll-option,.poll-label {border:1px solid #fdddba38;background:#180f0970;padding:10px 14px;font-weight:550;overflow-wrap:anywhere;border-radius:3px;max-width:100%;text-align:left}
    .poll-option:before {content:'';width:12px;height:12px;border-radius:50%;box-shadow:inset 0 0 0 1px #ffe4c677;margin-right:9px;flex:none}
    .poll-option[aria-pressed=true],.poll-option:hover {background:#ffab5a1a;border-color:#ffb165;color:#ffd19d}
    .poll-option[aria-pressed=true]:before {background:#ffab55;box-shadow:0 0 10px #ffaa5577,inset 0 0 0 2px #2e1a0f;outline:1px solid #ffb165}
    .poll-foot {font-size:14px;color:#f3d7bd;margin-top:15px;gap:9px 20px}
    .poll-foot:has(>span:only-child:empty) {display:none}
    .poll-results,.poll-back {color:#ffc081;min-height:38px;font-weight:600}
    .poll-row {width:100%;display:grid;grid-template-columns: minmax(105px,26%) 1fr 60px 68px;gap:14px;align-items:center;font-variant-numeric:tabular-nums}
    .poll-row b,.poll-row small {text-align:right;color:#ffd399}
    .poll-row small {font-size:14px;color:#ddcbbb}
    .poll-meter {background:#fff1;height:6px;border-radius:1px}
    .poll-meter i {display:block;height:100%;background:linear-gradient(90deg,#ea7837,#ffc275);transform-origin:left;border-radius:inherit}
    #app:not(.still) .poll-meter i {animation:poll-fill .55s var(--ease) backwards}
    @keyframes poll-fill {from {transform:scaleX(0)}}
    @media(max-width:640px){
      .read-poll {padding:14px}
      .poll-row {grid-template-columns:1fr auto auto;gap:4px 14px}
      .poll-meter {grid-area:2/1/3/-1;height:4px}
      .poll-list {gap:11px}
    }
    #find-anime,.finder-jump,.finder-retry,.finder-reset {color:#ffbd81;font-weight:600;font-size:14px;white-space:nowrap}
    #find-anime {padding:9px 0}
    .finder-jump {grid-column:1/-1;display:flex;align-items:center;min-height:34px}
    .instant-results {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 14px}
    .instant-results .quick-match {font-size:14px;gap:10px;padding:8px 0}
    .instant-results .quick-match .art {width:53px;height:75px;flex:none;object-fit:cover}
    .quick-match b {display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .quick-match small {display:block;color:#ffce92;font-size:13px;font-weight:500;margin-top:5px}
    .finder {padding-top:clamp(22px,3vw,52px)}
    .finder h1 {font-size:clamp(34px,3vw,49px);letter-spacing:-.045em;margin:0 0 22px;line-height:1.1}
    .finder-tools,.finder-line,.finder-choices,.finder-counts {display:flex;align-items:center;gap:12px;flex-wrap:wrap}
    .finder-tools {gap:14px 20px}
    .finder-line {flex:1 1 390px;flex-wrap:nowrap;background:#120f0dcc;border:1px solid #edc5a343;padding:5px 5px 5px 17px;border-radius:4px}
    .finder-line:focus-within {border-color:#ffa14f;box-shadow:0 0 0 2px #ff984c22}
    .finder-line svg {color:#ffbb7f}
    #anime-query {padding:5px 0;background:none;border:none;outline:0;min-width:0;width:100%;font-size:18px}
    .finder-line .warm {min-height:42px;padding:9px 22px}
    .finder-choices {gap:8px;flex-wrap:nowrap;min-width:0}
    @media(min-width:731px) and (max-width:1180px){.finder-line {flex-basis:100%}.finder-choices {width:100%}.finder-choices select {flex:1;max-width:none!important}}
    .finder-choices select {width:142px;max-width:155px;min-height:46px;font-size:15px;padding:8px 11px}
    .finder-choices select.chosen {border-color:#ffad66;color:#ffc58a}
    .finder-reset {padding:10px}
    .finder-counts {min-height:63px;font-size:15px;font-weight:600;color:#eed4be;font-variant-numeric:tabular-nums}
    .finder-grid[aria-busy=true]:empty {min-height:2px;background:#fff1}
    #app:not(.still) .finder-grid[aria-busy=true]:empty:before {content:"";height:2px;grid-column:1/-1;background:linear-gradient(90deg,transparent,#ffa14f,transparent) 0 0/40% 100% no-repeat;animation:finder-line 1.15s infinite ease-in-out}
    #app:not(.still) :is(.finder-grid .quick-card,.quick-match) {animation:quick-lift .24s var(--delay,0s) var(--ease) backwards}
    @keyframes finder-line {from {background-position:-70% 0}to {background-position:170% 0}}
    @media(max-width:730px){
      .finder-choices {display:grid;width:100%;grid-template-columns:1fr 1fr}
      .finder-choices select {width:100%;min-width:0;max-width:none}
      .finder-reset {position:absolute;right:var(--gutter);top:24px}
      .finder {position:relative}
      .finder h1 {font-size:30px;margin-right:76px}
      .finder-line {padding-left:12px;gap:7px}
      .finder-line .warm {padding-inline:13px}
      #anime-query {font-size:16px}
    }
    @media(max-width:540px){.instant-results {grid-template-columns:1fr}.finder-counts {min-height:52px}}
    /* Customize: two illustrated selectors share one compact control column. */
    :is(.portal-prefs,#settings) {
      --divider:color-mix(in srgb,currentColor 12%,transparent);
      --tint:color-mix(in srgb,currentColor 5%,transparent);
      --pick:var(--look-accent,#ffa14f);--detail:var(--look-muted,#dec4ad);
      scrollbar-width:thin;scroll-padding-block:58px 12px;overscroll-behavior:contain
    }
    #app .portal-prefs {width:min(418px,calc(100vw - 24px));padding:0 18px 12px;line-height:1.35;letter-spacing:normal}
    .portal-prefs>.section-head {position:sticky;top:0;background:var(--look-panel);z-index:4;margin:0 -3px;padding:9px 2px 7px;flex-wrap:nowrap}
    .portal-prefs #prefs-close {height:32px;width:32px}
    .portal-prefs #prefs-close:hover,.order-line button:enabled:hover {background:var(--tint);color:var(--look-link)}
    #settings {width:min(390px,92vw);padding:16px;max-height:min(76dvh,calc(100dvh - 145px))}
    .custom-tools {display:grid;gap:10px;min-width:0;text-align:left;font-size:14px}
    .custom-themes {display:grid;grid-template-columns:1fr 1.13fr;gap:7px}
    .custom-themes :is(.theme-open,.ws-open) {margin:0;min-height:40px;justify-content:center;padding:5px 6px;gap:8px;font-size:13px;line-height:1.25;background:var(--tint);border:1px solid var(--divider);border-radius:4px}
    .custom-themes .theme-open:before {width:12px;height:12px;flex:none;box-shadow:4px -3px var(--look-link),8px -6px var(--look-score);margin:4px 6px 0 0}
    .custom-themes .ws-open svg {width:17px;height:17px;color:var(--look-link)}
    .custom-themes button:hover,.custom-tools summary:hover,.sky-grid button:hover {background:color-mix(in srgb,var(--pick) 10%,transparent)}
    .custom-tools :is(.sky-row,.intro-options) {display:grid;align-items:start;grid-template-columns:minmax(0,1fr) 74px;gap:0;margin:0}
    .sky-picker {grid-row:1;grid-column:1/-1;min-width:0}
    .custom-tools details>summary {cursor:pointer;display:flex;gap:11px;align-items:center;margin-right:79px;min-height:48px;list-style:none;line-height:1.25;border-radius:3px;padding-right:5px;scroll-margin-top:5px}
    .custom-tools summary::-webkit-details-marker {display:none}
    .custom-tools summary:after {content:"";width:7px;height:7px;border-right:1.6px solid;border-bottom:1.6px solid;transform:rotate(45deg);flex:none;margin-left:auto;margin-right:4px}
    .custom-tools details[open]>summary:after {transform:rotate(225deg)}
    .custom-tools summary:focus-visible {outline:2px solid var(--look-link);outline-offset:2px}
    .custom-tools summary small {font-size:12px;color:var(--detail);opacity:1;display:block;font-weight:500}
    .custom-tools summary b {font-size:15px;font-weight:650;color:inherit;display:block;margin-top:2px;overflow-wrap:anywhere}
    .custom-tools :is(.sky-sample,.intro-still) {width:78px;height:45px;flex:none;overflow:hidden;display:grid;place-items:center;border-radius:3px;background:#100e0d;color:var(--look-runes)}
    .sky-sample svg,.intro-still canvas {display:block;width:100%;height:100%}
    .intro-still:empty:before {content:"▷";font-size:20px}
    .custom-tools .sky-switch {grid-row:1;grid-column:2;display:flex;align-items:center;justify-content:flex-end;min-height:48px;cursor:pointer;position:relative}
    .custom-tools .intro-preview {min-width:0;margin:6px 0 0;width:100%;height:36px;min-height:36px;color:var(--look-link);background:var(--tint);border:1px solid var(--divider);font-size:12px;padding:0 4px}
    .custom-tools .intro-preview:hover {border-color:var(--look-link)}
    .custom-tools .intro-options>small {font-size:11.5px;color:var(--detail);margin:1px 0 0 89px}
    .sky-modes {display:flex;gap:3px;padding:3px;margin-top:9px;background:var(--tint);border-radius:4px}
    .sky-modes button {flex:1;gap:6px;min-height:32px;font-size:13px;font-weight:600;border-radius:3px;color:var(--detail)}
    .sky-modes button[aria-pressed=true] {color:var(--look-link);background:color-mix(in srgb,var(--pick) 15%,transparent)}
    .sky-info {display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:5px;color:var(--detail);font-size:12px}
    .sky-info span {margin-right:auto}
    .sky-grid[data-multi] button[aria-pressed=true]:not([data-playing]) {border-color:color-mix(in srgb,var(--pick) 42%,transparent);background:color-mix(in srgb,var(--pick) 6%,transparent)}
    .sky-grid[data-multi] button[aria-pressed=true]:not([data-playing]):after {background:var(--look-panel);color:var(--pick)}
    .sky-info button {min-height:28px;color:var(--look-link);font-size:12px;flex:none;padding-inline:6px}
    .sky-info button:disabled {opacity:.55}
    .sky-grid button[data-playing] .sky-sample {outline:1px solid var(--pick);outline-offset:-1px}
    .sky-grid button[data-playing]:before {content:"";position:absolute;left:10px;top:10px;width:7px;height:7px;background:var(--pick);border-radius:50%}
    .sky-info[hidden] {display:none}
    .sky-grid {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding:9px 0 4px}
    .sky-grid button {position:relative;display:flex;flex-direction:column;justify-content:flex-start;gap:4px;font-size:12px;font-weight:550;border:1px solid var(--divider);border-radius:3px;padding:4px;line-height:1.25;overflow-wrap:anywhere}
    .sky-grid .sky-sample {width:100%;height:39px}
    .sky-grid button[aria-pressed=true],.custom-tools .intro-grid button[aria-pressed=true] {border-color:var(--pick);background:color-mix(in srgb,var(--pick) 14%,transparent)}
    .sky-grid button[aria-pressed=true]:after {content:"✓";background:var(--pick);color:var(--look-on);position:absolute;right:4px;top:4px;width:17px;line-height:17px;font-weight:800}
    .portal-prefs .pref-row {margin:0;gap:8px;min-height:34px;font-size:13.5px}
    .portal-prefs .pref-row>span {font-weight:500;min-width:0;flex:1}
    .portal-prefs label.pref-row {cursor:pointer;flex-wrap:nowrap}
    .portal-prefs .pref-row:has(.pref-choices) {padding-top:9px}
    .portal-prefs .custom-tools+.pref-row,.portal-prefs .pref-sub,.portal-prefs .pref-row:has(#reset-portal) {border-top:1px solid var(--divider);margin-top:12px;padding-top:10px}
    .portal-prefs .pref-choices {background:color-mix(in srgb,var(--look-text) 7%,transparent);padding:3px;gap:1px;border-radius:4px}
    .portal-prefs .pref-choices button {min-height:28px;font-size:12px;padding:4px 10px;background:none;border-radius:2px}
    .portal-prefs .pref-choices button[aria-pressed=true] {background:var(--pick);color:var(--look-on);font-weight:650}
    .portal-prefs :is(.pref-row b,.pref-sub) {font-size:15px;letter-spacing:normal;font-weight:650;margin:0}
    .portal-prefs #reset-portal {color:var(--look-link);font-size:12px;padding:0;min-height:26px}
    .portal-prefs .order-list {margin-top:3px}
    .portal-prefs .order-line {border:0;gap:3px;font-size:13.5px}
    .portal-prefs .order-line label {min-height:35px;font-weight:500;gap:10px;font-size:inherit}
    .portal-prefs .order-line label:has(input:not(:checked)) span {color:var(--detail)}
    .portal-prefs .order-line button {width:34px;height:32px;margin:0;background:none}
    .portal-prefs .order-line button svg {width:16px;height:16px}
    .portal-prefs .order-line input[type=checkbox] {accent-color:var(--pick);width:15px;height:15px}
    #app :is(.pref-row,.sky-switch) input[type=checkbox] {
      appearance:none;cursor:pointer;flex:none;width:34px;height:20px;padding:2px;margin:0;display:block;
      border:1px solid color-mix(in srgb,currentColor 34%,transparent);border-radius:12px;background:var(--tint)
    }
    #app :is(.pref-row,.sky-switch) input[type=checkbox]:before {content:"";display:block;width:14px;height:14px;border-radius:50%;background:currentColor}
    #app :is(.pref-row,.sky-switch) input[type=checkbox]:checked {background:var(--pick);border-color:var(--pick)}
    #app :is(.pref-row,.sky-switch) input[type=checkbox]:checked:before {transform:translateX(14px);background:var(--look-on)}
    @media(prefers-reduced-motion:no-preference){.portal-prefs input:before,.sky-switch input:before {transition:transform .16s ease-out}}
    .portal-prefs .pref-row:has(select) {margin-top:6px}
    .portal-prefs .pref-row select {width:46%;padding:5px 8px;min-height:33px;font-size:13px}
    .portal-prefs .pref-alert:empty {display:none}
    .portal-prefs .pref-version {margin:12px 0 0;padding-top:10px;border-top:1px solid var(--divider);display:flex;align-items:center;justify-content:space-between;gap:7px;flex-wrap:wrap;font-size:11px;color:var(--detail)}
    .pref-version .mpg-feedback {margin:0;font-size:12px;min-height:30px;padding:4px 7px}
    @media(max-width:450px){
      #app .portal-prefs,#settings {padding-inline:12px}
      .custom-tools :is(.sky-sample,.intro-still):not(.sky-grid *) {width:51px;height:34px}
      .custom-tools details>summary {gap:7px;margin-right:65px;min-height:46px}
      .custom-tools :is(.sky-row,.intro-options) {grid-template-columns:minmax(0,1fr) 62px}
      .custom-tools summary b {font-size:13px}
      .custom-tools .intro-options>small {margin-left:58px}
      .custom-themes :is(.theme-open,.ws-open) {font-size:12px;gap:5px}
      .portal-prefs .pref-choices button {padding-inline:7px}
      .portal-prefs .pref-version {justify-content:center}
      .portal-prefs .order-line label,.portal-prefs .pref-row {min-height:40px}
      .portal-prefs .order-line button {width:36px;height:36px}
      .sky-grid button {font-size:11px}
    }
    .sky-grid button.sky-tune {grid-column:span 2;justify-content:center;color:var(--look-link);font-weight:600;font-size:13px}
    .sky-tune svg {width:19px;height:19px}
    #app[data-styled] :is(.portal-prefs,#settings) {backdrop-filter:blur(max(12px,var(--ws-frost)))}
    .custom-tools .sky-switch input:focus-visible {outline-offset:2px}
    @media(forced-colors:active) {
      #app :is(.pref-row,.sky-switch) input[type=checkbox] {appearance:auto}
      #app :is(.pref-row,.sky-switch) input[type=checkbox]:before {display:none}
    }

    .theme-open,.ws-open {width:100%;display:flex;gap:12px;justify-content:flex-start;padding:11px 14px;background:#fff1;border:1px solid #fff2;min-height:44px;border-radius:4px;font-weight:650;margin:8px 0}
    .theme-open:before {content:"";height:14px;width:14px;background:var(--look-accent);box-shadow:5px -3px var(--look-link),10px -6px var(--look-score);border:1px solid #141210;border-radius:2px;margin-right:7px}
    .theme-open:hover,.ws-open:hover {background:#ffffff1a}
    .theme-editor {padding:0;border:1px solid #f4cdab46;border-radius:5px;background:#1c1714;color:#fff3e9;width:min(600px,94vw);max-width:none;max-height:92dvh;color-scheme:dark;font-size:15px}
    .theme-editor[open] {display:flex;flex-direction:column}
    .theme-editor::backdrop {background:#07040377}
    .theme-head,.theme-foot,.theme-palettes,.theme-sample,.theme-swatches label {display:flex;align-items:center;gap:10px}
    .theme-head,.theme-foot {padding:13px 20px;justify-content:space-between;flex:none}
    .theme-head {border-bottom:1px solid #fff2}
    .theme-head h2 {font-size:23px;margin:0;letter-spacing:-.03em}
    .theme-head .theme-close {height:40px;width:40px;font-size:26px}
    .theme-body {padding:18px 22px 6px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
    .theme-library {margin-top:12px;font-size:14px}
    .theme-library summary {cursor:pointer;color:#ffbd81;font-weight:600;padding:6px 0}
    .theme-row {display:flex;align-items:center;gap:8px;margin-top:6px}
    .theme-row input {min-width:0;flex:1;background:#100e0d;border:1px solid #fff3;border-radius:3px;padding:9px;color:#fff;font:inherit}
    .theme-row input.theme-code {font:13px/18px monospace}
    .theme-row button {min-height:38px;background:#ffffff0c;border:1px solid #fff2;border-radius:3px;padding:6px 12px}
    .theme-editor button:disabled {opacity:.55;cursor:default}
    .theme-row button:enabled:hover {border-color:#ffbd81;background:#ffbd8114}
    .theme-row .theme-load {flex:1;min-width:0;display:flex;align-items:center;gap:2px;justify-content:flex-start}
    .theme-load i {flex:none;width:12px;height:16px;border:1px solid #fff2}
    .theme-load span {margin-left:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .theme-feedback:not(:empty) {display:block;margin-top:8px;color:#ffcf9d}
    .theme-list {max-height:138px;overflow:auto}
    .theme-row .theme-delete {font-size:20px;width:38px}
    .theme-palettes {flex-wrap:wrap;gap:7px}
    .theme-palettes button {background:#ffffff09;border:1px solid #fff2;border-radius:3px;padding:8px 11px;gap:7px}
    .theme-palettes button:before {content:"";width:10px;height:10px;background:var(--preset);border-radius:2px;box-shadow:0 0 6px color-mix(in srgb,var(--preset) 25%,transparent)}
    .theme-palettes [aria-pressed=true] {border-color:var(--preset);box-shadow:inset 0 -2px var(--preset)}
    .theme-palettes [aria-pressed=true]:before {clip-path:polygon(0 51%,16% 35%,40% 56%,85% 6%,100% 22%,41% 93%)}
    .theme-palettes button:hover,.theme-swatches label:hover {background:#fff1}
    .theme-sample {padding:15px 13px;margin:16px 0;flex-wrap:wrap;border-left:2px solid var(--look-line);border-radius:3px;background:radial-gradient(ellipse at 0 0,var(--look-glow),transparent 85%),var(--look-bg);color:var(--look-title)}
    .theme-sample strong {font-size:21px;letter-spacing:-.025em}
    .theme-sample span {color:var(--look-score)}
    .theme-sample small {color:var(--look-muted)}
    .theme-sample b {margin-left:auto;background:var(--look-accent);color:var(--look-on);padding:7px 13px;border-radius:3px}
    .theme-swatches {display:grid;grid-template-columns:1fr 1fr;gap:2px 18px}
    .theme-swatches label {border-bottom:1px solid #fff1;min-width:0;cursor:pointer;min-height:42px;font-size:14px;overflow-wrap:anywhere}
    .theme-editor .theme-swatches input[type=color] {appearance:none;flex:none;width:36px;height:32px;padding:2px;border:1px solid #fff3;background:none;cursor:pointer;border-radius:3px}
    .theme-editor input::-webkit-color-swatch-wrapper {padding:0}
    .theme-editor input::-webkit-color-swatch {border:none}
    .theme-label {display:block;margin:17px 0 7px;font-weight:600}
    #theme-font {display:block;color:#fff;background:#0e0c0a;border:1px solid #fff3;width:100%;padding:10px;font:inherit;border-radius:3px}
    .theme-body>small {display:block;margin-top:7px;line-height:1.4;color:#d8c7ba}
    .theme-foot {border-top:1px solid #fff2}
    .theme-foot button {min-height:41px;font-weight:600}
    .theme-apply {background:var(--look-accent);color:var(--look-on);border-radius:3px;padding:9px 26px}
    .theme-status {color:#ffd099;font-size:14px;margin:7px 0}
    @media(max-width:500px){.theme-body,.theme-head,.theme-foot {padding:11px 13px}.theme-swatches {gap:0 8px}.theme-swatches label {font-size:13px;gap:6px}.theme-sample small {display:none}.theme-palettes button {font-size:13px;padding:7px 6px}.theme-sample {gap:6px}.theme-sample b {padding:6px}}
    /* Workshop stays readable even while a low-contrast palette is being tried. */
    #app .theme-editor,#app .theme-editor *:not(.theme-sample *) {font-family:"Segoe UI",Arial,sans-serif!important;letter-spacing:normal}
    #app .theme-editor :is(input,select,button,small,h2,label,.ws-note) {color:#f7ebe2}
    #app .theme-editor h2 {font-size:22px}
    .theme-editor .theme-status {padding:0 20px;margin:4px 0}
    .theme-editor .theme-status:empty {display:none}
    .theme-editor.browsing {width:min(1190px,96vw);background:#171412}
    .theme-editor.browsing :is(.theme-body,.theme-foot,.theme-status),.theme-editor:not(.browsing) .workshop {display:none}
    .workshop {overflow:auto;padding:18px 21px 28px;scrollbar-width:thin;overscroll-behavior:contain}
    .ws-bar,.ws-meta,.ws-tools,.ws-filters,.ws-dock,.craft-tools {display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .theme-editor :is(.ws-filters select,.ws-filters input,.craft-field select,.craft-wide input) {min-width:0;height:38px;background:#0f0e0c;border:1px solid #514843;padding:6px 9px;border-radius:3px;font-size:14px}
    .ws-filters {margin:14px 0 0}
    .ws-filters input {flex:1 1 176px}
    .ws-filters select {flex:1 0 auto}
    .ws-filters input::placeholder {color:#c3b8af}
    .ws-note:not(:empty) {display:block;padding-top:12px}
    .ws-shelf {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,322px),1fr));gap:26px 18px;margin-top:18px}
    .ws-item {min-width:0;max-width:570px}
    .ws-item .ws-picture {position:relative;display:block;width:100%;height:auto;aspect-ratio:2.14;isolation:isolate;overflow:hidden;border-radius:4px;box-shadow:0 0 0 1px #fff2;text-align:left}
    .ws-picture:after {content:"";position:absolute;inset:0;background:linear-gradient(15deg,#060508ed 3%,#09060988 44%,transparent 78%);z-index:-1}
    #app .theme-editor .ws-picture strong {position:absolute;bottom:31px;left:17px;right:14px;color:inherit;font-family:var(--poster-font,Georgia)!important;font-size:clamp(20px,2.1vw,30px);line-height:1.06;text-shadow:0 1px 6px #000;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
    .ws-picture .atelier-art {opacity:.92;z-index:-2}
    #app:not(.still) .ws-picture .atelier-art {transition:transform .65s var(--ease)}
    #app:not(.still) .ws-picture:is(:hover,:focus-visible) .atelier-art {transform:scale(1.12) translateX(-2%)}
    .ws-strip {position:absolute;bottom:15px;left:18px;display:flex;gap:3px}
    .ws-strip i {width:22px;height:5px}
    .ws-meta {margin:5px 0;gap:7px;min-height:32px}
    .ws-meta small,.ws-meta button:first-child {overflow:hidden;white-space:nowrap;text-overflow:ellipsis;max-width:43%;font-size:13px}
    #app .ws-meta small {color:#cfbfae}
    .ws-meta .ws-like {margin-left:auto;padding:4px 6px;font-size:19px}
    #app .ws-meta .ws-like[aria-pressed=true] {color:#ff815b}
    .ws-tools {gap:5px}
    .ws-tools button {flex:auto;font-size:14px}
    :is(.ws-tools,.ws-bar,.ws-dock,.craft-tools,.ws-filters) button {background:#ffffff09;border:1px solid #ffffff27;border-radius:3px;padding:7px 10px;min-height:36px}
    #app :is(button.ws-use,.craft-launch,.theme-editor .theme-apply) {background:#ffab64;color:#261406;font-weight:650}
    #app :is(.ws-tools,.ws-bar,.ws-dock,.craft-tools,.ws-filters) button:hover {box-shadow:inset 0 0 0 1px #ffb56b}
    #app .ws-tools button[aria-pressed=true] {color:#ffc58b}
    .ws-dock {position:fixed;z-index:2147483646;bottom:18px;right:18px;max-width:calc(100vw - 36px);padding:9px 12px;background:#181412f5;color:white;border:1px solid #ffbf8c80;box-shadow:0 10px 48px #0009;border-radius:5px}
    .ws-dock strong {max-width:240px;overflow-wrap:anywhere}
    #app[data-picking] :is(.tile,.cover-face,.rating-tag,.rating,button,h1,h2,b,.panel):not(.ws-dock *):hover {outline:2px solid #ffac62;cursor:crosshair}
    .craft-tools {margin-bottom:14px}
    .craft-group {border-top:1px solid #fff2;padding:1px 0}
    .craft-group summary {font-weight:600;padding:10px 0;cursor:pointer}
    .craft-group[open] summary {color:#ffbd81}
    .craft-field {display:flex;align-items:center;gap:8px;margin:6px 0 9px;font-size:14px}
    .craft-field span {width:38%;overflow-wrap:anywhere}
    .craft-field input,.craft-field select {flex:1;min-width:0;accent-color:#ffac62}
    .craft-field input[type=color] {height:34px}
    .craft-field output {width:32px;text-align:right;font-variant-numeric:tabular-nums}
    .theme-editor [aria-invalid=true] {outline:2px solid #ff8d6d}
    .theme-editor :focus-visible,.ws-dock :focus-visible {outline:2px solid #ffd6a8;outline-offset:1px}
    @media(max-width:600px) {
      .workshop {padding:10px}.ws-shelf {gap:17px}.ws-tools button,.ws-filters select,.ws-bar button,.craft-tools button {font-size:13px;padding:6px}
      .ws-filters select {flex:1 1 42%}
      .theme-foot {gap:5px;flex-wrap:wrap}
      .theme-foot button {padding:6px;font-size:13px}
      .theme-editor .theme-head h2 {font-size:18px}
      .craft-field {font-size:13px}
    }
    .atelier-art,.weather {position:absolute;inset:0;overflow:hidden;pointer-events:none}
    #app[data-styled] .ambient {background:linear-gradient(var(--ws-angle),var(--look-glow),var(--look-bg) 74%)}
    #app[data-styled] .ambient:before,#app[data-styled] .ambient:after {display:none}
    .ambient .atelier-art {opacity:calc(1 - var(--ws-shade));filter:blur(var(--ws-blur));background:var(--ws-image) center 33%/cover no-repeat}
    .ambient .atelier-art svg {opacity:.52}
    [data-scene=eclipse] .atelier-art {background-color:#4b0b16;box-shadow:inset 40px -40px 140px #0c0509}
    [data-scene=manga] .atelier-art {background-image:radial-gradient(#fff5 1px,transparent 1px);background-size:5px 5px}
    [data-scene=grimoire] .atelier-art {background-image:repeating-linear-gradient(0deg,#ffefbd12 0 1px,transparent 1px 9px)}
    #app[data-scene=manga] .ambient svg {opacity:.18}
    .weather {opacity:var(--ws-light);color:var(--look-runes)}
    .night-field {position:absolute;inset:0;display:block;width:100%;height:100%}
    #app:has(~ .intro-screen) .weather:has(.night-field) {display:none}
    .weather i {position:absolute;width:var(--sz);height:var(--sz);top:0;background:currentColor;border-radius:50%;animation:ws-fall calc(var(--fall) * var(--ws-speed)) linear var(--phase) infinite;opacity:.66}
    #app[data-sky-off] .weather {display:none}
    [data-air=embers] .weather i {animation-direction:reverse;box-shadow:0 0 9px 1px #ff7012;scale:.65 1.4}
    [data-air=petals] .weather i {width:12px;height:8px;background:#ffb9d4;border-radius:100% 5% 80% 4%}
    [data-air=rain] .weather i {height:66px;width:1px;background:linear-gradient(transparent,currentColor);animation:ws-rain calc(var(--fall) * var(--ws-speed) * .24) linear var(--phase) infinite}
    [data-air=snow] .weather i {box-shadow:0 0 7px white}
    [data-air=ink] .weather i {width:2px;height:49px;border-radius:0}
    [data-air=bubbles] .weather i {background:none;border:1px solid currentColor;box-shadow:inset 2px 2px 2px #cfffff91;width:calc(var(--sz)*2);height:calc(var(--sz)*2);animation-direction:reverse}
    .wisp {position:absolute;pointer-events:none;opacity:.58;scale:var(--size);animation:ws-rise calc(var(--fall)*var(--ws-speed)) linear var(--phase) infinite}
    .wisp svg {width:100%;height:100%;display:block;overflow:visible}
    [data-air=lanterns] .wisp {width:28px;height:48px;translate:-50% 0}
    [data-air=lanterns] .wisp:before {content:"";position:absolute;inset:-26px -29px -10px;opacity:.32;background:radial-gradient(ellipse closest-side,currentColor,transparent)}
    [data-air=lanterns] .wisp svg {transform-origin:50% 10%;animation:ws-rock calc(4.6s*var(--ws-speed)) ease-in-out var(--phase) alternate infinite}
    [data-air=butterflies] .wisp {width:32px;height:26px;animation:ws-float calc(var(--fall)*.68*var(--ws-speed)) ease-in-out var(--phase) alternate infinite}
    [data-air=butterflies] .wisp b {position:absolute;inset:0 50% 0 0;clip-path:polygon(0 0,63% 18%,100% 58%,83% 80%,61% 100%,28% 87%,47% 60%,13% 49%);background:linear-gradient(38deg,transparent,currentColor 45%,transparent 46%,currentColor 49%,currentColor 87%,transparent);transform-origin:100% 60%;animation:ws-fold calc(1.85s*var(--ws-speed)) ease-in-out var(--phase) infinite}
    [data-air=butterflies] .wisp b+b {scale:-1 1}
    [data-air=butterflies] .wisp:after {content:"";position:absolute;top:61%;left:48%;width:2px;height:2px;border-radius:50%;background:currentColor;box-shadow:0 0 10px 2px currentColor,-8px 18px 1px currentColor,2px 29px 2px currentColor}
    @keyframes ws-rise {0%{transform:translate(0,105vh);opacity:0}15%,78%{opacity:.66}50%{transform:translate(calc(var(--turn)*var(--ws-travel)),46vh)}100%{transform:translate(0,-9vh);opacity:0}}
    @keyframes ws-rock {from{transform:rotate(-8deg)}to{transform:rotate(8deg)}}
    @keyframes ws-fold {0%,100%{transform:scaleX(.96)}42%{transform:scaleX(.29)}63%{transform:scaleX(.76)}78%{transform:scaleX(.58)}}
    @keyframes ws-float {0%{opacity:.07;transform:translate(0,7vh) rotate(19deg)}30%{opacity:.64;transform:translate(calc(var(--turn)*var(--ws-travel)),-2vh) rotate(-32deg)}67%{opacity:.45;transform:translate(calc(var(--turn)*var(--ws-travel)*-.5),-6vh) rotate(11deg)}100%{opacity:.13;transform:translate(0,-12vh) rotate(-24deg)}}
    @keyframes ws-fall {0%{transform:translate(0,-8vh)} 48%{transform:translate(var(--ws-travel),48vh) rotate(170deg)}100%{transform:translate(0,105vh) rotate(390deg)}}
    @keyframes ws-rain {from{transform:translate(0,-12vh) rotate(14deg)}to{transform:translate(-27vh,110vh) rotate(14deg)}}
    #app[data-styled] :is(.frame,.poster,.cover-face,.slide,.show-key) {border-radius:var(--ws-radius)}
    #app[data-styled] :is(.frame,.cover-face,.slide,.show-key) {box-shadow:0 5px var(--ws-depth) #0008;outline:var(--ws-border) solid var(--look-line);outline-offset:calc(-1 * var(--ws-border))}
    #app[data-styled] :is(.grid,.catalog-grid,.home-strip) {gap:var(--ws-gap)}
    @media(min-width:800px) {
      #app[data-styled] :is(.grid,.catalog-grid) {grid-template-columns:repeat(auto-fill,minmax(min(100%,var(--ws-size)),1fr))}
      #app[data-styled] .home-strip .shelf-link {flex-basis:var(--ws-size)}
    }
    #app[data-cut=etched] :is(.frame,.cover-face) {outline-style:double;outline-offset:-7px}
    #app[data-cut=petal] :is(.frame,.cover-face) {border-radius:var(--ws-radius) 3px 36px 3px}
    #app[data-cut=notch] :is(.frame,.cover-face) {clip-path:polygon(18px 0,100% 0,100% calc(100% - 20px),calc(100% - 20px) 100%,0 100%,0 18px)}
    #app[data-cut=ice] :is(.frame,.cover-face) {clip-path:polygon(0 12px,12px 0,calc(100% - 12px) 0,100% 12px,100% calc(100% - 12px),calc(100% - 12px) 100%,12px 100%,0 calc(100% - 12px))}
    #app[data-cut=arch] :is(.frame,.cover-face) {border-radius:32% 32% var(--ws-radius) var(--ws-radius) / 11% 11% var(--ws-radius) var(--ws-radius)}
    #app[data-cut=book] :is(.frame,.cover-face) {border-left:9px double var(--look-line);outline-style:double}
    #app[data-cut=panel] :is(.frame,.cover-face) {box-shadow:4px 4px #eee;outline-offset:-5px}
    #app[data-cut=porthole] :is(.frame,.cover-face) {border-radius:var(--ws-radius) var(--ws-radius) 45% 45% / var(--ws-radius) var(--ws-radius) 12% 12%}
    [data-finish=silver] :is(.frame,.cover-face,.slide,.show-key) img {filter:grayscale(1) contrast(1.23)}
    [data-finish=sepia] :is(.frame,.cover-face,.slide,.show-key) img {filter:sepia(.53) contrast(1.07)}
    [data-finish=vivid] :is(.frame,.cover-face,.slide,.show-key) img {filter:saturate(1.38)}
    #app[data-styled] :is(.frame,.cover-face):hover img {filter:none}
    [data-hover=flame] {--ws-shine:radial-gradient(ellipse at 25% 105%,#ffd356ad,transparent 49%),radial-gradient(ellipse at 76% 105%,#f42c08b0,transparent 55%)}
    [data-hover=holo] {--ws-shine:repeating-linear-gradient(0deg,#34fbff33 0 2px,transparent 2px 5px),linear-gradient(120deg,#fc007b77,transparent,#55faff99)}
    [data-hover=shine] {--ws-shine:linear-gradient(139deg,transparent 29%,#fff4d5b8 40%,#ff9ba633 52%,transparent 63%)}
    [data-hover=spark] {--ws-shine:repeating-conic-gradient(at 0 0,#ffdedc 1deg,transparent 2deg 14deg)}
    [data-hover=ink] {--ws-shine:repeating-radial-gradient(ellipse at bottom left,#0906089e 0 4px,transparent 8px 27px)}
    [data-hover=reflection] {--ws-shine:repeating-radial-gradient(ellipse 62% 12% at bottom,#a0fff78c,transparent 19%,transparent 36%)}
    #app:not(.still):not([data-hover=off]):not([data-hover=glass]) :is(.active .frame,.shelf-link:hover .cover-face,.shelf-link:focus-visible .cover-face):after {background:var(--ws-shine);background-size:160% 160%;animation:ws-sweep calc(.98s * var(--ws-speed)) ease-out both}
    @keyframes ws-sweep {0%{background-position:100% 100%;opacity:0}40%{opacity:var(--ws-light)}100%{background-position:0 0;opacity:0}}
    #app[data-styled]:not([data-rim=gilded]) :is(.gilded,.is-favorite .cover-face,.saved-show) {outline:3px var(--ws-rim,solid) var(--look-heart);outline-offset:-4px;box-shadow:0 0 15px var(--look-heart)}
    #app[data-rim=double] {--ws-rim:double}
    #app[data-rim=dashed] {--ws-rim:dashed}
    #app[data-styled]:not([data-rim=gilded]) .gilded :is(.rim,.filigree) {display:none}
    #app[data-rim=prism] :is(.gilded,.is-favorite .cover-face) {box-shadow:3px 2px var(--look-heart),-3px -2px var(--look-accent)}
    .ws-reveal {position:absolute;z-index:5;inset:0;pointer-events:none;background:radial-gradient(circle,transparent 12%,var(--look-heart),transparent 62%);animation:ws-bloom calc(.95s * var(--ws-speed)) ease-out both}
    [data-summon=scan] .ws-reveal {background:linear-gradient(transparent 36%,var(--look-heart),transparent 64%);animation-name:ws-scan}
    [data-summon=wave] .ws-reveal {background:repeating-radial-gradient(circle,transparent 0 19%,var(--look-heart) 21%,transparent 23%)}
    @keyframes ws-bloom {from{transform:scale(.02)}to{transform:scale(2);opacity:0}}
    @keyframes ws-scan {from{transform:translateY(-90%)}to{transform:translateY(90%);opacity:0}}
    #app[data-styled] :is(.profile-head,header,.panel,.portal-prefs,.portal-search,.quick-view,.tools,nav) {background:color-mix(in srgb,var(--look-panel) var(--ws-panels),transparent)!important;backdrop-filter:blur(var(--ws-frost))}
    #app[data-buttons=outline] :is(.tab,.profile-head button,.profile-tabs button) {border:1px solid var(--look-line)}
    #app[data-buttons=solid] :is(.tab,.profile-head button,.profile-tabs button) {background:var(--look-field);color:var(--look-title)}
    #app[data-buttons=square] :is(button,.tools,nav,select,input):not(.theme-editor *) {border-radius:0}
    #app[data-styled] {font-size:var(--ws-scale)}
    #app[data-body-face]:not([data-font]) :is(p,small,.sub,.read-copy,.tab,.profile-head,button,input,select,.info):not(.theme-editor *) {font-family:var(--ws-body)}
    #app[data-styled] :is(h1,h2,h3,.cinename,#owner b,.shelf-link b,.spot-title,.quick-title,.theme-sample strong):not(.theme-head *) {font-weight:var(--ws-weight);letter-spacing:var(--ws-spacing);zoom:var(--ws-title)}
    #app[data-heading-face] :is(h1,h2,h3,.cinename,#owner b,.shelf-link b,.spot-title,.quick-title,.theme-sample strong):not(.theme-head *) {font-family:var(--ws-heading)!important}
    #app[data-custom-heading] :is(h1,h2,h3,.cinename,#owner b,.shelf-link b,.spot-title,.quick-title,.theme-sample strong):not(.theme-head *) {font-family:var(--ws-custom)!important}
    #app[data-styled][data-scene] [data-rating]:is(.rating-tag,.rating,.rating strong),#app[data-styled][data-scene] .rating[data-rating] strong {color:var(--ws-low)!important}
    #app[data-styled][data-scene] .top-rated:is(.rating-tag,.rating),#app[data-styled][data-scene] .rating.top-rated strong {color:var(--ws-high)!important}
    #app[data-badge=ticket] .rating-tag {border-radius:0;border-block:1px dashed currentColor}
    #app[data-badge=diamond] .rating-tag {clip-path:polygon(6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px);padding:5px 10px}
    #app[data-badge=stamp] .rating-tag {border:2px double currentColor;transform:rotate(-5deg);font-family:Georgia,serif}
    #app .atelier-art svg {width:100%;height:100%}
    #app .ws-filters select {width:auto}
    #app .ws-filters input {width:170px}
    #app .theme-editor .ws-picture:has(.ws-fan) strong {right:39%;font-size:clamp(20px,2vw,26px)}
    .ws-fan {position:absolute;right:3%;top:24%;height:58%;width:37%;pointer-events:none}
    .ws-fan img {height:100%;width:54%;position:absolute;top:0;left:20%;object-fit:cover;box-shadow:0 5px 9px #000a;border:1px solid;transform:rotate(-11deg) translateX(-28%)}
    .ws-fan img:nth-child(2) {transform:rotate(13deg) translateX(40%)}
    .ws-fan img:last-child {transform:rotate(3deg) translate(5%,-9%)}
    #app:not(.still) .ws-fan img {transition:transform .45s var(--ease)}
    .ws-picture:hover .ws-fan img:first-child {transform:rotate(-18deg) translateX(-45%)}
    .ws-picture:hover .ws-fan img:last-child {transform:translate(7%,-16%) scale(1.08)}
    .ws-picture[data-finish=silver] img {filter:grayscale(1)}
    .ws-picture[data-finish=sepia] img {filter:sepia(.65)}
    #app[data-styled][data-scene] .ambient {background:linear-gradient(var(--ws-angle),var(--look-glow),var(--look-bg) 74%)}
    .ambient .atelier-art svg {mask-image:linear-gradient(180deg,#000 0%,#0006 55%,#0001 100%)}
    #app:has(.ws-dock) :is(.portal-prefs,#settings) {visibility:hidden;pointer-events:none}
    .theme-editor .craft-field select,.theme-editor .craft-field input {width:45%}
    #app .theme-editor .ws-meta button.ws-like[aria-pressed=false] {color:#b1a296}
    @media(max-width:480px){.theme-editor .ws-filters input {flex-basis:100%} .theme-editor .ws-picture {aspect-ratio:1.84}}

    .ws-toggle {display:none}
    .ws-font-note {display:block;margin:6px 0;font-size:13px}
    #app .theme-body {scroll-padding-block:16px;padding-bottom:24px}
    #app .craft-wide {display:block}
    #app .craft-wide input {margin:6px 0;width:100%}
    .craft-picks {display:flex;gap:6px;overflow:auto;padding:3px 0 7px;margin-bottom:10px;scrollbar-width:thin}
    .craft-picks button {flex:0 0 38px;height:54px;padding:0}
    .craft-picks img {width:100%;height:100%;object-fit:cover;border-radius:3px}
    .craft-picks button:hover {outline:1px solid #ffb673}
    #app:is([data-scene=tokyo],[data-scene=manga]) .shelf-link b {font-family:Arial,sans-serif!important;font-weight:650;letter-spacing:0;color:#fff;font-size:15px;line-height:1.32}
    #app[data-styled] :is(.finder-view h1,.finder-view h2,.shelf-link b,.finder-counts,.finder-status) {text-shadow:0 2px 5px #000}
    #app[data-scene=sakura] .ambient svg {opacity:.34}
    #app[data-scene=eclipse] .atelier-art {background:radial-gradient(circle at 83% 24%,#fc32168a,transparent 29%)}
    #app[data-scene=eclipse] .ambient .atelier-art {background-image:var(--ws-image),radial-gradient(circle at 83% 24%,#fc32168a,transparent 29%)}
    #app .ws-picture[data-scene=tokyo] strong {letter-spacing:.03em}
    #app .ws-picture[data-scene=manga] strong {letter-spacing:.02em}
    #app .theme-editor .ws-filters .ws-toggle {display:none}
    @media(max-width:680px) {
      #app .theme-editor .ws-filters .ws-toggle {display:block}
      .theme-editor .ws-filters:not(.expanded) :is(select,.ws-clear) {display:none}
      #app .theme-editor .ws-filters input {flex:1 1 45%;width:46%}
      .craft-group {scroll-margin-top:8px}
    }

    #app[data-styled] .theme-editor .ws-meta button {font-family:"Segoe UI",sans-serif!important}
    #app[data-styled] .profile-page :is(.read-copy,.profile-description,.show-copy) {zoom:var(--ws-scale)}
    #app[data-styled] .rating-tag {text-shadow:0 1px 3px #000}
    #app[data-styled] .top-rated.rating-tag {box-shadow:0 0 11px color-mix(in srgb,var(--ws-high) 36%,transparent)}
    #app[data-hover=off] :is(.glints,.sheen,.halo) {display:none}
    #app[data-scene=tokyo] .ws-reveal {mix-blend-mode:screen}
    #app[data-sky-off] .weather i {animation:none}
    #app.still .ws-picture:is(:focus-visible,:hover) .ws-fan img {transform:translateX(0)}
    /* Roles are independent. Keep poster art, status semantics and editor controls readable. */
    #app[data-font],#app[data-font] * {font-family:var(--look-font)!important}
    #app:is([data-look~=bg],[data-look~=glow]) .ambient {background:radial-gradient(ellipse at 8% 12%,var(--look-glow),transparent 46%),radial-gradient(ellipse at 92% 86%,var(--look-glow),transparent 44%),var(--look-bg)}
    #app[data-look~=bg]:not(.preview-only) {background:var(--look-bg)}
    #app[data-look~=panel] :is(.panel,.portal-prefs,.portal-search,.quick-view,.read-poll,.writing-window,.list-editor,.show-player,.portal-nav.open,.toast,.tools,nav,.search,.show-episode,.read-review,.read-board) {background:var(--look-panel)}
    #app[data-look~=field] :is(input,textarea,select,.finder-line):not(.theme-editor *) {background-color:var(--look-field)}
    #app[data-look~=text],#app[data-look~=text] :is(p,li,.read-copy,.show-copy,.read-post,.read-review,.panel,label,.tab,input,textarea,select,.profile-page,.profile-head,.quick-view,.quick-match,.writing-window,.list-editor):not(.theme-editor *) {color:var(--look-text)}
    #app[data-look~=title] :is(h1,h2,h3,.shelf-link b,.quick-title,.cinename,.spot-title,.read-title,.portal-brand,.quick-match b):not(.theme-editor *) {color:var(--look-title)}
    #app[data-look~=muted] :is(small,.finder-counts,.finder-status,.read-meta,.show-stats,.spot-facts,.cinemeta,.quick-studio,.sub,.profile-description):not(.theme-editor *) {color:var(--look-muted)}
    #app[data-look~=line] :is(header,.panel,.portal-prefs,.portal-search,.quick-view,.read-poll,.read-post,.read-review,.finder-line,select,input,.theme-open,.tab,.home-rail,.show-episode,.catalog-links):not(.theme-editor *) {border-color:var(--look-line)}
    #app[data-look~=accent] :is(.warm,.quick-edit,.post-primary,.read-tools .write-review,.tab[aria-pressed=true],.tools button[aria-expanded=true],.pref-sizes button[aria-pressed=true],.profile-tabs [aria-pressed=true],.spot-sources [aria-pressed=true],.edit-save) {background:var(--look-accent)!important;color:var(--look-on)!important}
    #app[data-look~=accent] :is(.portal-brand svg,#owner svg,.finder-line svg,.chosen) {color:var(--look-accent)}
    #app[data-look~=accent] :is(.finder-line:focus-within,select.chosen) {border-color:var(--look-accent)}
    #app[data-look~=accent] :is(input,select) {accent-color:var(--look-accent)}
    #app[data-look~=accent] .quick-view:before {background:linear-gradient(90deg,var(--look-accent),transparent)}
    #app[data-look~=link] :is(.profile-all,.finder-jump,.finder-retry,.finder-reset,.quick-shortcuts,.quick-more,.read-side a,.show-nav .write-review,.read-copy a,.portal-nav a,.post-login,.poll-results,.poll-back,#find-anime,.read-number,.shelf-link:hover b) {color:var(--look-link)}
    #app[data-look~=link] :focus-visible {outline-color:var(--look-link)}
    #app[data-look~=score] :is(.rating-tag,.rating svg,.rating strong,.orbit,.quick-top strong,.show-stats strong,.quick-match small,.cinemeta svg,.rating,.quick-view .rating-tag) {color:var(--look-score)!important}
    #app[data-look~=heart] :is(.quick-heart,.like,.show-icon,.spot-heart)[aria-pressed=true] svg {color:var(--look-heart)!important;fill:var(--look-heart)!important}
    #app[data-look~=heart] :is(.is-favorite,.saved-show) .cover-face {box-shadow:0 0 0 2px var(--look-heart)}
    #app[data-look~=heart] .is-favorite .quick-open:before {color:var(--look-heart)}
    #app[data-look~=progress] :is(.fill,.rail-progress,.poll-meter i) {background:var(--look-progress)}
    #app[data-look~=accent] .portal-tools button[aria-expanded=true] {color:var(--look-accent);background:color-mix(in srgb,var(--look-accent) 16%,transparent)}
    #app[data-look~=accent] .shelf-link:is(:hover,:focus-visible) .cover-face:after {border-color:var(--look-accent)}
    #app[data-look~=progress] .quick-progress:after {background:var(--look-progress);box-shadow:0 0 8px var(--look-progress)}
    #app[data-look~=runes] :is(.drift,.rune-field) {color:var(--look-runes)}


    .quick-card .cover-face .rating-tag {right:auto;left:8px;top:8px}
    @media(max-width:550px) {
      .profile-head .portal-tools :is(#portal-find,#customize) {min-width:44px;height:44px}
      .profile-head .portal-tools {gap:1px}
      .profile-head #profile-native {padding-inline:6px}
    }
    .quick-card {position:relative;min-width:0}
    .quick-card .quick-open {position:absolute;top:8px;right:8px;background:#140f0ccc;width:36px;height:33px;letter-spacing:2px;padding-left:2px;border:1px solid #ffffff4a;border-radius:4px;color:#fff;font-size:14px}
    .quick-card .quick-open:hover,.quick-card .quick-open[aria-expanded=true] {background:#ffa55f;color:#271407}
    .quick-card.is-favorite .cover-face {box-shadow:0 0 0 2px #ffbe62,0 0 14px #ff9b4738}
    .quick-card.is-favorite .quick-open:before {content:'♥';color:#ffbf5f;background:#150f0ddd;position:absolute;right:0;top:37px;width:100%;font-size:18px;border-radius:3px}
    .quick-view {position:fixed;z-index:45;width:min(378px,calc(100vw - 20px));max-height:calc(100dvh - 20px);overflow:auto;overscroll-behavior:contain;background:radial-gradient(ellipse at 0 0,#452716,transparent 68%),#1b1511;border-radius:4px;border:1px solid #ffc38a70;box-shadow:0 12px 48px #050201bc;padding:16px 19px 18px;line-height:1.42;scrollbar-width:thin}
    .quick-top,.quick-links {display:flex;align-items:center;justify-content:space-between;gap:6px 10px;color:#ffce8d}
    .quick-top strong {font-size:14px}
    .quick-view .quick-close {font-size:22px;min-width:32px;height:32px;border-radius:3px}
    .quick-view .quick-title {display:block;font-size:23px;letter-spacing:-.035em;line-height:1.18;font-weight:680;color:#fff6ec;margin:4px 0 10px}
    .quick-view .quick-studio {color:#ffbd87;font-size:15px}
    .quick-view>small {display:block;font-size:14px;color:#e5cdb9;margin-top:4px}
    .quick-view p {margin:14px 0;max-height:min(10.5em,28dvh);overflow:auto;scrollbar-width:thin;overscroll-behavior:contain;line-height:1.5;padding-right:7px;color:#fff3ea;font-size:15px}
    .quick-links {justify-content:start;flex-wrap:wrap;margin-top:14px;font-size:14px;font-weight:600;gap:8px 14px}
    .quick-view .quick-edit,.post-primary {background:#ffa356;color:#241406;font-weight:650;border-radius:3px;padding:10px 15px}
    .quick-view .quick-edit:hover,.post-primary:not(:disabled):hover {background:#ffc18a;color:#130901}
    .quick-heart {width:37px;height:39px;color:white;border:1px solid #ffffff38;border-radius:4px}
    .quick-heart[aria-pressed=true] svg {fill:#ffac5a;color:#ffac5a}
    .quick-shortcuts {display:flex;align-items:center;justify-content:space-between;flex:1;gap:14px}
    .quick-shortcuts>* {white-space:nowrap;padding-block:8px}
    .quick-trailer {font-weight:600;min-height:35px}
    @media (max-width:410px) {.quick-shortcuts {flex-basis:100%;border-top:1px solid #ffffff23;padding-top:3px}}
    .quick-links a:hover,.quick-title:hover {text-decoration:underline}
    .quick-view p:focus-visible {outline:1px solid #ffc17d}
    #app.preview-only {background:none;pointer-events:none}
    .preview-only :is(.quick-view,dialog,.toast) {pointer-events:auto}
    .quick-view {overflow-wrap:anywhere;--offset:-10px;--accent:#ffb15f}
    .quick-view[data-edge=left] {--offset:10px}
    .quick-view[data-edge=below] {--offset:0px}
    .quick-view:before,.quick-progress:after {content:"";position:absolute;pointer-events:none;top:0;left:0;right:0;height:2px;transform-origin:left;background:linear-gradient(90deg,#fa812d,#ffd48b 58%,transparent)}
    .quick-view[data-edge=left]:before {transform-origin:right}
    .quick-top strong:empty:before {content:'MAL';font-size:12px;letter-spacing:.16em}
    .quick-note:not(:empty) {color:#ffca94;margin-top:12px}
    .quick-progress {position:relative;padding:12px 0 8px;font-size:14px;color:#f7e6d6;font-variant-numeric:tabular-nums}
    .quick-progress:after {top:auto;bottom:0;width:var(--watched,0%);background:linear-gradient(90deg,#e86b2e,#ffc372);box-shadow:0 1px 9px #ffa14f75}
    .quick-thumb {float:left;width:51px;height:73px;object-fit:cover;margin:4px 13px 8px 0;border-radius:3px;box-shadow:0 2px 8px #0005}
    .quick-info,.quick-links {clear:both}
    @media(max-width:600px),(pointer:coarse) {
      .quick-card .quick-open,.quick-view .quick-close,.quick-heart {width:44px;min-width:44px;height:44px}
      .quick-card.is-favorite .quick-open:before {top:47px}
      .poll-list:has(.poll-option) {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      .poll-option {min-height:44px;padding:7px 8px;justify-content:flex-start;font-size:14px}
      .poll-option:last-child:nth-child(odd) {grid-column:1/-1}
    }
    .quick-more {min-height:38px;color:#ffd198;font-weight:600;gap:9px;font-size:14px;margin-top:5px}
    .quick-more:before {content:'＋';font-size:18px;color:var(--accent)}
    .quick-more:hover,.poll-results:hover,.poll-back:hover {color:#fff;text-decoration:underline}
    #app:not(.still) .quick-view {animation:quick-in .24s var(--ease)}
    #app:not(.still) :is(.quick-view:before,.quick-progress:after) {animation:poll-fill .54s var(--ease) backwards}
    #app:not(.still) .quick-links {animation:quick-lift .28s .04s var(--ease) backwards}
    #app:not(.still) .quick-heart[aria-pressed=true] svg {animation:quick-pulse .38s var(--ease)}
    @keyframes quick-pulse {38% {scale:1.22;filter:drop-shadow(0 0 6px #ff983577)}}
    @keyframes quick-lift {from {translate:0 6px;opacity:.3}}
    @keyframes quick-in {from {opacity:.15;translate:var(--offset) 4px}}
    @media (hover:hover) and (pointer:fine) {
      .quick-card:not(:hover,:focus-within,.is-favorite) .quick-open {opacity:.65}
    }
    .catalog-grid {display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,var(--cover-size,clamp(154px,12vw,230px))),1fr));gap:28px clamp(12px,1.4vw,24px)}
    .catalog-grid .shelf-link b {-webkit-line-clamp:unset}
    .catalog-grid .shelf-link:focus-visible {outline-offset:3px}
    .catalog-grid .shelf-link small {display:block;margin-top:3px;font-size:13px;color:#dec4ad}
    .catalog-grid .cover-face small {color:#ffda96;margin:0}
    .catalog-grid .rank-number {text-shadow:0 2px 4px #050201}
    .profile-page .catalog-heading {margin-top:32px}
    @media(max-width:680px){
      .catalog-filter {gap:9px}
      .catalog-filter input {width:100%}
      .catalog-filter select {max-width:100%;flex:1 1 110px}
      .catalog-grid {grid-template-columns:repeat(auto-fill,minmax(min(100%,var(--cover-size,clamp(117px,37vw,167px))),1fr))}
      .catalog-links {gap:4px 16px}
    }
    .show-nav .show-jump {color:#ffc18a}
    .show-nav .show-jump:hover {color:#ffdec0}
    .show-nav .show-jump+.show-jump:before {content:'';width:4px;height:4px;transform:rotate(45deg);position:relative;left:-12px;background:#f2ad6b85}
    .catalog-caption {min-width:0}
    .catalog-picker,.catalog-pages {display:none}
    .credit-wall {display:flex;gap:6px;margin-left:auto;align-self:stretch;min-width:0;flex:0 0 44%;overflow:hidden;clip-path:polygon(6% 0,100% 0,94% 100%,0 100%)}
    .wall-item {flex:1;position:relative;overflow:hidden;align-self:stretch;min-height:164px;transform:skewX(-7deg)}
    .wall-item .art {transform:skewX(7deg) scale(1.22);object-position:50% 23%}
    .wall-item span {position:absolute;bottom:0;left:0;right:0;padding:32px 12px 10px;font-size:14px;font-weight:600;opacity:0;background:linear-gradient(transparent,#090704eb)}
    .wall-item:is(:hover,:focus-visible) {flex:1.8;outline-offset:-4px}
    .wall-item:is(:hover,:focus-visible) span {opacity:1}
    .anime-view:not(.still) .wall-item,.anime-view:not(.still) .wall-item span {transition:flex-grow .4s var(--ease),opacity .33s}
    .credit-trail {display:inline-flex;align-items:center;gap:11px;color:#ffcb9b;margin-top:16px;max-width:100%}
    button.credit-trail {text-align:left;padding:4px 12px 4px 4px;border:1px solid #ffb56750;border-radius:3px}
    .credit-trail:hover {color:white}
    .credit-trail[aria-pressed=true] {background:#ff9f4d20;border-color:#f7b76b}
    .credit-trail b,.credit-trail small {display:block;font-size:15px}
    .credit-trail small {color:#e4d9d1}
    .catalog-intro .credit-trail .art {width:39px;height:54px}
    @media(max-width:930px){.credit-wall{flex-basis:37%}.wall-item:nth-child(4){display:none}}
    @media(max-width:710px){
      .catalog-links,.credit-wall {display:none}
      .catalog-caption:has(.catalog-picker) {width:100%}
      .catalog-caption .catalog-picker {display:inline-block;margin-top:12px;width:auto;max-width:100%;font-size:14px}
      .catalog-pages {display:inline-flex;flex-wrap:wrap;gap:9px;padding:9px}
      .catalog-filter {padding:14px 0}
      .catalog-intro {padding:16px 0}
      .show-nav .show-jump+.show-jump:before {left:-8px}
    }
    .home-fallback {margin:12vh auto;max-width:460px;text-align:center;color:#dbcbbe}
    .home-fallback button {margin-top:16px;padding:12px 20px;border-radius:4px}
    .list-note,.local-shelf .list-note {padding:18px 0;color:#dbcbbe}
    .home-view .spot-index {font-size:13px}
    @media(max-width:880px) {
      .tonight {align-items:start;flex-direction:column}
      .night-pick {width:100%;padding-left:0;border:none}
    }
    @media(max-width:400px) {
      .spot-actions button {width:30px}
      .spot-actions .spot-index {font-size:11px}
      .spot-actions .spin-spot {margin:0}
    }

    .taste-map {border-top:1px solid #fff2;margin-top:28px;padding-top:24px}
    .taste-map>.section-head {align-items:baseline}
    .taste-map>.section-head small {color:#d8c7b7;font-size:14px}
    .taste-content {display:flex;gap:15px;justify-content:space-between;align-items:center;flex-wrap:wrap;color:#dfd3c8;margin-top:10px}
    .analyzed .taste-content {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr));gap:0 6%;align-items:start;color:#fff}
    .taste-map h3 {font-size:16px;margin:9px 0 7px;color:#f3e4d6;font-weight:600}
    .genre-key {display:grid;grid-template-columns:minmax(76px,29%) 1fr minmax(33px,12%);align-items:center;width:100%;font-size:14px;gap:12px;padding:4px 6px;text-align:left;min-height:30px;border-radius:3px}
    .genre-key span {overflow-wrap:anywhere}
    .genre-key i {height:5px;background:#fff1;position:relative;border-radius:2px}
    .genre-key i:after {content:"";display:block;width:var(--amount);height:100%;background:#f6a65e;border-radius:inherit}
    .genre-key b {text-align:right;font-weight:600;color:#ffe0b9}
    .score-chart {display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:3px}
    .score-chart h3,.taste-samples {grid-column:1/-1}
    .rating-key {height:181px;display:flex;flex-direction:column;gap:5px;justify-content:end;font-size:14px;min-width:0;border-radius:4px;padding-bottom:5px}
    .rating-key i {display:block;width:70%;max-width:33px;background:#8bdabe;border-radius:2px 2px 0 0;transform-origin:bottom}
    .rating-key small {color:#b1f1da;font-variant-numeric:tabular-nums}
    .rating-key b {font-weight:600}
    .taste-map button[aria-pressed=true] {background:#fff2;box-shadow:0 0 0 1px #ffb675}
    .taste-samples:not(:empty) {margin-top:20px}
    @media(max-width:520px) {
      .score-chart {gap:1px}
      .rating-key small {font-size:10px}
      .taste-map .section-head {gap:5px 16px}
    }

    .rec-feed,.topic-list {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,414px),1fr));gap:10px 28px;margin-top:16px}
    .rec-row {display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:12px 0;border-top:1px solid #fff2;align-items:center}
    .rec-cover {display:flex;gap:11px;align-items:center;min-width:0}
    .rec-cover .art {position:static;width:62px;height:88px;flex:none;border-radius:4px}
    .rec-cover span {min-width:0;overflow-wrap:anywhere}
    .rec-cover small {display:block;color:#d9bc9f;margin-bottom:4px}
    .rec-cover b {display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;font-weight:600;line-height:1.25}
    .rec-cover:last-child small {color:#9ae2c8}
    .topic-link {display:flex;gap:14px;justify-content:space-between;align-items:center;border-top:1px solid #ffffff21;padding:12px 0;font-size:16px;font-weight:540;overflow-wrap:anywhere}
    .topic-link svg {width:16px;height:16px;color:#ffc08d}
    .rec-cover:hover,.topic-link:hover {color:#ffcb95}
    @media(max-width:540px) {
      .rec-cover {display:grid;align-content:start}
      .rec-cover .art {height:98px;width:70px}
      .rec-row {align-items:start}
    }

    @media(prefers-reduced-motion:reduce) {
      .slide,.art,.tools button,.tab,.info,.frame:before,.go {transition:none!important}
      .still .active .frame {transform:none}
    }
    /* Classic layout. Keep the studio and its preview controls independent of the page. */
    .classic-data,.classic-head {display:none}
    #app .ws-picture[data-scene=nostalgia] strong {background:#2e51a2;padding:6px 10px;color:white;letter-spacing:-.025em}
    #app[data-scene=nostalgia]:not(.preview-only) {
      --page:1060px;--blue:var(--look-accent);--rule:var(--look-line);--paper:var(--look-panel);
      --wash:color-mix(in srgb,var(--blue) 9%,var(--paper));--hover:color-mix(in srgb,var(--blue) 15%,var(--paper));
      --gutter:12px;--gap:12px;color-scheme:light;
      font:13px/1.45 Verdana,Arial,sans-serif;
      & .ambient {background:var(--look-bg)}
      & .ambient::before,& .ambient::after,& .ambient .atelier-art {display:none}
      & header,& #scroll {width:min(100%,var(--page));margin-inline:auto;background:var(--paper);border-inline:1px solid var(--rule)}
      & header {padding:0;box-shadow:none;border-bottom:1px solid var(--rule)}
      & #scroll {scrollbar-color:#9cabca transparent;scrollbar-gutter:stable}
      & :is(.bar,.profile-head) {padding:9px 14px;gap:10px;min-height:58px}
      & :is(#owner,.portal-brand) {color:var(--blue)}
      & :is(#owner,.portal-brand) svg {width:32px;height:32px;transform:none}
      & .portal-brand strong,& #owner b {font:900 23px/1.12 Arial,sans-serif;letter-spacing:-1px}
      & :is(.tools,.portal-tools) {background:none;border:0;gap:2px;padding:0}
      & :is(.tools button,.portal-tools button,.user-link,#portal-menu,#return,#status-select) {
        color:var(--look-link);background:var(--paper);border:1px solid var(--rule);font-size:13px;height:33px;min-width:33px;line-height:1.2}
      & :is(.tools,.portal-tools) button:hover,& .user-link:hover {background:var(--wash);color:var(--blue)}
      & .user-link {display:inline-flex;align-items:center}
      & :is(.tools,.portal-tools) svg {width:17px;height:17px}
      & header :is(.bar nav,#portal-links:not(.open)) {gap:0;padding:0;background:var(--blue)!important;border:0;justify-content:start}
      & :is(.bar nav .tab,#portal-links:not(.open) a) {font:700 13px/1.3 Verdana,Arial,sans-serif;padding:8px 15px;min-width:auto;height:auto;color:var(--look-on);border:0;background:none}
      & :is(.bar nav .tab[aria-pressed=true],.bar nav .tab:hover,#portal-links:not(.open) a:hover) {background:#0004;color:var(--look-on)}
      & #portal-links.open a {color:var(--look-link)}
      @media(min-width:941px) {
        & .profile-head {display:grid;grid-template-columns:auto 1fr;padding-bottom:0}
        & .portal-tools {grid-area:1/2}
        & .profile-head .portal-nav {grid-area:2/1/3/3;margin-inline:-14px}
      }
      @media(min-width:760px) {
        & .bar {flex-wrap:wrap;padding-bottom:0}
        & .bar nav {display:flex;order:4;flex:1 0 calc(100% + 28px);margin-inline:-14px}
        & #status-select {display:none}
        & #owner {max-width:39%}
      }
      & :is(.profile-page,.panel,.search,.portal-search,.portal-prefs) {font-size:13px}
      & :is(.profile-page,.profile-page section) {min-width:0}
      & .profile-page {padding-top:8px;width:calc(100% - 26px)}
      & :is(.profile-page,.panel,.search,.portal-search,.portal-prefs) :is(button,a,summary) {color:var(--look-link)}
      & :is(.profile-page,.panel,.portal-search,.portal-prefs) a:hover {text-decoration:underline}
      & :is(.profile-page,.panel,.portal-search,.portal-prefs) :is(button,select,input) {font-size:13px;border-color:var(--rule)}
      & :is(.profile-page,.panel,.portal-search,.portal-prefs) button:not(.quick-open):hover {background:var(--wash);color:var(--look-link)}
      & :is(.profile-page,.panel,.portal-search,.portal-prefs) :is(button[aria-pressed=true],.warm,.post-primary,.profile-links a:first-child) {background:var(--blue);color:var(--look-on)}
      & :is(.panel,.portal-prefs,.portal-search,.search) {background:var(--paper);border:1px solid var(--rule);box-shadow:0 4px 10px #1232}
      & :is(.panel,.portal-prefs,.portal-search,.profile-page) :is(label,small,time,p,li,.sub,.meta,.read-meta,#version,.show-stats,.status-jump,.profile-figures span) {color:var(--look-muted)}
      & .profile-page :is(h1,h2,h3,.shelf-link b) {letter-spacing:normal;line-height:1.3;font-family:Arial,sans-serif}
      & .profile-page h1 {font-size:23px;margin:6px 0 10px}
      & .profile-page h2 {font-size:16px;padding:4px 0;margin:0}
      & .profile-page h3 {font-size:14px}
      & .profile-page p {font-size:13px;line-height:1.55}
      & .profile-page :is(.shelf-link b,.quick-card,.shelf-link small) {font-size:13px;color:var(--look-link)}
      & :is(.profile-page,.panel) :is(.profile-cover,.portrait,.cover-face,.show-key,.read-post,.read-review,.read-board,.read-poll) {border-radius:0;box-shadow:none}
      & .profile-hero {padding:10px 0 15px;gap:18px;border-bottom:1px solid var(--rule)}
      & .identity {gap:14px}
      & .portrait {width:116px;aspect-ratio:1}
      & .profile-links {gap:4px}
      & .profile-links a {font-size:12px;border:1px solid var(--rule);padding:6px 10px;border-radius:0}
      & .profile-figures strong {font-size:20px}
      & .profile-figures {margin:5px 0}
      & .collection-strip,& .home-strip {padding-block:9px;gap:10px;scrollbar-color:#9cabca transparent}
      & .profile-cover {flex:0 0 var(--cover-size,clamp(134px,14vw,174px))}
      & .home-strip .shelf-link {flex-basis:var(--cover-size,clamp(142px,16vw,202px))}
      &.profile-view {--page:1160px}
      &:not(.profile-view) {--page:1220px}
      & #scroll :is(.note,.member-since,.read-tools,.read-filter,.catalog-filter,.finder-counts,.show-alias,.show-genres,.match-note,.spot-index,.spot-facts,.status-line,.read-empty,.read-search,.read-meta,.read-replies,.compare-note,.shared,.cinemeta,.community,.profile-description,.recent-link,.watching) {color:var(--look-muted);font-size:13px}
      & :is(.note button,.search button,.show-genres,.match-note,.match-title,.note a,.cinename,.quick-top,.quick-heart,.quick-progress,.quick-note,.quick-more) {color:var(--look-link)}
      & #scroll .section-head {padding:4px 8px;border-bottom:1px solid var(--rule);background:var(--wash);gap:6px 15px}
      & #scroll .section-head :is(button,a),& .profile-tabs button {font-size:12px;min-height:26px;height:auto}
      & #scroll .strip-controls button {width:28px}
      & :is(.profile-tabs,.pref-sizes) button[aria-pressed=true] small {color:inherit}
      & .profile-page :is(.profile-collection,.recent,.community,.taste-map) {margin-top:16px;padding-top:0}
      & #scroll :is(.strip-controls button,.show-actions button:not(.warm),.show-icon,.cast-load,.spot-actions button,.episode-controls button,.show-choices button),& :is(.quick-heart,.quick-links button:not(.quick-edit)) {background:var(--paper);color:var(--look-link);border:1px solid var(--rule)}
      & #scroll :is(.strip-controls button,.show-actions button:not(.warm),.show-icon,.cast-load,.spot-actions button):hover {background:var(--hover)}
      & .profile-page .spotlight {min-height:250px;border-bottom:1px solid var(--rule)}
      & .spot-copy {padding:16px 0}
      & .spot-title {font-size:26px;letter-spacing:normal;line-height:1.16;margin:10px 0}
      & .spot-actions {margin:12px 0 0;gap:3px}
      & .spot-actions button {width:30px;height:32px}
      & .spot-actions a.warm {padding:6px 9px;font-size:12px}
      & .profile-page :is(.blade,.blade-art,.show-panels button) {transform:none}
      & .blade-art {inset:0}
      & .profile-page .show-panels .art {transform:none}
      & .profile-page .show-panels {min-height:222px;gap:2px}
      & #scroll .show-panels span {color:white}
      & #scroll .show-panels small {color:#fff}
      & :is(.show-info,.show-genres,.read-title) {font-size:14px;letter-spacing:normal}
      & #scroll .reading {padding-top:12px;gap:18px}
      & #scroll .read-side {background:var(--wash);padding:9px 12px;top:10px}
      & #scroll .read-side :is(a,button) {font-size:12px;padding:5px 0}
      & #scroll .read-board {padding:0 0 10px}
      & #scroll .read-board h2 {padding:6px;background:var(--wash)}
      & #scroll .read-board .read-topic {padding:8px;border-bottom:1px solid var(--rule)}
      & #scroll .read-topic .read-title {font-size:14px;margin-bottom:2px}
      & #scroll .read-tools {margin:9px 0 14px}
      & #scroll .read-review:not(.illustrated) {padding:12px 0}
      & #scroll .recommended {color:#196c42}
      & #scroll .not-recommended {color:#aa2942}
      & #scroll .mixed-feelings {color:#805612}
      & #scroll :is(.finder,.catalog-intro,.catalog-caption,.catalog-tools) {padding-block:10px}
      & #scroll .finder-counts {min-height:38px}
      & :is(.toast,.list-editor,.writing-window,.quick-view,.show-player) {color:var(--look-text);background:var(--paper);border:1px solid var(--rule);box-shadow:0 3px 13px #0a27562b;border-radius:2px}
      & :is(.toast,.list-editor,.writing-window,.quick-view,.show-player) :is(label,small,span,p,textarea,input,select) {color:var(--look-text)}
      & :is(.list-editor,.writing-window,.show-player) button:not(.warm,.post-primary,.edit-save,[aria-pressed=true]) {color:var(--look-link);background:var(--wash);border-color:var(--rule)}
      & :is(.list-editor,.writing-window,.quick-view) :is(.edit-save,.post-primary,.quick-edit) {color:var(--look-on);background:var(--blue)}
      & :is(.note,.shared-favorites>span,.duet-info p,.empty,.empty p,#filters b,#related,.duet-row small,.pair,.seed-info,.profile-page .taste-map,.read-jump,.catalog-filter,.catalog-count,.portal-prefs,.portal-search,.step,.taste-seal small,.recent-link,.taste-content,.spot-index) {color:var(--look-muted)}
      & :is(.note,#filters,#related) {max-width:var(--page);background:var(--paper);margin-inline:auto}
      & :is(#filters button,#related-back,.step,.step button,#shelf-bar select,.search input,.duet-tools button) {color:var(--look-link);background:var(--wash);border-color:var(--rule)}
      & :is(#filters button,#related-back,.step button):hover {background:var(--hover)}
      & #showcase {background:#192e5a;color:white;--look-title:white;--look-muted:#d6e7ff}
      & #feature-title {font-size:clamp(19px,3vw,38px)}
      & .profile-page .spotlight .spot-title {color:var(--look-title)}
      & .bar nav .tab[aria-pressed=true] {background:#0004!important;box-shadow:inset 0 -3px 0 currentColor}
      & :is(.status-jump b,.classic-data,.edit-msg:not(:empty),.status-jump span,.edit-line select option,.metric,.taste-samples,.recent-link b,.portal-prefs span,.profile-tabs small) {color:var(--look-text)}
      & .list-editor .edit-error:not(:empty) {color:#a02b21}
      & .list-editor .edit-msg a {color:var(--look-link);text-decoration:underline}
      & select option {color:var(--look-text);background:var(--look-field)}
      & .list-editor .edit-rating button[aria-pressed=true] {color:var(--look-on);background:var(--blue)}
      & :is(.cinename,#caption h2) {font-size:clamp(20px,2.1vw,34px);letter-spacing:normal}
      & .theme-editor {color-scheme:dark}
      & .quick-view {--accent:var(--blue)}
      & .quick-view :is(.quick-links,.quick-info,.quick-top,.quick-more) {color:var(--look-link)}
      & .classic-head.poster-sort .classic-columns {display:flex;margin:0;gap:16px}
      & .poster-sort .classic-columns span {display:none}
      & .classic-head .classic-toggle {gap:5px;font-size:13px;background:var(--blue);color:var(--look-on);min-height:25px;padding-inline:8px}
      & .classic-posters {padding:16px;gap:var(--ws-gap)}
      & .classic-posters .tile {scroll-margin-top:45px}
      & .classic-posters .classic-data {display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 8px;align-items:center;margin:10px 0 0;font-size:12px;font-variant-numeric:tabular-nums}
      & .classic-posters .classic-name {grid-column:1/-1;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
      & .classic-posters :is(.classic-name small,.classic-state,.classic-score) {display:none}
      & .classic-posters .classic-progress {display:flex;align-items:center;gap:8px;white-space:nowrap;color:var(--look-muted)}
      & .classic-posters .classic-meter {width:auto;flex:1;margin:0}
      & .classic-posters .classic-mal {color:var(--look-score);font-weight:700}
      & .classic-posters .classic-mal::before {content:'★ '}
      & .classic-posters .active .frame {transform:scale(1.025);box-shadow:0 4px 14px #14295644}
      & .grid:not(.classic-list) .info {--look-progress:#76d696;--look-title:white;color:#fff}
      & .grid:not(.classic-list) .info :is(.meta,.genres,.eng,.episodes,.personal) {color:#e1eafe}
      @media(min-width:800px) {
        &.large .grid:not(.classic-list) {grid-template-columns:repeat(auto-fill,minmax(min(100%,calc(var(--ws-size) * 1.32)),1fr))}
        & .profile-page .catalog-grid {grid-template-columns:repeat(auto-fill,minmax(min(100%,min(var(--ws-size),196px)),1fr))}
      }
      @media(max-width:610px) {
        & .classic-posters {padding:9px;gap:13px 10px}
        & .classic-head.poster-sort .classic-columns {gap:9px}
        & .classic-posters .classic-data {gap:3px;font-size:11px}
        & .classic-posters .classic-name b {font-size:13px}
      }
      & .classic-head {position:sticky;top:0;z-index:6}
      & .classic-list .tile {scroll-margin-top:36px}
      & .classic-state {display:flex;align-items:center;gap:6px;justify-content:center}
      & .classic-state:before {content:'';width:7px;height:7px;background:#7990a7}
      & .classic-state.s1:before {background:#288343}
      & .classic-state.s2:before {background:var(--blue)}
      & .classic-state.s3:before {background:#d89c17}
      & .classic-state.s4:before {background:#b73442}
      & .classic-state.s6:before {background:#89929d}
      & .show-hero {padding:9px 0 14px;gap:10px 16px}
      @media(min-width:861px) {
        & .show-hero {grid-template-columns:218px minmax(0,1fr) 260px}
      }
      & .show-nav {background:var(--wash);border-block:1px solid var(--rule);padding:0 9px;gap:3px 16px}
      & .show-nav :is(button,a) {font-size:12px}
      & .profile-page :is(.read-board,.read-review,.read-post,.read-poll,.read-row,.finder-line,.show-episode) {border-color:var(--rule);background:var(--paper)}
      & .profile-page :is(.read-copy,.read-row,.show-copy,.show-stats) {font-size:13px;color:var(--look-text)}
      & .profile-page :is(.home-rail,.show-section,.profile-block,.read-post) {margin-block:12px;padding-block:8px;border-color:var(--rule)}
      & .profile-page :is(.rating-tag,.rank-number,.profile-cover>span,.quick-open,.show-player,.show-trailer) {--look-title:white;--look-muted:#dce8ff;--look-text:white;--look-score:#ffdc89;color:#fff}
      & .profile-page .rating-tag {background:#132c58ed;--ws-high:#ffdd94;--ws-low:white}
      & :is(.grid:not(.classic-list),#stage,.feature,.showcase) :is(.info,.rating,.rating-tag,.cover-face) {--look-title:white;--look-muted:#dce8ff;--look-text:white;--look-score:#ffdf8e;--ws-high:#ffdf8e;--ws-low:white;color:#fff}
      & :is(.classic-list,.classic-head) {--thumb:46px;--tools:104px;--col:minmax(0,1fr) 132px 106px 68px 68px}
      &.large :is(.classic-list,.classic-head) {--thumb:68px}
      & .classic-head {display:flex;align-items:center;justify-content:flex-end;background:var(--wash);border-bottom:1px solid var(--rule);padding:0 9px;min-height:34px}
      & .classic-columns,& .classic-list .classic-data {display:grid;grid-template-columns:var(--col);align-items:center;text-align:center;font-size:12px}
      & .classic-columns {margin-left:calc(var(--thumb) + 42px);flex:1;font-weight:bold}
      & .classic-columns button {color:var(--look-link);font-weight:bold;height:34px}
      & .classic-columns button[aria-pressed=true]::after {content:' ▼';font-size:9px;margin-left:4px}
      & .classic-columns button[data-order=name][aria-pressed=true]::after {content:' ▲'}
      & .classic-columns button:first-child {justify-content:start}
      & .classic-toggle {color:var(--look-link);width:var(--tools);font-weight:700;font-size:12px;min-height:32px}
      & .classic-head button:hover {text-decoration:underline}
      & .classic-list {display:block;padding:0;counter-reset:entry;font-variant-numeric:tabular-nums}
      & .classic-list .tile {counter-increment:entry;display:grid;grid-template-columns:32px var(--thumb) minmax(0,1fr) var(--tools);align-items:center;padding:6px 9px;border-bottom:1px solid var(--rule)}
      & .classic-list .tile::before {content:counter(entry);font-size:11px;color:var(--look-muted)}
      & .classic-list .tile:nth-child(even) {background:color-mix(in srgb,var(--blue) 4%,var(--paper))}
      & .classic-list .tile:is(:hover,:focus-within) {background:var(--wash)}
      & .classic-data {margin-left:10px}
      & .classic-name {text-align:left;min-width:0;color:var(--look-link);overflow-wrap:anywhere}
      & .classic-name b {font-size:14px}
      & .classic-name:hover b {text-decoration:underline}
      & .classic-name small {display:block;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:3px}
      & .classic-score {font-size:15px;color:var(--look-title)}
      & .classic-state {color:var(--look-muted);font-size:11px}
      & .classic-meter {display:block;width:72%;background:var(--rule);height:4px;margin:4px auto 0}
      & .classic-meter i {display:block;background:var(--look-progress);height:100%}
      & .classic-list .frame {transform:none;box-shadow:none}
      & .classic-list .frame :is(.go,.info,.hint,.halo,.glints) {display:none}
      & .classic-list .tile :is(.like,.similar,.edit-entry) {position:absolute;z-index:5;top:50%;transform:translateY(-50%);left:auto;right:9px;width:32px;min-width:0;height:32px;color:var(--look-link);background:transparent;opacity:1;pointer-events:auto}
      & .classic-list .tile .like {right:73px}
      & .classic-list .tile .similar {right:41px}
      & .classic-list .tile button:hover {background:var(--hover)}
      & .classic-list .tile button svg {width:17px;height:17px}
      @media(max-width:800px) {
        & :is(.classic-list,.classic-head) {--col:minmax(0,1fr) 84px 55px 55px}
        & :is(.classic-state,.classic-columns span:nth-child(2)) {display:none}
        & .bar {gap:6px;flex-wrap:wrap;justify-content:space-between}
      }
      @media(max-width:620px) {
        & :is(.profile-head,.bar) {padding:6px;gap:4px}
        & .portal-brand strong,& #owner b {font-size:17px}
        & .portal-tools button,& .user-link {padding-inline:6px}
        & :is(.classic-list,.classic-head) {--tools:38px;--thumb:52px}
        & .classic-columns {display:flex;margin:0;gap:10px}
        & .classic-columns span {display:none}
        & .classic-toggle {width:auto}
        & .classic-list .tile {grid-template-columns:var(--thumb) minmax(0,1fr) var(--tools);min-height:112px;padding:6px}
        & .classic-list .tile::before {display:none}
        & .classic-list .classic-data {grid-template-columns:1fr auto auto;gap:5px;text-align:left;margin-right:6px}
        & .classic-name {grid-column:1/-1}
        & .classic-score,& .classic-mal {font-size:12px}
        & .classic-score::before {content:'★ '}
        & .classic-mal::before {content:'MAL '}
        & .classic-meter {margin-left:0}
        & .classic-list .tile .like {right:7px;top:19px}
        & .classic-list .tile .similar {right:7px;top:53px}
        & .classic-list .tile .edit-entry {right:7px;top:87px}
      }
    }

    `;
  }
})();
