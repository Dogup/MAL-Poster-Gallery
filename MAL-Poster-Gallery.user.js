// ==UserScript==
// @name         MAL Poster Gallery
// @namespace    anime-sahne.local
// @description  Browse MyAnimeList anime lists as a poster gallery with hover details and a focus view.
// @version      1.1.1
// @homepageURL  https://github.com/Dogup/MAL-Poster-Gallery
// @supportURL   https://github.com/Dogup/MAL-Poster-Gallery/issues
// @match        https://myanimelist.net/animelist/*
// @match        https://www.myanimelist.net/animelist/*
// @run-at       document-end
// @noframes
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  const match = location.pathname.match(/^\/animelist\/([a-zA-Z0-9_-]+)\/?$/i);
  if (!match || window.top !== window || document.getElementById('anime-sahne')) return;
  const table = document.querySelector('table.list-table[data-items]');
  const oldList = document.querySelector('#list_surround, #list-container .list-table');
  if (!table && !oldList) return;

  const languageKey='anime-sahne.language';
  let tr=false;
  try { tr=localStorage.getItem(languageKey)==='tr'; } catch { /* English works without storage. */ }
  const t=(en,turkish)=>tr?turkish:en;
  const labels = tr ? { 7:'Tümü', 1:'İzleniyor', 2:'Tamamlandı', 3:'Beklemede', 4:'Bırakıldı', 6:'Planlandı' } :
    { 7:'All', 1:'Watching', 2:'Completed', 3:'On hold', 4:'Dropped', 6:'Plan to watch' };
  const owner = document.body.dataset.ownerName || match[1];
  const params = new URLSearchParams(location.search);
  const status = Number(params.get('status'));
  const states = [7,1,2,3,4,6];
  const state = { tab:states.includes(status) ? status : 7, sort:'score', query:'', genre:'', type:'', large:false, focus:false, index:0 };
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
    score:(a,b) => b.mal-a.mal, personal:(a,b) => b.score-a.score || b.mal-a.mal,
    name:(a,b) => collator.compare(a.title,b.title), recent:(a,b) => b.updated-a.updated,
    year:(a,b) => b.year-a.year, native:() => 0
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
    const genres = (Array.isArray(x.genres) ? x.genres : []).map(g=>str(g?.name)).filter(Boolean);
    const translated = genres.map(g=>genreNames[g] || g);
    const format = str(x.anime_media_type_string);
    const type = tr ? ({ Movie:'Film', Special:'Özel', 'TV Special':'TV Özel' })[format] || format : format;
    const year = num(x.anime_season?.year);
    return {
      id, title, eng, year, type, genres:tr ? translated : genres, images:covers(x.anime_image_path),
      url:'/anime/'+id, watched:num(x.num_watched_episodes), episodes:num(x.anime_num_episodes),
      mal:num(x.anime_score_val), score:num(x.score), status:num(x.status), updated:num(x.updated_at),
      again:!!Number(x.is_rewatching),
      search:fold([title, eng, str(x.title_localized), ...genres, ...translated, type, format, year || ''].join(' '))
    };
  }
  let skipped = 0;
  let items = new Map(), shown = [], offset = 0, loading = false, partial = false;
  const first = (()=>{ try { return JSON.parse(table?.dataset.items || 'null'); } catch { return null; } })();
  const seed = Array.isArray(first) && (!location.search || /^\?status=7$/.test(location.search)) && state.tab===7 &&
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
  async function page() {
    const url = new URL('/animelist/'+match[1]+'/load.json',location.origin);
    url.searchParams.set('offset', String(offset));
    url.searchParams.set('status','7');
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),18000);
    try {
      const r = await fetch(url.href,{credentials:'same-origin', redirect:'error', signal:controller.signal});
      if (!r.ok) throw new Error('List request failed');
      const rows = await r.json();
      add(rows);
      return rows.length;
    } finally { clearTimeout(timer); }
  }
  async function loadMore() {
    if (loading) return;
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
    if (seed) {
      try { add(first); size=first.length; } catch { size=undefined; }
    }
    if (size===undefined) {
      try { size=await page(); } catch {
        if (!Array.isArray(first) || !first.length) return;
        // Keep the filtered results until the full list can be fetched from offset zero.
        try { add(first); } catch { return; }
        offset=0; partial=true; mount(); return;
      }
      if (size===0 && (!table || first?.length)) return;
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
  const drawings = {
    logo:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M2 6 Q2 3 4 4 L9 7 Q12 6 15 7 L20 4 Q22 3 22 6 L21 15 Q20 19 12 22 Q4 19 3 15Z M5 10 Q5 15 11 15 Q10 11 5 10 M19 10 Q19 15 13 15 Q14 11 19 10"/>',
    search:'<circle cx="10.5" cy="10.5" r="7.3"/><path d="m16 16 5 5"/>',
    close:'<path d="M6 6 18 18M6 18 18 6"/>',
    filters:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.3"/><circle cx="15" cy="17" r="2.3"/>',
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
      <div class="ambient" aria-hidden="true"><div></div><div></div></div>
      <header>
        <div class="bar">
          <a id="owner" title="${t('MyAnimeList profile','MyAnimeList profili')}">${icon('logo')}<span><b></b><small class="count"></small></span></a>
          <nav aria-label="${t('Watch status','İzleme durumu')}"></nav>
          <div class="tools">
            ${button('find','search',t('Search anime (/)','Anime ara (/)'))}
            ${button('mode','focus',t('Focus view','Odak görünümü'))}
            ${button('options','filters',t('Sort and filter','Sırala ve filtrele'))}
            <button id="mal" title="${t('Back to the original list','Özgün MAL listesine dön')}" aria-label="${t('Back to the original list','Özgün MAL listesine dön')}">MAL ${icon('back')}</button>
          </div>
        </div>
        <div class="search" hidden>${icon('search')}<input type="search" aria-label="${t('Search this list','Listede ara')}" placeholder="${t('Search by title, genre or year…','Anime, tür veya yıl ara…')}" autocomplete="off" />
          <span id="results"></span>${button('clear','close',t('Close search','Aramayı kapat'))}</div>
        <section class="panel" hidden aria-label="${t('Display options','Görünüm')}">
          <label>${t('Sort by','Sıralama')}<select id="sort"><option value="score">${t('MAL score','MAL puanı')}</option><option value="personal">${t('List owner’s score','Liste sahibinin puanı')}</option><option value="native">${t('List order','Liste sırası')}</option><option value="recent">${t('Recently updated','Son güncellenen')}</option><option value="year">${t('Newest releases','En yeni yapım')}</option><option value="name">${t('Title (A–Z)','Ada göre (A–Z)')}</option></select></label>
          <label>${t('Genre','Tür')}<select id="genre"></select></label>
          <label>Format<select id="type"></select></label>
          <label class="size">${t('Larger covers','Daha büyük kapaklar')}<input id="large" type="checkbox"></label>
          <label>${t('Language (reloads page)','Dil (sayfayı yeniler)')}<select id="language"><option value="en">English</option><option value="tr">Türkçe</option></select></label>
          <small id="storage-error" role="alert" hidden>${t('Enable site storage to change language.','Dili değiştirmek için site depolamasına izin ver.')}</small>
          <button class="reset">${t('Reset settings','Ayarları sıfırla')}</button>
        </section>
      </header>
      <div class="note" role="status" hidden><span></span> <button id="retry">${t('Retry','Yeniden dene')}</button></div>
      <div id="scroll" tabindex="-1">
        <div class="grid"></div>
        <section id="stage" hidden aria-label="${t('Focus view','Odak görünümü')}">
          <div id="reel"></div><div id="caption"></div>
          <div class="step">${button('prev','left',t('Previous anime','Önceki anime'))}<span></span>${button('next','right',t('Next anime','Sonraki anime'))}</div>
        </section>
        <div class="empty" hidden>${icon('stack')}<h2></h2><button class="reset">${t('Show all','Tümünü göster')}</button></div>
      </div>
      <div class="sr" role="status" aria-live="polite"></div>
    </main>
    <button id="resume" hidden>${icon('logo')} ${t('Back to gallery','Galeriye dön')}</button>`;

  const app=$('#app'), grid=$('.grid'), scroller=$('#scroll'), panel=$('.panel'), search=$('.search'), input=$('input[type=search]');
  let active=null, limit=0, timer, scene='', layer=0, tap=null;
  const tabs = new Map();
  for (const n of states) {
    const tab=make('button','tab',labels[n]);
    tab.onclick=()=>{state.tab=n; refresh(true);};
    $('nav').append(tab);
    tabs.set(n,tab);
  }
  function updateCounts() {
    const counts={7:items.size};
    for (const row of items.values()) counts[row.status]=(counts[row.status]||0)+1;
    for (const [n,tab] of tabs) {
      tab.hidden=n!==7 && !counts[n] && n!==state.tab;
      tab.setAttribute('aria-pressed',String(n===state.tab));
      tab.title=labels[n]+' · '+fmt.format(counts[n]||0);
    }
    $('.count').textContent=fmt.format(items.size)+(loading?t(' + loading…',' + yükleniyor…'):partial?t(' anime · incomplete',' anime · eksik'):' anime');
    $('.note').hidden=!partial && !skipped;
    $('#retry').hidden=!partial;
    $('.note span').textContent=partial?t('Only part of the list loaded.','Liste eksik yüklendi.'):
      t('Some entries could not be read.','Bazı kayıtlar okunamadı.');
    if (loading) $('.empty h2').textContent=t('Loading list…','Liste yükleniyor…');
  }
  function choices(key,values) {
    const select=$('#'+key);
    const all=make('option','',t('All','Tümü')); all.value='';
    select.replaceChildren(all);
    for (const v of [...new Set(values.filter(Boolean))].sort(collator.compare)) select.append(make('option','',v));
    select.value=state[key];
  }
  function refresh(reset=false) {
    const oldId=state.focus && !reset ? shown[state.index]?.id : null;
    const rows=[...items.values()];
    updateCounts();
    choices('genre',rows.flatMap(r=>r.genres));
    choices('type',rows.map(r=>r.type));
    const words=fold(state.query).split(' ').filter(Boolean);
    shown=rows.filter(r=>(state.tab===7 || r.status===state.tab) && (!state.genre || r.genres.includes(state.genre))
      && (!state.type || state.type===r.type) && words.every(w=>r.search.includes(w))).sort(compare[state.sort]);
    state.index=oldId ? Math.max(0,shown.findIndex(x=>x.id===oldId)) : 0;
    const total=fmt.format(shown.length);
    $('#results').textContent=total;
    $('.sr').textContent=total+t(' results',' sonuç');
    $('#options').classList.toggle('changed',!!(state.genre || state.type || state.sort!=='score' || state.large));
    $('.empty').hidden=!!shown.length;
    $('.empty h2').textContent=loading?t('Loading list…','Liste yükleniyor…'):items.size?t('No matches','Eşleşen anime yok'):t('This list is empty','Liste henüz boş');
    $('.empty button').hidden=!items.size;
    render(reset);
  }

  function poster(row) {
    const img=make('img','art');
    img.alt=''; img.decoding='async'; img.loading='lazy';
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
  function light(row) {
    clearTimeout(timer);
    const url=row?.images[0] || '';
    if (scene===url) return;
    timer=setTimeout(()=>{
      scene=url;
      const layers=$('.ambient').children;
      layer=1-layer;
      layers[layer].style.backgroundImage=url?'url("'+url+'")':'none';
      layers[layer].style.opacity=1;
      layers[1-layer].style.opacity=0;
    },80);
  }
  function link(row,cls) {
    const a=make('a',cls);
    a.href=location.origin+row.url; a.target='_blank'; a.rel='noopener noreferrer';
    a.setAttribute('aria-label',row.title+t(' · Open on MAL',' · MAL sayfasını aç'));
    return a;
  }
  function details(row) {
    const info=make('div','info');
    const rating=make('div','rating');
    rating.innerHTML=icon('star');
    rating.append(make('strong','',row.mal?row.mal.toFixed(2):'—'),make('span','','MAL'));
    if (row.score) rating.append(make('span','personal',owner+'  '+row.score+'/10'));
    const data=[row.type,row.year||'',row.episodes?row.episodes+t(row.episodes===1?' episode':' episodes',' bölüm'):''].filter(Boolean).join('   ·   ');
    const line=make('div','episodes');
    const stat=make('span','status s'+row.status,row.again?t('Rewatching','Tekrar izleniyor'):labels[row.status] || t('On list','Listede'));
    line.append(stat,make('span','',row.watched+' / '+(row.episodes||'?')));
    const progress=make('div','track');
    const bar=make('div','fill');
    bar.style.width=(row.episodes ? Math.min(100,100*row.watched/row.episodes) : row.status===2 ? 100 : 0)+'%';
    progress.append(bar);
    info.append(rating,make('h2','',row.title));
    if (row.eng && fold(row.title)!==fold(row.eng)) info.append(make('div','eng',row.eng));
    if (data) info.append(make('div','meta',data));
    if (row.genres.length) info.append(make('div','genres',row.genres.join(' · ')));
    info.append(line,progress);
    return info;
  }
  function reveal(el,index) {
    if (active!==el) {
      hideActive();
      active=el;
      state.index=index;
      const row=shown[index];
      el.classList.add('active');
      light(row);
      el.querySelector('.info').scrollTop=0;
    }
  }
  function hideActive() {
    active?.classList.remove('active');
    active=null;
    tap=null;
  }
  function makeCard(row,i) {
    const a=link(row,'poster');
    const view=make('div','frame');
    const image=poster(row);
    if (image.hidden) view.classList.add('missing');
    const info=details(row);
    info.id='info-'+row.id;
    a.setAttribute('aria-describedby',info.id);
    const arrow=make('div','go'); arrow.innerHTML=icon('out');
    const hint=make('span','hint','i'); hint.setAttribute('aria-hidden','true');
    view.append(make('div','fallback',row.title),image,arrow,hint,info);
    a.append(view);
    a.onpointerenter=e=>{ if(e.pointerType==='mouse') reveal(a,i); };
    a.onpointerleave=e=>{ if(e.pointerType==='mouse' && active===a && !a.matches(':focus-visible')) hideActive(); };
    a.onfocus=()=>{ if(a.matches(':focus-visible')) reveal(a,i); };
    a.onblur=()=>{ if (active===a) hideActive(); };
    let pointer='';
    a.onpointerdown=e=>{pointer=e.pointerType;};
    a.onclick=e=>{
      if (e.detail && (pointer==='touch'||pointer==='pen') && tap!==a) {
        e.preventDefault();
        reveal(a,i); tap=a;
      }
    };
    return a;
  }
  function more() {
    const frag=document.createDocumentFragment();
    const end=Math.min(shown.length,limit+40);
    for (;limit<end;limit++) frag.append(makeCard(shown[limit],limit));
    grid.append(frag);
  }
  function fillViewport() {
    if (!state.focus && !app.hidden && limit<shown.length && scroller.scrollTop+scroller.clientHeight+900>=scroller.scrollHeight) {
      more(); requestAnimationFrame(fillViewport);
    }
  }
  function render(reset) {
    hideActive();
    const y=reset?0:scroller.scrollTop;
    app.classList.toggle('large',state.large);
    app.classList.toggle('focus',state.focus);
    $('#stage').hidden=!state.focus || !shown.length;
    grid.hidden=state.focus || !shown.length;
    $('#mode').title=state.focus?t('Gallery view','Galeri görünümü'):t('Focus view','Odak görünümü');
    $('#mode').setAttribute('aria-label',$('#mode').title);
    $('#mode').innerHTML=icon(state.focus?'grid':'focus');
    const previous=limit;
    grid.replaceChildren(); limit=0;
    if (state.focus && shown.length) { showStage(); scroller.scrollTop=0; }
    else {
      $('#reel').replaceChildren();
      do { more(); } while (!reset && limit<Math.min(previous,shown.length));
      scroller.scrollTop=y;
      light(shown[0]); requestAnimationFrame(fillViewport);
    }
  }
  function showStage() {
    const row=shown[state.index];
    if (!row) return;
    light(row);
    const reel=$('#reel');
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
      keep.add(card);
      const wrap=Math.abs(Number(card.dataset.distance)-d)>3;
      card.style.transition=wrap?'none':'';
      card.dataset.distance=d;
      card.tabIndex=d===0?0:-1;
      card.setAttribute('aria-label',item.title+(d===0?t(' · Open on MAL',' · MAL sayfasını aç'):t(' · Bring to front',' · Öne getir')));
      card.style.setProperty('--d',d);
      card.style.setProperty('--a',Math.abs(d));
      card.style.setProperty('--sign',Math.sign(d));
    }
    for (const child of [...reel.children]) if (!keep.has(child)) child.remove();
    if (focusPoster) reel.querySelector('[data-distance="0"]').focus({preventScroll:true});
    const caption=$('#caption');
    const meta=make('div','cinemeta');
    const star=make('strong',''); star.innerHTML=icon('star');
    star.append(row.mal?row.mal.toFixed(2):'—');
    meta.append(star,[row.type,row.year || '',row.episodes?row.episodes+t(row.episodes===1?' episode':' episodes',' bölüm'):'',row.genres.slice(0,3).join(' · ')].filter(Boolean).join('　·　'));
    const title=link(row,'cinename'); title.textContent=row.title;
    const watching=[row.again?t('Rewatching','Tekrar izleniyor'):labels[row.status],row.watched+' / '+(row.episodes || '?')+t(row.episodes===1?' episode':' episodes',' bölüm'),row.score?owner+'　'+row.score+'/10':''];
    caption.replaceChildren(meta,title,make('div','watching',watching.filter(Boolean).join('　·　')));
    $('.step span').textContent=fmt.format(state.index+1)+' / '+fmt.format(shown.length);
    $('#prev').disabled=total<7 && state.index===0;
    $('#next').disabled=total<7 && state.index===total-1;
    $('.sr').textContent=row.title;
  }
  function move(delta) {
    if (!shown.length) return;
    const next=shown.length>=7 ? (state.index+delta+shown.length)%shown.length : Math.min(shown.length-1,Math.max(0,state.index+delta));
    if (next===state.index) return;
    state.index=next;
    showStage();
  }
  function switchView() {
    if (!state.focus && !active) {
      const top=scroller.getBoundingClientRect().top;
      const i=Array.from(grid.children).findIndex(el=>el.getBoundingClientRect().bottom>top+60);
      if (i>=0) state.index=i;
    }
    state.focus=!state.focus;
    render(true);
    if (!state.focus && shown.length) {
      while (limit<=state.index) more();
      const target=grid.children[state.index];
      target.scrollIntoView({block:'center'});
      target.focus({preventScroll:true});
    }
  }
  function searchBox(open) {
    search.hidden=!open;
    $('#find').setAttribute('aria-expanded',String(open));
    if (open) { input.focus(); input.select(); }
    else {
      if (state.query) { input.value=state.query=''; refresh(true); }
      $('#find').focus();
    }
  }
  function options(open) {
    panel.hidden=!open;
    $('#options').setAttribute('aria-expanded',String(open));
  }
  function resetAll() {
    Object.assign(state,{tab:7,query:'',sort:'score',genre:'',type:'',large:false});
    input.value=''; $('#large').checked=false; $('#sort').value=state.sort;
    options(false); search.hidden=true; $('#find').setAttribute('aria-expanded','false');
    refresh(true);
    tabs.get(7).focus();
  }
  function keydown(e) {
    if (app.hidden || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    const tag=root.activeElement?.tagName;
    if (e.key==='Escape') {
      if (!panel.hidden) { options(false); $('#options').focus(); }
      else if (!search.hidden) searchBox(false);
      else if (active) { hideActive(); }
      else if (state.focus) switchView();
      else return;
    } else if (tag==='INPUT'||tag==='SELECT') return;
    else if (e.key==='/') { options(false); searchBox(true); }
    else if (state.focus && ['ArrowRight','ArrowLeft'].includes(e.key)) move(e.key==='ArrowRight'?1:-1);
    else return;
    e.preventDefault(); e.stopPropagation();
  }

  let previousOverflow,previousPriority,wasInert,requested=true;
  // Yield to the site consent dialog until the visitor has made a choice.
  function syncVisibility() {
    const dialog=document.querySelector('#qc-cmp2-main [role="dialog"], .qc-cmp-cleanslate [role="dialog"], .fc-consent-root [role="dialog"], dialog[open]:modal');
    const blocked=!!dialog?.getClientRects().length;
    const open=requested && !blocked;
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
    if(open) { scroller.focus({preventScroll:true}); requestAnimationFrame(fillViewport); }
    else if (!blocked) $('#resume').focus({preventScroll:true});
  }
  function mount() {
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
    $('#find').onclick=()=>searchBox(search.hidden);
    $('#clear').onclick=()=>searchBox(false);
    input.oninput=()=>{ state.query=input.value; refresh(true); };
    $('#mode').onclick=switchView;
    $('#options').onclick=()=>options(panel.hidden);
    for (const key of ['genre','sort','type','large']) {
      const el=$('#'+key);
      el.onchange=()=>{state[key]=key==='large'?el.checked:el.value;refresh(true);};
    }
    for (const el of root.querySelectorAll('.reset')) el.onclick=resetAll;
    $('#mal').onclick=()=>{requested=false;syncVisibility();};
    $('#resume').onclick=()=>{requested=true;syncVisibility();};
    $('#retry').onclick=loadMore;
    $('#prev').onclick=()=>move(-1);
    $('#next').onclick=()=>move(1);
    scroller.onscroll=fillViewport;
    window.addEventListener('resize',fillViewport);
    window.addEventListener('keydown',keydown,true);
    root.addEventListener('click',e=>{
      if (!panel.hidden && !panel.contains(e.target) && !$('#options').contains(e.target)) options(false);
      if (tap && !tap.contains(e.target)) hideActive();
    });
    let startX=0,startY=0;
    $('#reel').ontouchstart=e=>{startX=e.touches[0].clientX;startY=e.touches[0].clientY;};
    $('#reel').ontouchend=e=>{
      const dx=e.changedTouches[0].clientX-startX;
      if (Math.abs(dx)>38 && Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-startY)) move(dx<0?1:-1);
    };
    refresh(true);
    app.hidden=true;
    document.documentElement.append(host);
    let pending=false;
    const observer=new MutationObserver(changes=>{
      if (!changes.some(c=>c.type==='childList' || c.attributeName!=='class' && c.attributeName!=='style' ||
        c.target.closest('#qc-cmp2-container, .qc-cmp-cleanslate, .fc-consent-root, dialog'))) return;
      if (!pending) {
        pending=true;
        requestAnimationFrame(()=>{pending=false;syncVisibility();});
      }
    });
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','role','hidden','aria-hidden','style','class']});
    syncVisibility();
  }
  start();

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
    a:focus-visible,button:focus-visible,select:focus-visible,input:focus-visible {outline:3px solid #b6e4ff;outline-offset:3px}
    svg {width:21px;height:21px;flex:none;display:block}
    .sr {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(100%)}
    #app,#resume {position:fixed;z-index:2147483647}
    #app {inset:0;isolation:isolate;background:#0b0c11;display:flex;flex-direction:column;overflow:hidden}
    .ambient,.ambient div {position:absolute;inset:0;pointer-events:none}
    .ambient {z-index:-1;overflow:hidden}
    .ambient div {inset:-12%;background-size:cover;background-position:50% 37%;filter:blur(85px) saturate(155%);opacity:0;transition:opacity .8s ease}
    .ambient::after {content:"";position:absolute;inset:0;background:linear-gradient(115deg,#0b0b15c7,#0d0b177d 47%,#080910d4),linear-gradient(#0b091730,#0a0b13b8)}
    header {position:relative;z-index:10;flex:none;padding:clamp(20px,2.1vw,40px) var(--gutter) clamp(18px,1.8vw,34px)}
    .bar,.tools,.tools button,nav,#owner,.search,.size,.step,.cinemeta,.rating,.episodes,#resume {display:flex;align-items:center}
    .bar {justify-content:space-between;gap:20px;max-width:2360px;margin:auto}
    #owner {gap:13px;max-width:26%;min-width:0}
    #owner svg {width:46px;height:46px;transform:rotate(-9deg)}
    #owner span {min-width:0;display:grid;gap:2px}
    #owner b {font:700 clamp(21px,1.7vw,32px)/1.1 "Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;letter-spacing:-.04em;overflow-wrap:anywhere}
    #owner small {font-size:13px;color:#e6e5ee;font-weight:500;font-variant-numeric:tabular-nums}
    nav,.tools,.search,#resume,.step {gap:3px;border-radius:6px;padding:5px;background:#18192178;border:1px solid #ffffff20;box-shadow:inset 0 1px #ffffff0c;}
    nav {flex-wrap:wrap;justify-content:center}
    .tab,.tools button,.step button,#clear {height:42px;min-width:42px;border-radius:4px;transition:background .19s,color .19s}
    .tab {padding:0 clamp(13px,1.32vw,30px);font-size:14px;letter-spacing:-.015em;font-weight:600;color:#e7e7ef}
    button:not(:disabled):hover {background:#ffffff21;color:white}
    .tab[aria-pressed="true"],.tools button[aria-expanded="true"] {background:#fff !important;color:#15161b!important;box-shadow:0 3px 13px #0001}
    .tools {flex:none}
    #mal {font-size:13px;font-weight:750;gap:7px;padding:0 14px;margin-left:4px;position:relative}
    #mal:before {content:"";position:absolute;left:-4px;height:19px;width:1px;background:#ffffff36}
    #mal svg {width:17px;height:17px}
    #options {position:relative}
    #options.changed:after {content:"";position:absolute;top:6px;right:5px;background:#faad8e;border-radius:100%;height:7px;width:7px}
    .search {max-width:580px;margin:18px auto 0;background:#12121c93;padding-left:18px;gap:13px}
    .search input {flex:1;min-width:0;outline:none;border:0;background:none;padding:8px 0;font-size:16px}
    .search:focus-within {border-color:#fff9}
    .search input::placeholder {color:#d6d4df}
    #results {font-size:13px;color:#e5e5ed}
    .panel {position:absolute;right:var(--gutter);top:calc(100% - 12px);width:min(340px,92vw);padding:23px;background:#1a1a23ed;border:1px solid #ffffff28;border-radius:6px;box-shadow:0 18px 70px #0007;backdrop-filter:blur(30px);display:grid;gap:16px;max-height:60vh;overflow:auto}
    label {display:grid;gap:7px;font-weight:600;font-size:14px}
    select {width:100%;padding:10px;border:1px solid #ffffff24;background:#2d2d38;border-radius:4px;font-weight:400}
    .size {justify-content:space-between}
    .size input {width:21px;height:21px;accent-color:#ffb19d}
    .reset,#retry {padding:11px 15px;border-radius:4px;background:#ffffff13;font-weight:600}
    #resume {bottom:24px;right:24px;padding:12px 21px;gap:10px;background:#181922;color:#fff;font-weight:600;box-shadow:0 4px 24px #0005}
    #resume:hover {background:#303242}
    .note {text-align:center;font-size:14px;color:#ffe2c7;padding:0 0 12px}
    .note button {margin-left:8px;padding:6px 12px}
    #scroll {flex:1;min-height:0;overflow:auto;overflow-x:hidden;scrollbar-color:#ffffff55 transparent;scrollbar-width:thin;outline:none;overscroll-behavior:contain;scroll-padding-block:24px}
    .grid {display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,clamp(210px,17vw,325px)),1fr));gap:var(--gap);padding:12px var(--gutter) 70px;max-width:calc(2360px + 2 * var(--gutter));margin:auto}
    .large .grid {grid-template-columns:repeat(auto-fill,minmax(min(100%,clamp(275px,21vw,410px)),1fr))}
    .poster,.slide {position:relative;aspect-ratio: .707;display:block;min-width:0;isolation:isolate;outline-offset:5px;container-type:inline-size}
    .poster,.frame,.slide {border-radius:5px}
    .poster.active {z-index:3}
    .frame,.slide {overflow:hidden;background:#262633;box-shadow:0 8px 23px #02020b33}
    .frame {position:absolute;inset:0;transition:transform .33s var(--ease),box-shadow .32s}
    .frame:after,.slide:after {content:"";position:absolute;inset:0;z-index:3;border-radius:inherit;box-shadow:inset 0 0 0 1px #ffffff26;pointer-events:none}
    .active .frame {transform:scale(1.05);box-shadow:0 17px 42px #0008,0 0 0 2px #ffffffc9}
    .art,.fallback {position:absolute;inset:0;width:100%;height:100%;display:block}
    .art {object-fit:cover;opacity:0;transition:opacity .25s}
    .art.ready {opacity:1}
    .fallback {padding:10%;display:flex;justify-content:center;align-items:center;font-size:19px;line-height:1.2;text-align:center;font-weight:600;overflow-wrap:anywhere;color:#d4d3e1;background:linear-gradient(150deg,#363346,#211f28)}
    .frame:before {content:"";position:absolute;inset:0;z-index:1;opacity:0;background:linear-gradient(180deg,#0305110a 4%,#0304103d 27%,#070912e8 78%,#080913fb);transition:opacity .26s}
    .active .frame:before {opacity:1}
    .info {position:absolute;bottom:0;left:0;right:0;padding:10cqw 7.5cqw 8cqw;max-height:100%;overflow:auto;overflow-wrap:anywhere;scrollbar-width:thin;z-index:2;opacity:0;pointer-events:none;transform:translateY(12px);transition:transform .3s var(--ease),opacity .22s;color:#fff;font-size:clamp(13px,5.2cqw,17px);background:linear-gradient(transparent,#080913ab 18%,#08091375)}
    .active .info,.active .go {opacity:1;transform:none}
    .active .info {pointer-events:auto}
    .rating {gap:5px;font-size:.9em;font-weight:600}
    .rating svg,.cinemeta svg {width:1.08em;height:1.08em;color:#ffda84}
    .rating strong {font-size:1.24em}
    .rating .personal {margin-left:auto;max-width:55%;text-align:right}
    .info h2 {font:700 clamp(18px,9cqw,34px)/1.08 "Segoe UI Variable Display","Segoe UI",sans-serif;letter-spacing:-.036em;margin:3cqw 0}
    .info h2,.eng,.cinename {text-wrap:balance}
    .hint {display:none}
    @media (hover:none),(pointer:coarse) {
      .poster:not(.active) .hint {display:grid;place-items:center;color:white;background:#060916bb;border:1px solid #fff6;position:absolute;bottom:10px;right:10px;width:25px;height:25px;border-radius:3px;font:bold 16px/1 Georgia,serif}
    }
    .eng {color:#e7e6ec;font-size:.93em;margin-bottom:3cqw}
    .meta {font-weight:600;white-space:pre-wrap}
    .genres {color:#d0d0db;font-size:.94em;margin-top:1cqw}
    .episodes {justify-content:space-between;gap:6px;margin-top:6.5cqw;font-size:.94em;font-weight:600;font-variant-numeric:tabular-nums}
    .status:before {content:"";display:inline-block;background:var(--stat,#bbabff);width:.58em;height:.58em;border-radius:100%;margin-right:.5em}
    .s1 {--stat:#69ecba}.s2 {--stat:#88c7ff}.s3 {--stat:#ffd675}.s4 {--stat:#ff8982}
    .track {margin-top:2.7cqw;height:4px;border-radius:1px;overflow:hidden;background:#ffffff40}
    .fill {height:100%;background:white;border-radius:inherit}
    .go {position:absolute;z-index:2;right:5cqw;top:5cqw;background:#09091088;backdrop-filter:blur(15px);display:grid;place-items:center;width:14cqw;height:14cqw;border-radius:4px;opacity:0;transition:opacity .25s}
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
    .empty {color:#dddde9;text-align:center;padding-bottom:8vh}
    .empty svg {width:52px;height:52px}
    .empty h2 {margin:20px 0;font-size:25px}
    .focus .ambient::after {background:linear-gradient(180deg,#09091499,#10111c4a 44%,#06060fee)}
    #reel {position:relative;width:min(37vh,31vw,540px);aspect-ratio:.707;perspective:1550px;transform-style:preserve-3d;touch-action:pan-y}
    .slide {position:absolute;inset:0;box-shadow:0 24px 50px #03030a59;z-index:calc(5 - var(--a));transform:translateX(calc(var(--d) * 79% + var(--sign) * 23%)) translateZ(calc(var(--a) * -135px)) rotateY(calc(var(--sign) * -26deg)) scale(calc(1 - var(--a) * .067));filter:brightness(calc(1 - var(--a) * .22));transition:transform .48s var(--ease),filter .4s}
    .slide[data-distance="0"] {box-shadow:0 20px 53px #0006,0 0 0 1.5px #ffffff75}
    .slide:not([data-distance="0"]):hover {filter:brightness(.95)}
    #caption {display:grid;gap:9px;text-align:center;justify-items:center;margin:clamp(24px,4vh,60px) auto 22px;width:min(92%,1100px)}
    .cinemeta,.watching {font-weight:500;color:#f1eff6;font-size:clamp(14px,1.1vw,20px)}
    .cinemeta {gap:16px;flex-wrap:wrap;justify-content:center}
    .cinemeta strong {display:flex;align-items:center;gap:5px}
    .cinename {font:700 clamp(29px,3.1vw,58px)/1.08 "Segoe UI Variable Display","Segoe UI",sans-serif;letter-spacing:-.04em;overflow-wrap:anywhere;max-width:100%}
    .watching {color:#dddae5}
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
    @media(prefers-reduced-motion:reduce) {
      *,*::after,*::before {transition:none!important;animation:none!important}
      .active .frame {transform:none}
    }
    `;
  }
})();
