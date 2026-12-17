import {species} from './species.js';

export const welcome="Welcome to the savanna. Take a moment to listen. Even the smallest rustle can give an animal away.";

// Speech only. Preserve the local spelling on the cards and in the journal.
export function spokenLine(id) {
  if(id==='welcome')return welcome;
  const {name,note}=species[id];
  const line=name+'. '+note;
  return id==='mopane-emperor-moth'
    ? line.replace('Mopane','Mopani').replace('phane.','pah-neh.')
    : line;
}
