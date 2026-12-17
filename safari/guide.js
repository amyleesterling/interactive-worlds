import {roster} from './roster.js';
import {species} from './species.js';

const key = 'first-light.sightings.v1';
const $ = id => document.getElementById(id);
const normalize = value => value.toLowerCase().replace(/[’']/g,'').replace(/[-\s]+/g,' ').trim();
const groupOf = id => {
  if(id==='nile-monitor') return 'Reptile';
  if(['african-monarch','mopane-emperor-moth','desert-locust','lamarcks-dung-beetle','mound-building-termite'].includes(id)) return 'Insect';
  if(['common-ostrich','grey-crowned-crane','secretarybird','southern-ground-hornbill','marabou-stork','helmeted-guineafowl','white-backed-vulture','lilac-breasted-roller','red-billed-oxpecker'].includes(id)) return 'Bird';
  return 'Mammal';
};

export function fieldGuide(select,stopSound) {
  const book = $('book'), pages = $('guide-pages'), grid = $('grid');
  const search = $('guide-search'), filter = $('guide-filter'), results = $('guide-results');
  const sightings = new Set();
  let current = -1;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if(Array.isArray(saved)) for(const id of saved) if(roster.includes(id)) sightings.add(id);
    if(sightings.size) $('guide-saved').textContent = 'Sightings are saved in this browser.';
  } catch { /* The guide also works without storage. */ }

  const entries = roster.map((id,i)=>{
    const info = species[id], group = groupOf(id);
    const card = $('guide-page').content.firstElementChild.cloneNode(true);
    const drive = card.querySelector('button'), link = card.querySelector('a');
    card.querySelector('.guide-number').textContent = String(i+1).padStart(2,'0')+'  ·  '+group;
    card.querySelector('h3').textContent = info.name;
    card.querySelector('em').textContent = info.latin;
    card.querySelector('p').textContent = info.note;
    const icon = card.querySelector('i');
    icon.style.backgroundPosition = (i%7)/6*100+'% '+Math.floor(i/7)/4*100+'%';
    if(id==='cape-porcupine')icon.style.background='url(assets/porcupine.webp) center/contain no-repeat';
    link.href = info.source;
    link.setAttribute('aria-label','Source for '+info.name+' (opens in a new tab)');
    drive.dataset.id = id;
    drive.onclick = ()=>{close();select(i);};
    grid.append(card);
    return {id,group,card,drive,keywords:normalize(info.name+' '+info.latin+' '+id)};
  });
  function refresh(){
    $('tally').textContent = sightings.size+' / '+roster.length+' seen';
    $('sightings').max = roster.length;
    $('sightings').value = sightings.size;
    entries.forEach(({id,card,drive},i)=>{
      const here = i===current, seen = sightings.has(id);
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
      entry.card.hidden = !(allowed && entry.keywords.includes(query));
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
  function open(){
    if(book.open) return;
    stopSound();
    refresh();
    clear();
    book.showModal();
    const currentCard = entries[current]?.card;
    if(currentCard) currentCard.scrollIntoView({block:'start',behavior:'instant'});
  }
  function close(){if(book.open) book.close();}
  function mark(position){
    if(!roster[position]) return;
    current = position;
    record(roster[position]);
    if(book.open){refresh();apply();}
  }
  function record(id){
    if(!sightings.has(id)){
      sightings.add(id);
      try{
        localStorage.setItem(key,JSON.stringify([...sightings]));
        $('guide-saved').textContent = 'Sightings are saved in this browser.';
      }catch{
        $('guide-saved').textContent = 'Sightings last until this page closes.';
      }
    }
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
    if(!e.target.dataset.id || !['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
    e.preventDefault();
    const visible = entries.filter(entry=>!entry.card.hidden);
    const i = visible.findIndex(entry=>entry.drive===e.target);
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const next = {ArrowDown:i+columns,ArrowUp:i-columns,ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:visible.length-1};
    visible[next[e.key]]?.drive.focus();
  };
  book.onclick = e=>{
    if(e.target!==book) return;
    const b = book.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom) close();
  };
  return {mark,record,open,close,depart(){current=-1;}};
}
