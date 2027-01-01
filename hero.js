import { scene } from './bay/scene.js';

const clock = new Intl.DateTimeFormat('zh-CN', {
  hour:'2-digit', minute:'2-digit', hourCycle:'h23', timeZone:'Asia/Shanghai'
});

// Approximate local sunrise and sunset from solar declination and equation of time.
function daylight(now, local) {
  const date = new Date(+now + 8*3600000);
  const day = Math.floor((date-Date.UTC(date.getUTCFullYear(),0,0))/86400000);
  const rad = Math.PI/180, lat = 22.54*rad;
  const declination = 23.44*rad*Math.sin(2*Math.PI*(day-81)/365);
  const b = 2*Math.PI*(day-81)/364;
  const noon = 720 + 4*(120-114.06) - (9.87*Math.sin(2*b)-7.53*Math.cos(b)-1.5*Math.sin(b));
  const half = Math.acos(-Math.tan(lat)*Math.tan(declination))*4/rad;
  const [h,m] = local.split(':').map(Number);
  const offset = h*60+m-noon;
  if (Math.abs(offset)>half+36) return 'night';
  if (Math.abs(offset)>half-55) return offset<0?'dawn':'dusk';
  return 'day';
}

export function initHero(root) {
  const bay=root.querySelector('.bay');
  const sky=bay.querySelector('.coast'), time=bay.querySelector('time');
  const keys=[...bay.querySelectorAll('[data-sky]')];
  const motion=bay.querySelector('.motion');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let mode='auto', paused=reduce.matches, visible=false;
  let view, cache='', frame, seconds=0, last=0, look=0, target=0;
  function loop(now) {
    frame=requestAnimationFrame(loop);
    if (last && now-last<1000/30-1) return;
    const dt=last? Math.min(.08,(now-last)/1000) : 0;
    seconds+=dt;
    last=now;
    look+=(target-look)*(1-Math.exp(-dt*5));
    view.render(seconds,look,true);
  }
  function update() {
    cancelAnimationFrame(frame);
    last=0;
    const now=new Date();
    time.textContent=clock.format(now);
    const period=mode==='auto'?daylight(now,time.textContent):mode;
    for(const key of keys) key.setAttribute('aria-pressed',String(key.dataset.sky===mode));
    motion.dataset.paused=paused;
    motion.title=paused?'播放动画':'暂停动画';
    motion.setAttribute('aria-label',motion.title);
    if(!sky.clientWidth || !sky.clientHeight) return;
    const next=[period,sky.clientWidth,sky.clientHeight].join('/');
    if(cache!==next) {
      view=scene(sky,period);
      cache=next;
      sky.dataset.period=period;
    }
    view.render(seconds,look,!paused);
    if(visible && !paused && !document.hidden) frame=requestAnimationFrame(loop);
  }
  keys.forEach(key=>key.addEventListener('click',()=>{mode=key.dataset.sky; update();}));
  motion.addEventListener('click',()=>{paused=!paused;update();});
  root.querySelector('.descend').addEventListener('click',()=>{
    root.querySelector('.digest').scrollIntoView({behavior:reduce.matches?'instant':'smooth'});
  });
  sky.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse') target=e.offsetX/sky.clientWidth*2-1;
  });
  sky.addEventListener('pointerleave',()=>{target=0;});
  sky.addEventListener('click',e=>{
    if(!paused) view.burst(e.offsetX/sky.clientWidth,e.offsetY/sky.clientHeight,seconds);
  });
  reduce.addEventListener('change',()=>{paused=reduce.matches;update();});
  new ResizeObserver(update).observe(sky);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update();}).observe(sky);
  document.addEventListener('visibilitychange',update);
  document.querySelector('#theme-toggle').addEventListener('click',()=>{
    mode=document.documentElement.dataset.theme==='dark'?'night':'day';
    update();
  });
  setInterval(update,30000);
  update();
}
