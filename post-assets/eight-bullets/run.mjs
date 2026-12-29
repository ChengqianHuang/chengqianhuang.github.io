// Both the article's scrubber and the Node experiment use the live game engine.
import {ChronoGame, STEP} from '../../chronostasis-engine.mjs';

export function record(moveSteps = 12) {
  const game = new ChronoGame({random: () => 0.5});
  game.start(0);
  const frames = [];
  for (let i = 0; i < 600; i++) {
    const a = Math.floor(i / 60) * Math.PI / 4;
    game.step(STEP, {
      aimX:Math.cos(a), aimY:Math.sin(a),
      fire:i < 480 && i % 60 === 0,
      moveX:i >= 480 && i < 480 + moveSteps ? 1 : 0
    });
    frames.push({time:game.levelTime, world:game.simTime, speed:game.timeScale,
      ammo:game.player.weapon.ammo, x:game.player.x, y:game.player.y,
      points:game.bullets.filter(b=>b.friendly).map(b=>[b.x,b.y])});
  }
  return frames;
}
