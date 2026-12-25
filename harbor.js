import { drawShenzhen } from './shenzhen.js';

// The skyline is a static bitmap. Only the small rider canvas needs animation.
export function initHarbor(nav) {
  const sky = document.querySelector('.sky canvas');
  const compact = document.querySelector('.sky-compact');
  const rider = document.querySelector('.rider');
  const sprite = rider.querySelector('canvas');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if (!sky.getContext('2d') || !compact.getContext('2d') || !sprite.getContext('2d')) return () => {};
  let dark, current = .5, target = .5, face = 1, spin = 0;
  let animation, prev = 0;

  let paintedWidth, paintedHeight;
  function harbor() {
    paintedWidth = sky.clientWidth;
    paintedHeight = sky.clientHeight;
    drawShenzhen(sky, dark);
    drawShenzhen(compact, dark, true);
  }
  function drawRider(moving) {
    const ctx=sprite.getContext('2d');
    ctx.clearRect(0,0,66,54);
    ctx.save();
    if(face<0) {ctx.translate(66,0);ctx.scale(-1,1)}
    const ink='#11212e', pearl='#fff9e2', ice='#bed7df', shade='#799eae';
    const amber='#ffa749', red='#ec6544', edge=dark?'#b2ced0':'#354c58';
    function dot(x,y,color,w=1,h=1) {
      ctx.fillStyle=color;
      ctx.fillRect(Math.round(x),Math.round(y),w,h);
    }
    function line(x,y,endX,endY,c,size=1) {
      const n=Math.max(1,Math.round(Math.max(Math.abs(x-endX),Math.abs(y-endY))));
      for(let i=0;i<=n;i++)dot(x+(endX-x)*i/n,y+(endY-y)*i/n,c,size,size);
    }
    function ring(cx,cy,r,c) {
      for(let i=0;i<78;i++)dot(cx+r*Math.cos(i*.081),cy+r*Math.sin(i*.081),c);
    }
    function shape(points,color) {
      const ys=points.map(point=>point[1]);
      for(let y=Math.min(...ys);y<=Math.max(...ys);y++){
        const intersections=[];
        for(let i=0;i<points.length;i++){
          const [ax,ay]=points[i], [bx,by]=points[(i+1)%points.length];
          if((ay<=y && by>y) || (by<=y && ay>y))intersections.push(ax+(bx-ax)*(y-ay)/(by-ay));
        }
        intersections.sort((a,b)=>a-b);
        for(let i=0;i<intersections.length-1;i+=2){
          dot(intersections[i],y,color,Math.round(intersections[i+1])-Math.round(intersections[i])+1);
        }
      }
    }
    const wheelY=43;
    for(const cx of [16,49]){
      ring(cx,wheelY,10.2,ink);
      ring(cx,wheelY,9.3,edge);
      ring(cx,wheelY,8.3,ink);
      for(let i=0;i<6;i++){
        const angle=spin+i*Math.PI/3;
        line(cx,wheelY,cx+7.4*Math.cos(angle),wheelY+7.4*Math.sin(angle),dark?'#6c8796':'#9aafb4');
      }
      dot(cx-1,wheelY-1,'#ffcb77',3,3);
    }
    const pedalX=31+4*Math.cos(spin),pedalY=42+4*Math.sin(spin);
    line(25,29,32,34,'#b76330',2);
    line(32,34,62-pedalX,84-pedalY,'#b76330',2);
    for(const [ax,ay,bx,by] of [[16,43,25,30],[16,43,31,42],[25,30,31,42],[31,42,43,30],[25,30,43,30],[43,30,49,43]]){
      line(ax,ay,bx,by,ink,2);
      line(ax,ay,bx,by,red);
    }
    line(25,29,23,26,ink,2);
    dot(19,26,ink,9,2);
    line(43,30,42,25,edge,2);
    line(41,24,46,24,ink,2);
    ring(31,42,2,'#ffdb95');
    line(31,42,pedalX,pedalY,edge);
    line(26,27,34,32,ink,3);
    line(26,27,34,32,amber,2);
    line(34,32,pedalX,pedalY-1,ink,3);
    line(34,32,pedalX,pedalY-1,amber,2);
    line(pedalX,pedalY-1,pedalX+4,pedalY-1,'#f18a30',2);
    dot(pedalX-1,pedalY+1,ink,6,1);
    const lift=moving?Math.round(Math.sin(spin*2)*.65):0;
    ctx.translate(0,lift);
    shape([[6,15],[16,18],[24,14],[30,14],[31,7],[28,4],[32,4],[30,1],[35,3],[39,2],[44,3],[47,6],[47,11],[43,14],[38,15],[37,22],[33,27],[23,29],[15,26],[9,22],[12,21]],ink);
    shape([[9,17],[16,19],[24,15],[31,15],[32,7],[30,5],[34,5],[33,3],[36,4],[39,3],[43,4],[46,7],[46,11],[42,13],[37,14],[36,22],[32,26],[23,28],[15,25],[12,23],[16,23]],pearl);
    shape([[11,20],[20,23],[32,19],[34,23],[30,26],[23,28],[15,25],[12,23],[16,23]],ice);
    dot(40,7,ink,2,2);dot(39,7,ink);dot(40,6,ink);
    dot(39,10,'#f69b6e',3,1);
    shape([[44,7],[56,9],[63,11],[64,13],[62,15],[59,14],[54,18],[48,18],[44,15],[42,11]],ink);
    shape([[44,8],[55,10],[62,11],[63,14],[60,13],[53,17],[49,17],[44,14],[43,10]],amber);
    line(44,9,61,12,'#ffdf83');
    line(44,11,60,13,'#a7552b');
    line(47,14,52,16,'#e78637');
    dot(45,9,'#ad6238',2,1);
    const flutter = moving?Math.round(Math.sin(spin*1.5)*1.5):0;
    shape([[34,14],[28,12],[24,9+flutter],[19,9+flutter],[14,7],[16,11],[14,13],[21,13+flutter],[26,12+flutter],[31,16]],'#c23e2d');
    line(16,9,24,10+flutter,'#ff875b',2);
    line(24,10+flutter,31,14,red,2);
    line(30,13,36,15,red,2);
    dot(31,13,'#ffb471',2,2);
    shape([[17,19],[22,16],[28,16],[34,19],[42,22],[44,25],[38,25],[30,23],[23,25],[17,23],[14,21]],ink);
    shape([[17,20],[22,17],[28,17],[34,20],[42,23],[42,24],[38,24],[29,22],[23,24],[17,22]],pearl);
    line(18,21,22,22,shade);line(22,22,28,21,ice);line(28,21,33,22,ice);
    dot(37,23,ice,4,1);
    ctx.restore();
  }

  function frame(now) {
    const dt = Math.min(38, prev ? now - prev : 16);
    const diff = target - current;
    const stop = Math.abs(diff) < .0009 || reduce.matches;
    const step = stop ? diff : diff * (1 - Math.exp(-dt / 87));
    current += step;
    if (Math.abs(diff) > .01) face = Math.sign(diff);
    spin += Math.abs(step) * sky.clientWidth / (sprite.clientWidth * 9.3 / 66);
    if (stop && (target < .15 || target > .85)) face = target > .85 ? -1 : 1;
    rider.style.left = (current * 100) + '%';
    drawRider(!stop);
    prev = stop ? 0 : now;
    animation = stop ? null : requestAnimationFrame(frame);
  }

  // Track the label centre as the navigation shrinks or the viewport changes.
  let destination;
  function ride(tab) {
    destination = tab;
    const label = tab?.getBoundingClientRect();
    const bounds = sky.getBoundingClientRect();
    target = label ? (label.left + label.width / 2 - bounds.left) / bounds.width : .5;
    if (!animation) animation = requestAnimationFrame(frame);
  }

  function paint() {
    dark = document.documentElement.dataset.theme === 'dark';
    harbor();
    drawRider(false);
  }

  paint();
  document.addEventListener('themechange', paint);
  const align = () => ride(destination);
  nav.addEventListener('transitionend', event => {
    if (event.propertyName === 'font-size') align();
  });
  function resize() {
    if (sky.clientWidth !== paintedWidth || sky.clientHeight !== paintedHeight) harbor();
    align();
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(sky);
  else window.addEventListener('resize', resize);
  return ride;
}
