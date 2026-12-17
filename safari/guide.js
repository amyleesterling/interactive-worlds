import {roster,portraits} from './roster.js';
import {species} from './species.js';
import {fieldJournal} from './journal.js';

const $ = id => document.getElementById(id);
const normalize = value => value.toLowerCase().replace(/[’']/g,'').replace(/[-\s]+/g,' ').trim();
const groupOf = id => {
  if(id==='nile-monitor') return 'Reptile';
  if(['african-monarch','mopane-emperor-moth','desert-locust','lamarcks-dung-beetle','mound-building-termite'].includes(id)) return 'Insect';
  if(['common-ostrich','grey-crowned-crane','secretarybird','southern-ground-hornbill','marabou-stork','helmeted-guineafowl','white-backed-vulture','lilac-breasted-roller','red-billed-oxpecker'].includes(id)) return 'Bird';
  return 'Mammal';
};

export function fieldGuide(select,sound,getDay=()=>'sunrise') {
  const book = $('book'), pages = $('guide-pages'), grid = $('grid');
  const search = $('guide-search'), filter = $('guide-filter'), results = $('guide-results');
  const journal=fieldJournal(),sightings=journal.seen;
  let current = -1, playing = null, personal=false;

  const entries = roster.map((id,i)=>{
    const info = species[id], group = groupOf(id);
    const card = $('guide-page').content.firstElementChild.cloneNode(true);
    const drive = card.querySelector('.drive'), link = card.querySelector('a');
    const listen = card.querySelector('.listen');
    const photo=card.querySelector('.memory');
    photo.onclick=()=>{stopNote();journal.open(id);};
    function showPlayback(active) {
      listen.classList.toggle('playing',active);
      listen.querySelector('span').textContent = active ? 'Stop' : 'Listen';
      listen.setAttribute('aria-label',(active?'Stop narration for ':'Listen to ')+info.name);
    }
    showPlayback(false);
    listen.onclick = ()=>{
      if(playing===id){sound.stop();return;}
      playing=id;
      showPlayback(true);
      sound.narrate(id,()=>{
        showPlayback(false);
        if(playing===id)playing=null;
      });
    };
    card.querySelector('.guide-number').textContent = String(i+1).padStart(2,'0')+'  ·  '+group;
    card.querySelector('h3').textContent = info.name;
    card.querySelector('em').textContent = info.latin;
    card.querySelector('p').textContent = info.note;
    const icon = card.querySelector('i');
    icon.style.backgroundPosition = (i%7)/6*100+'% '+Math.floor(i/7)/4*100+'%';
    if(portraits[id])icon.style.background='url('+portraits[id]+') center/contain no-repeat';
    link.href = info.source;
    link.setAttribute('aria-label','Source for '+info.name+' (opens in a new tab)');
    drive.dataset.id = id;
    drive.onclick = ()=>{close();select(i);};
    grid.append(card);
    return {id,group,card,drive,listen,photo,keywords:normalize(info.name+' '+info.latin+' '+id)};
  });
  function refresh(){
    $('tally').textContent = sightings.size+' / '+roster.length+' seen';
    $('sightings').max = roster.length;
    $('sightings').value = sightings.size;
    const hint=$('journal-hint');
    hint.hidden=!personal;
    hint.textContent=sightings.size===0?'Visit an animal to add your first sighting.':
      (sightings.size===roster.length?'You’ve seen all 35 species! ':'')+
      'Open a photo to write a note or save it to your device. Use Photo on the drive to replace it.';
    entries.forEach(({id,card,drive,photo},i)=>{
      const here = i===current, seen = sightings.has(id);
      const image=journal.photos.get(id);
      photo.hidden=!personal||!seen;
      const thumb=photo.querySelector('img');
      if(image&&thumb.src!==image.url)thumb.src=image.url;
      thumb.hidden=!image;
      card.querySelector('i').hidden=personal&&seen&&!!image;
      const label=image?'View photo and notes':'Add a note';
      photo.querySelector('.caption').textContent=journal.caption(id)+' · '+label;
      photo.setAttribute('aria-label',label+' for '+species[id].name);
      const note=card.querySelector('.personal');
      note.textContent=journal.records.get(id)?.text||'';
      note.hidden=!personal||!note.textContent;
      card.querySelector('.guide-check').textContent = here?'Here':seen?'✓ Seen':'';
      card.classList.toggle('here',here);
      drive.setAttribute('aria-current',String(here));
      drive.textContent = here?'Return to animal':'Drive here →';
      drive.setAttribute('aria-label',(here?'Return to ':'Drive to ')+species[id].name+(seen?', seen':''));
    });
  }
  function apply(){
    const query = normalize(search.value);
    const choice = filter.value;
    let matches = 0;
    for(const entry of entries){
      const allowed = choice==='all' || choice===entry.group ||
        (choice==='seen' && sightings.has(entry.id)) || (choice==='unseen' && !sightings.has(entry.id));
      entry.card.hidden = !(allowed && (!personal||sightings.has(entry.id)) && entry.keywords.includes(query));
      if(entry.card.hidden && playing===entry.id)sound.stop();
      if(!entry.card.hidden) matches++;
    }
    results.hidden = !query && choice==='all';
    results.querySelector('span').textContent = matches ? matches+' species' :
      choice==='unseen' && !query?'You’ve seen every species!':'No animals match.';
    pages.scrollTop = 0;
  }
  function clear(){
    search.value = '';
    filter.value = 'all';
    apply();
  }
  function section(value){
    stopNote();
    personal=value;
    book.classList.toggle('collection',personal);
    $('my-sightings').setAttribute('aria-pressed',String(personal));
    $('all-animals').setAttribute('aria-pressed',String(!personal));
    filter.querySelector('optgroup').hidden=personal;
    filter.options[0].textContent=personal?'All sightings':'All species';
    refresh();clear();
  }
  $('all-animals').onclick=()=>section(false);
  $('my-sightings').onclick=()=>section(true);
  journal.onChange(()=>{if(book.open)refresh();});
  function open(){
    if(book.open) return;
    sound.stop();
    section(false);
    book.showModal();
    const currentCard = entries[current]?.card;
    if(currentCard) currentCard.scrollIntoView({block:'start',behavior:'instant'});
  }
  function stopNote(){if(playing)sound.stop();}
  function close(){if(book.open){stopNote();book.close();}}
  book.addEventListener('close',stopNote);
  function mark(position){
    if(!roster[position]) return;
    current = position;
    record(roster[position]);
    if(book.open){refresh();apply();}
  }
  function record(id){
    journal.mark(id,getDay());
  }
  $('guide').onclick = open;
  $('close').onclick = close;
  $('guide-all').onclick = ()=>{clear();search.focus();};
  search.oninput = filter.onchange = apply;
  search.onkeydown = e=>{
    if(e.key==='Enter' || e.key==='ArrowDown'){
      e.preventDefault();
      entries.find(entry=>!entry.card.hidden)?.drive.focus();
    }
  };
  grid.onkeydown = e=>{
    if(!e.target.matches('button') || !['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
    e.preventDefault();
    const visible = entries.filter(entry=>!entry.card.hidden);
    const control = e.target.matches('.listen')?'listen':e.target.matches('.memory')?'photo':'drive';
    const i = visible.findIndex(entry=>entry[control]===e.target);
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const next = {ArrowDown:i+columns,ArrowUp:i-columns,ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:visible.length-1};
    visible[next[e.key]]?.[control].focus();
  };
  book.onclick = e=>{
    if(e.target!==book) return;
    const b = book.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom) close();
  };
  return {mark,record,open,close,journal,depart(){current=-1;}};
}
