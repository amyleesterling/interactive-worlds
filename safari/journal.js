import {roster} from './roster.js';
import {species} from './species.js';
import {times,timeName} from './daylight.js';

const key='first-light.sightings.v1';
const metadata='first-light.entries.v1';
const $=id=>document.getElementById(id);
const lede=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'});

// Keep the existing sightings list. Only the larger photo blobs use
// IndexedDB. Both can fall back to a session in a restricted frame.
export function fieldJournal(){
  const seen=new Set(),records=new Map(),photos=new Map();
  const pending=new Map(),album=$('album');
  let db=null,storage=true,selected=null,photoReady=false,lastWrite=0;
  let changed=()=>{};
  function state(temporary=false){
    if(temporary)storage=false;
    $('guide-saved').textContent=storage?'This journal is saved in this browser.':'Some items will last only until you close this page.';
  }
  function persist(){
    try{
      localStorage.setItem(key,JSON.stringify([...seen]));
      localStorage.setItem(metadata,JSON.stringify([...records]));
    }catch{state(true);}
  }
  function mount(id,blob,day,when){
    if(!roster.includes(id)||!(blob instanceof Blob)||!blob.type.startsWith('image/'))return;
    const url=URL.createObjectURL(blob);
    if(photos.has(id))URL.revokeObjectURL(photos.get(id).url);
    const image=new Image();
    image.src=url;
    photos.set(id,{url,day,when,image});
    if(album.open&&selected===id)updatePhoto(id);
    changed(id);
  }
  function openPhotos(){
    try{
      const request=indexedDB.open('safari-field-journal',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('photos',{keyPath:'id'});
      request.onerror=request.onblocked=()=>{photoReady=true;state(true);};
      request.onsuccess=()=>{
        db=request.result;
        db.onversionchange=()=>{db.close();db=null;state(true);};
        const data=db.transaction('photos').objectStore('photos').getAll();
        data.onerror=()=>{photoReady=true;state(true);};
        data.onsuccess=()=>{
          for(const {id,blob,day,when} of data.result){
            if(!pending.has(id)&&!photos.has(id)&&seen.has(id))mount(id,blob,day,when);
          }
          photoReady=true;
        };
      };
    }catch{photoReady=true;state(true);}
  }
  state();
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(saved))for(const id of saved)if(roster.includes(id))seen.add(id);
    const info=JSON.parse(localStorage.getItem(metadata));
    if(Array.isArray(info))for(const [id,r] of info){
      if(!seen.has(id)||!r)continue;
      records.set(id,{first:Number.isFinite(r.first)?r.first:null,day:times.includes(r.day)?r.day:null,
        text:typeof r.text==='string'?r.text.slice(0,600):''});
    }
  }catch{state(true);}
  openPhotos();
  function mark(id,day){
    if(!roster.includes(id)||seen.has(id))return;
    seen.add(id);
    records.set(id,{first:Date.now(),day,text:''});
    persist();changed(id);
  }
  function save(id,canvas,day,manual,notify){
    if(!seen.has(id)||(!manual&&(pending.has(id)||photos.has(id))))return;
    const ticket=++lastWrite;
    // A shutter press takes priority over an automatic photo whose JPEG
    // is still encoding. A late callback must never replace the newer shot.
    pending.set(id,ticket);
    const feedback=message=>{if(manual&&ticket===lastWrite)notify(message);};
    try{
      canvas.toBlob(blob=>{
        if(pending.get(id)!==ticket)return;
        pending.delete(id);
        if(!blob){feedback('Could not save the photo. Try again.');return;}
        const when=Date.now();
        mount(id,blob,day,when);
        if(db){
          try{
            const tx=db.transaction('photos','readwrite');
            tx.objectStore('photos').put({id,blob,day,when});
            tx.oncomplete=()=>feedback('Photo saved to My sightings');
            tx.onabort=()=>{state(true);feedback('Photo kept for this visit only');};
            return;
          }catch{/* Private mode may restrict storage. */}
        }
        state(true);feedback('Photo kept for this visit only');
      },'image/jpeg',.91);
    }catch{pending.delete(id);feedback('Could not save the photo.');}
  }
  function caption(id){
    const photo=photos.get(id),record=records.get(id);
    const when=photo?.when??record?.first,day=photo?.day??record?.day;
    if(!when||!times.includes(day))return 'Seen on safari';
    return timeName(day)+' · '+lede.format(when);
  }
  function updatePhoto(id){
    const img=$('album-photo'),download=$('download'),photo=photos.get(id);
    img.hidden=download.hidden=!photo;
    if(photo){
      img.src=photo.url;
      img.alt=species[id].name+' on this safari';
      download.href=photo.url;
      download.download='Safari - '+species[id].name+'.jpg';
    }else{
      img.removeAttribute('src');
      download.removeAttribute('href');
    }
    $('album-date').textContent=caption(id);
  }
  function open(id){
    if(!seen.has(id))return;
    selected=id;
    updatePhoto(id);
    $('album-title').textContent=species[id].name;
    $('album-note').textContent=species[id].note;
    $('observation').value=records.get(id)?.text||'';
    $('saved-note').textContent=storage?'Notes are saved in this browser.':'Notes last for this visit.';
    album.showModal();album.scrollTop=0;
  }
  $('observation').oninput=e=>{
    if(!selected)return;
    const record=records.get(selected)||{};
    record.text=e.target.value;
    records.set(selected,record);
    persist();changed(selected);
    $('saved-note').textContent=storage?'Saved in this browser.':'Notes last for this visit.';
  };
  $('album-close').onclick=()=>album.close();
  return {mark,seen,open,photos,records,caption,save,
    onChange:fn=>{changed=fn;},
    needsPhoto:id=>photoReady&&seen.has(id)&&!pending.has(id)&&!photos.has(id),
    get ready(){return photoReady;}};
}
