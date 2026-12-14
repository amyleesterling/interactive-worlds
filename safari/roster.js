// Each index also selects the corresponding cell in the 7 by 5 guide atlas.
export const roster = [
 'zebra','giraffe','african-elephant','african-buffalo','thomsons-gazelle','common-warthog','hippopotamus',
 'lion','cheetah','spotted-hyena','bat-eared-fox','meerkat','banded-mongoose','cape-porcupine',
 'aardvark','nile-monitor','olive-baboon','vervet-monkey','south-african-springhare','striped-grass-mouse','naked-mole-rat',
 'common-ostrich','grey-crowned-crane','secretarybird','southern-ground-hornbill','marabou-stork','helmeted-guineafowl','white-backed-vulture',
 'lilac-breasted-roller','red-billed-oxpecker','african-monarch','mopane-emperor-moth','desert-locust','lamarcks-dung-beetle','mound-building-termite'
];
const originals = new Set(['giraffe','african-elephant','thomsons-gazelle','common-warthog','hippopotamus','lion','cheetah','spotted-hyena','common-ostrich']);
export function animalFile(id) {
 const folder = id==='zebra' ? '' : originals.has(id) ? 'test-animals/' : 'savanna-expansion/';
 return folder + id + '.glb';
}
