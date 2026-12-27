// Only the dedicated toolbar URL runs this script. No usernames are saved.
(() => {
  'use strict';
  if (window.top!==window || location.href!=='https://myanimelist.net/?mpg=profile') return;
  const observer=new MutationObserver(resolveProfile);
  const cutoff=setTimeout(()=>observer.disconnect(),8000);
  const stop=()=>{
    clearTimeout(cutoff);
    observer.disconnect();
    document.removeEventListener('DOMContentLoaded',resolveProfile);
  };
  function resolveProfile() {
    const links=document.querySelectorAll('a.header-profile-link[href], .header-profile a[href], #header-profile-dropdown a[href]');
    for (const link of links) {
      let url;
      try { url=new URL(link.getAttribute('href'),location.origin); } catch { continue; }
      const match=url.pathname.match(/^\/profile\/([A-Za-z0-9_-]+)\/?$/);
      if (url.origin!==location.origin || !match) continue;
      stop();
      location.replace(location.origin+'/profile/'+match[1]);
      return;
    }
    if (document.querySelector('a#malLogin, .header-menu-login a.btn-login, a.btn-login[href*="/login.php"]')) {
      stop();
      const login=new URL('/login.php',location.origin);
      login.searchParams.set('from',location.pathname+location.search);
      location.replace(login.href);
      return;
    }
    // Leave verification pages usable while waiting for a late header.
  }
  observer.observe(document,{childList:true,subtree:true});
  document.addEventListener('DOMContentLoaded',resolveProfile);
  resolveProfile();
})();
