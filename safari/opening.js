// The film is a standalone way into Safari. A visitor with a film link
// needs neither a WebGL context nor a single animal download to play it.
(() => {
  const $=id=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const preview=params.get('preview')==='1';
  const cinema=$('cinema'),film=$('film'),begin=$('begin'),go=$('film-go');
  const contents=Array.from(begin.childNodes);
  let task,ready=false,waiting=false;
  const publicURL=document.querySelector('link[rel=canonical]').href;
  function boot(){
    if(task)return task;
    task=import('./main.js?v=safari').then(()=>{
      ready=true;
      if(waiting){
        begin.disabled=false;
        begin.replaceChildren(...contents);
        if(!cinema.open)begin.click();
      }
    }).catch(error=>{
      document.body.classList.add('film-only');
      if(!/WebGL/.test($('status').textContent)){
        $('status').textContent='The 3D drive didn’t load. Watch the film or try again.';
      }
      begin.textContent='Try again';
      begin.disabled=false;
      begin.onclick=()=>location.reload();
      go.hidden=true;
      console.warn('3D safari unavailable',error.message);
    });
    return task;
  }
  function waitForScene(){
    waiting=true;
    begin.disabled=true;
    begin.textContent='Loading…';
    boot();
  }
  begin.onclick=waitForScene;
  function announce(isOpen){
    document.dispatchEvent(new CustomEvent('safari-film',{detail:isOpen}));
  }
  function watch(play){
    if(cinema.open)return;
    if(!film.src){
      film.preload='metadata';
      film.src=film.dataset.src;
    }
    else film.currentTime=0;
    cinema.showModal();
    announce(true);
    if(play)film.play().catch(()=>{/* Native controls remain available. */});
  }
  $('watch').onclick=()=>watch(true);
  $('close-film').onclick=()=>cinema.close();
  go.onclick=()=>{
    // A dialog's close event fires later. Resume the guide in the click
    // gesture so the welcome can start without overlapping the film.
    film.pause();
    cinema.close();
    announce(false);
    begin.click();
  };
  cinema.addEventListener('close',()=>{
    if(cinema.open)return;
    film.pause();
    announce(false);
    if(params.has('film')){
      const url=new URL(location.href);
      url.searchParams.delete('film');
      history.replaceState(null,'',url);
    }
    if(!ready)boot();
  });
  film.addEventListener('error',()=>{
    if(!film.hasAttribute('src'))return;
    cinema.querySelector('.share-status').textContent='The film could not load. Check your connection and reopen it.';
    film.removeAttribute('src');
  });
  film.addEventListener('loadedmetadata',()=>{
    const status=cinema.querySelector('.share-status');
    if(!status.querySelector('input'))status.textContent='';
  });
  film.addEventListener('ended',()=>{if(cinema.open&&!go.hidden)go.focus();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&cinema.open)film.pause();
  });
  for(const b of document.querySelectorAll('[data-copy]')){
    const label=b.querySelector('span'),original=label.textContent;
    const url=publicURL+(b.dataset.copy==='film'?'?film=1':'');
    let timer;
    b.onclick=async()=>{
      try{
        await navigator.clipboard.writeText(url);
        label.textContent='Copied!';
        clearTimeout(timer);
        timer=setTimeout(()=>label.textContent=original,2400);
      }catch{
        // Keep the URL selectable even in browsers without clipboard access.
        const parent=b.closest('dialog')||$('intro');
        let field=parent.querySelector('.manual-link');
        if(!field){
          field=document.createElement('input');
          field.className='manual-link';field.readOnly=true;
          field.setAttribute('aria-label','Copy this link');
          (parent.querySelector('.share-status')||parent).append(field);
        }
        field.value=url;field.focus();field.select();
      }
    };
  }
  if(preview)document.body.classList.add('silent-preview');
  if(!preview&&params.get('film')==='1')watch(false);
  else boot();
})();
