// node post-assets/eight-bullets/measure.mjs
import assert from 'node:assert/strict';
import {ChronoGame, STEP} from '../../chronostasis-engine.mjs';
import {record} from './run.mjs';
const frames = record();
assert.equal(frames[479].world, 0);
assert.equal(frames[479].points.length, 8);
console.table([480,481,486,492,504,540,600].map(tick => {
  const {time, world, speed, x, points} = frames[tick-1];
  const travel = points[0][0] - 260;
  assert(Math.abs(travel - 480 * world) < 1e-8);
  return {tick, time:time.toFixed(4), scale:speed.toFixed(4), world:world.toFixed(6),
    player:(x-240).toFixed(3), bullet:travel.toFixed(3)};
}));
for (const interval of [40,41,60]) {
  const game = new ChronoGame({random:()=>0.5});
  game.start(0);
  for (let i=0; i<480; i++) game.step(STEP, {fire:i%interval===0});
  console.log(interval, 'steps between presses:', game.stats.shots, 'shots');
}
// Drive the player into the left edge of the arena.
const wall = new ChronoGame({random:()=>0.5});
wall.start(0);
for (let i=0; i<180; i++) wall.step(STEP, {moveX:-1});
console.log('At boundary', wall.player.x, wall.timeScale, wall.simTime);
