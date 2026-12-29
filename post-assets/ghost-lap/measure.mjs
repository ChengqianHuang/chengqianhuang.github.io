// node post-assets/ghost-lap/measure.mjs
import assert from 'node:assert/strict';
import {createPhysics} from '../../racing/src/physics.mjs';
import {getTrack} from '../../racing/src/track.mjs';
import {createRecorder, recordFrame, finishRecording, sampleGhost, validGhost} from '../../racing/src/ghost.mjs';

const track = getTrack('harbor');
const physics = await createPhysics();
physics.setTrack(track);
const car = physics.addCar(track.grid());
const step = input => physics.step(1 / 60, [input]);
for (let i = 0; i < 90; i++) step({brake:1});
const progress = track.createProgress(track.grid());
const recorder = createRecorder(track, car);
const reference = [];
for (let i = 1; i <= 5400 && !progress.finished; i++) {
  step(track.aiInput(car, 1));
  const t = i / 60;
  track.updateProgress(progress, car, t, 1);
  recordFrame(recorder, t, car, progress.passed, progress.finished);
  reference.push({t, x:car.x, y:car.y, z:car.z});
}
const ghost = finishRecording(recorder, progress, progress.total, car);
assert(validGhost(ghost, track));
const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
const point = ([,x,y,z]) => ({x,y,z});
const [a,b] = ghost.samples.slice(-2);
console.log({steps:reference.length, last:[a[0],b[0]], span:distance(point(a), point(b))});
function measure(stride, interpolate) {
  const samples = ghost.samples.filter((p,i,all) => i % stride === 0 || i === all.length - 1);
  const replay = {...ghost, samples};
  const errors = [];
  let k = 0;
  for (const ref of reference) {
    // The replay duration is rounded to milliseconds.
    const t = Math.min(ref.t, ghost.time);
    while (k+1 < samples.length && samples[k+1][0] <= t) k++;
    const estimate = interpolate ? sampleGhost(replay, t) : point(samples[k]);
    errors.push(100 * distance(estimate,ref));
  }
  errors.sort((a,b) => a-b);
  return {mode:interpolate?'linear':'hold', stride, samples:samples.length,
    bytes:Buffer.byteLength(JSON.stringify(replay)),
    p95_cm:errors[Math.ceil(errors.length*.95)-1].toFixed(2), max_cm:errors.at(-1).toFixed(2)};
}
console.table([measure(1,false), ...[1,2,5].map(s => measure(s,true))]);
