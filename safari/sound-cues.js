// Times are measured from the first decoded sample of each Chima recording.
// The effects are inserted at the quiet seam after the listening prompt.
export const breaks={
  'cape-porcupine':{file:'quills',at:2.405,duration:1.82},
  'southern-ground-hornbill':{file:'hornbill',at:3.415,duration:3.16}
};
export const booms=[.18,.96,1.79,2.30].map(t=>t+breaks['southern-ground-hornbill'].at);
export function withSound(ctx,voice,fx,cut){
  if(!fx||!ctx.createBuffer||voice.sampleRate!==fx.sampleRate)return voice;
  const rate=voice.sampleRate, at=Math.round(cut.at*rate);
  if(at<1||at>=voice.length||Math.abs(fx.duration-cut.duration)>.04)return voice;
  // Both stereo channels share a single source and playhead. Stop or pause
  // always silences the second sentence and the animal as well as the first.
  const out=ctx.createBuffer(fx.numberOfChannels,voice.length+fx.length,rate);
  const sample=voice.getChannelData(0);
  for(let c=0;c<out.numberOfChannels;c++){
    const track=out.getChannelData(c);
    track.set(sample.subarray(0,at));
    track.set(fx.getChannelData(c),at);
    track.set(sample.subarray(at),at+fx.length);
    const ramp=Math.floor(.004*rate);
    for(let i=0;i<ramp;i++){
      track[at-1-i]*=i/ramp;
      track[at+fx.length+i]*=i/ramp;
    }
  }
  return out;
}
