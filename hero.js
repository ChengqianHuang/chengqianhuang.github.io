import { drawPelican } from './pelican-sprite.js';

// The sky, waterfront and park share a pixel grid. Only the bicycle is animated.
function paintBay(canvas, rider, dark) {
  const ctx = canvas.getContext('2d');
  const h = canvas.height = 168;
  const w = canvas.width = Math.round(h * canvas.clientWidth / canvas.clientHeight);
  if (!w) return;
  const night = (a,b) => dark ? b : a;
  const round = Math.round;
  let seed = 7041;
  const random = () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296;
  const pick = a => a[Math.floor(random()*a.length)];
  const small = matchMedia('(max-width: 700px)').matches;
  const bikeX = small ? .546 : .5;
  rider.style.left = bikeX * 100 + '%';
  const pos = u => round((small ? (u - .37) / .63 : u) * w);
  function box(x,y,a,b,c) {
    ctx.fillStyle = c;
    ctx.fillRect(round(x),round(y),round(a),round(b));
  }
  function line(x,y,x2,y2,c,n=1) {
    const steps = Math.ceil(Math.max(Math.abs(x2-x),Math.abs(y2-y),1));
    for(let i=0;i<=steps;i++) box(x+(x2-x)*i/steps,y+(y2-y)*i/steps,n,n,c);
  }
  function oval(x,y,a,b,c) {
    for(let i=-b;i<=b;i++) {
      const r = round(a*Math.sqrt(1-i*i/(b*b)));
      box(x-r,y+i,r*2+1,1,c);
    }
  }
  function gradient(y,end,...colors) {
    const paint = ctx.createLinearGradient(0,y,0,end);
    colors.forEach((c,i)=>paint.addColorStop(i/(colors.length-1),c));
    box(0,y,w,end-y,paint);
  }
  gradient(0,95,...night(['#78c6ff','#ace4ff','#e3f8ff'],['#102052','#33488b','#e69386']));
  if (dark) {
    for(let i=0;i<w/3;i++) box(random()*w,random()*76,1,1,pick(['#fff7b1','#cde5ff','#95c4ff']));
    oval(pos(.66),29,11,11,'#fff5bd');
    oval(pos(.66)-4,26,10,10,'#1f3272');
  }
  function cloud(u,y,size) {
    const x = pos(u);
    const c = night(['#c0e8ff','#e1f5ff','#fffef7'],['#454d87','#5a5d9b','#8d81ac']);
    const pattern = [[-34,5,13,5],[-20,10,12,10],[-9,13,11,10],[1,17,14,17],[16,11,11,9],[24,7,10,6],[35,3,14,3]];
    for(let layer=2;layer>=0;layer--) {
      for (const [dx,dy,rx,ry] of pattern) {
        const cx=x+dx*size, cy=y-(dy+ry)*size*.62+(2-layer)*4;
        oval(cx,cy,round(rx*size),Math.max(1,round(ry*size*.72)),c[layer]);
      }
      for(let i=0;i<22;i++) {
        const xx=x+(random()-.5)*78*size;
        const yy=y-random()*10*size+(2-layer)*3;
        box(xx,yy,random()*12*size+2,1+random()*2,c[layer]);
      }
    }
    for(let i=0;i<7;i++) box(x+(random()-.5)*120*size,y+random()*7,random()*17+2,1,c[1]);
  }
  if (!small) {
    cloud(.062,48,1.32);
    cloud(.195,34,.58);
    cloud(.31,59,.78);
    if (!dark) oval(pos(.37),30,11,11,'#fff4aa');
  }
  cloud(.56,55,.82);
  cloud(.772,65,.62);
  cloud(.95,48,1.54);
  cloud(.442,65,1.17);
  cloud(.8,14,.38);
  for (const [u,y] of [[.57,25],[.6,20],[.62,29],[.742,44],[.72,39]]) {
    const x=pos(u), ink=night('#37699c','#fce6c5');
    line(x-4,y-1,x,y+1,ink);
    line(x,y+1,x+3,y-2,ink);
  }
  // Hazy mountain ridges behind the bay.
  for(let i=0;i<2;i++) {
    for(let x=0;x<w;x++) {
      const y=round(75+i*7+4*Math.sin(x*.075+i)+3*Math.cos(x*.18)+random()*1.7);
      box(x,y,1,95-y,night(i?'#78bde3':'#9bd4ee',i?'#36457d':'#676198'));
    }
  }
  const glass=night(['#5298cd','#619fd9','#7cbfe8','#4285c4','#8dc9ed'],['#233570','#294179','#272e5b','#2c4873']);
  const shine=night('#e8fcff','#7fb5fb');
  const trim=night('#3576ae','#161f4c');
  function block(x,height,width,far) {
    const y=94-height, a=pick(glass);
    box(x,y,width,height,far?night('#95c7e8','#464779'):a);
    box(x,y,width*.34,height,far?night('#b6e1f0','#635c87'):night('#a1ddf5','#365587'));
    if (far) return;
    box(x+width-1,y,1,height,trim);
    box(x,y,width,1,shine);
    if(random()>.45) box(x+2,y-3,width/2,3,a);
    const striped=random()>.62;
    for(let j=y+3;j<93;j+=3) {
      if(striped) box(x+1,j,width-2,1,night('#c1edff','#51669a'));
      for(let k=x+2;k<x+width-1;k+=3) {
        if(random()>.56) box(k,j,1,1,pick(dark?['#fdb36f','#fff69a','#72cdff']:[shine,'#4785bc']));
      }
    }
  }
  for(let x=0;x<w;x+=6) block(x,round(random()*18)+3,round(random()*8)+6,true);
  for(let x=pos(.68);x<w;x+=9) block(x,round(random()*23)+9,round(random()*7)+7,false);
  // Ping An and the curved China Resources Tower.
  function tower(u,height,r,pointed) {
    const x=pos(u);
    for(let j=0;j<height;j++) {
      const t=j/height;
      const a=Math.max(1,round(r*(pointed? Math.min(t*3.7,.63+t*.37):Math.pow(Math.sin(t*2),.56))));
      const y=94-height+j;
      box(x-a,y,2*a,1,night('#3e7cbb','#182d61'));
      box(x-a,y,a,1,night('#71b9e6','#405694'));
      if(j%3===0) box(x-a,y,2*a,1,night('#a3e1fa','#768dc6'));
      for(const k of [-1,-.61,.07,.7]) box(x+a*k,y,1,1,k<0?shine:night('#346eae','#70aff0'));
      if(dark && random()>.48) box(x+(random()-.5)*a*1.65,y,1,1,'#ffcd80');
    }
    box(x,92-height,1,3,shine);
  }
  if (!small) {
    for(let x=0;x<pos(.32);x+=9) block(x,round(random()*22)+7,10,false);
    tower(.226,57,8,false);
    for(const [u,b] of [[.044,32],[.176,41],[.198,29],[.264,34],[.298,23]]) block(pos(u),b,11,false);
    // Bay Glory wheel on the western shore.
    const cx=pos(.11), cy=66, radius=Math.min(23,round(w*.049));
    for (let i=0;i<24;i++) {
      const a=i*Math.PI/12;
      line(cx,cy,cx+radius*Math.cos(a),cy+radius*Math.sin(a),shine);
    }
    for(let i=0;i<240;i++) {
      const a=i*Math.PI/120;
      box(cx+radius*Math.cos(a),cy+radius*Math.sin(a),1,1,night('#fffdf4','#ffd18d'));
    }
    for(let i=0;i<24;i++) {
      const a=i*Math.PI/12;
      box(cx+radius*Math.cos(a)-1,cy+radius*Math.sin(a)-1,3,2,i%2 ? trim : '#ff9567');
    }
    for(const side of [-1,1]) line(cx,cy,cx+side*12,93,night('#fffdf4','#ffd18d'),2);
    oval(cx,cy,3,3,trim);
  }
  tower(.837,76,8,true);
  tower(.924,57,7,false);
  for(const [u,b,a] of [[.779,43,10],[.81,26,12],[.868,38,11],[.885,24,10],[.973,42,13],[.75,22,10]]) block(pos(u),b,a,false);
  for(let x=pos(.655);x<w;x+=7) block(x,round(random()*16)+4,8,false);
  for(let x=0;x<w;x+=3) {
    oval(x,94,4,round(1+random()*3),night('#368c95','#1f3858'));
    box(x,91+random()*3,3,1,night('#7ecaa7','#59759b'));
  }
  gradient(95,145,...night(['#64b9e8','#46b8ea','#128acd'],['#3c5687','#24447c','#102c59']));
  for(let i=0;i<w*1.4;i++) {
    const y=96+random()*40;
    box(random()*w,y,random()*9+1,1,pick(dark?['#528bcb','#7492ca','#8e81ad']:['#a7eeff','#8addfd','#d6fbff','#338fd2']));
  }
  for(const u of [.56,.67,.84,.92]) for(let j=0;j<35;j++)
    box(pos(u)+(random()-.5)*(7+j*.5),96+j*.8,1+random()*4,1,night('#f4ffff','#ffc77e'));
  const bridge=night('#fffdf4','#dca4a1');
  for(const u of (small ? [.514,.628] : [.415,.585])) {
    const x=pos(u);
    for(let i=1;i<=7;i++) for(const d of [-1,1]) line(x,62+i*2,x+i*4*d,97,bridge);
    box(x-1,61,3,43,trim);
    box(x-1,60,2,42,bridge);
    box(x-2,100,5,3,trim);
  }
  for(let x=pos(.32);x<pos(.7);x+=14) box(x,97,2,6,trim);
  box(pos(.3),97,pos(.7)-pos(.3),2,trim);
  box(pos(.3),96,pos(.7)-pos(.3),1,bridge);
  for(const [u,y,r] of [[.31,117,12],[.562,112,8],[.878,110,9]]) {
    const x=pos(u);
    for(let j=0;j<r;j++) box(x-j*.55,y-r+j,1+j*.55,1,night('#fffdf1','#9dc6ff'));
    box(x-8,y+1,13,2,night('#31598d','#ffb455'));
    box(x-5,y+3,9,1,shine);
  }
  // Cycle path and rail.
  const rail=night('#34688b','#102647'), cap=night('#fff7df','#8caadc');
  box(0,143,w,25,night('#f0d09e','#4b5075'));
  box(0,143,w,3,rail);
  box(0,146,w,2,cap);
  for(let x=0;x<w;x+=32) {
    box(x,125,3,19,rail);
    box(x,125,1,18,cap);
    line(x,149,x-13,156,night('#c29f87','#333853'),1);
  }
  for(let y of [126,135]) {
    box(0,y,w,2,rail);
    box(0,y-1,w,1,cap);
  }
  for(let i=0;i<w*.55;i++) box(random()*w,149+random()*19,random()*6,1,night(pick(['#dbb48d','#fff1c5']),'#67668a'));
  box(0,163,w,2,cap);
  // Clusters of leaves are shaded from the upper left.
  function bush(x,y,r) {
    const leaves=night(['#10576b','#177c77','#28a775','#66c767','#a7dd56','#d5ef73'],['#102844','#134057','#195869','#22767e','#489595','#91bda1']);
    oval(x,y,r,r,leaves[0]);
    for(let i=0;i<r*3;i++) {
      const a=random()*Math.PI*2, len=random()*r;
      const dx=Math.sin(a)*len, dy=Math.cos(a)*len;
      const shade=Math.min(4,Math.max(0,round(1.8-(dx+dy)*1.55/r+random()-.5)));
      oval(x+dx,y+dy,2+round(random()*r*.26),2+round(random()*r*.2),leaves[shade]);
      for(let k=0;k<5;k++) box(x+dx+random()*6-4,y+dy+random()*6-4,2,1,leaves[shade+1]);
    }
  }
  for(let j=0;j<8;j++) bush(w-7+random()*12,104+j*7,16);
  if(!small) for(let j=0;j<8;j++) bush(random()*9,103+j*7,17);
  for(let x=0;x<w;x+=9) {
    const distance=Math.abs(x-round(w * bikeX));
    const r=Math.min(22,round(4+random()*7+Math.max(0,distance-w*.19)*.13));
    if(distance < 48) continue;
    bush(x,168,r);
    for(let j=0;j<4;j++) {
      const dx=x+random()*10-5, y=168-r*random();
      box(dx,y,3,2,pick(['#fff6ad','#ffae31','#fffbf0','#ff875b']));
      box(dx+1,y-1,1,2,'#fffbe7');
    }
  }
  oval(round(w * bikeX),156,36,2,night('#82655580','#0e2246aa'));
}

export function initHero(root) {
  const sky = root.querySelector('.coast');
  const rider = root.querySelector('.rider');
  const ctx = rider.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let dark, frame, visible = false;
  function animate(now) {
    drawPelican(ctx, {dark, spin: now / 380, moving: true});
    frame = requestAnimationFrame(animate);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    drawPelican(ctx, {dark});
    if (visible && !reduce.matches) frame = requestAnimationFrame(animate);
  }
  function paint() {
    if (!sky.clientHeight) return;
    dark = document.documentElement.dataset.theme === 'dark';
    paintBay(sky, rider, dark);
    refresh();
  }
  new ResizeObserver(paint).observe(sky);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  }).observe(sky);
  reduce.addEventListener('change', refresh);
  document.addEventListener('themechange', paint);
  paint();
}
