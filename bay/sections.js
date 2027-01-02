import { palettes, brushes, buffer } from './pixels.js';
import { drawPelican } from '../pelican-sprite.js';

const { sin, cos, round, floor, max, min, abs } = Math;
const height = 104;
const periods = { 'ai-news':'dawn', 'pelican-preview':'day', notes:'dawn', arcade:'night', about:'dusk' };

// The horizon is shared, but each subject is anchored separately on narrow screens.
function panorama(canvas, id, dark) {
  const w = canvas.width = round(height * canvas.clientWidth / canvas.clientHeight);
  canvas.height = height;
  const compact = w < 370;
  const rider = id === 'pelican-preview', desk = id === 'notes', arcade = id === 'arcade';
  const period = dark ? 'night' : periods[id];
  const night = period === 'night';
  const p = palettes[period];
  const sky = buffer(w, height);
  const ctx = sky.getContext('2d');
  const { box, oval, line, gradient, glow } = brushes(ctx);
  const shore = rider ? 63 : 71;
  const sunX = round(w * (compact ? .58 : .55));
  const sunY = night || rider ? 25 : 45;
  const subject = round(w * (arcade && compact ? .72 : .755));
  const ink = p.city[0];
  let seed = 652;
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  const pick = list => list[floor(random()*list.length)];

  gradient(w, 0, shore, p.sky);
  if (night) {
    for (let i=0; i<w; i++) {
      const x=random()*w, y=random()*53;
      box(x,y,1,1,pick(['#ffefc4','#d3e4ff88','#fce5ff55']));
      if (i%24 === 0) { box(x-1,y,3,1,'#ffdcbccc'); box(x,y-1,1,3,'#ffe6d6cc'); }
    }
  }
  glow(sunX,sunY,54,p.halo,night?'66':'df');
  glow(sunX,sunY,22,p.halo,'c9');
  oval(sunX,sunY,night ? 9 : 12,night ? 9 : 12,p.sun);
  if (night) oval(sunX-4,sunY-3,8,8,'#354884');

  // Cloud banks with a broken sunlit edge.
  function cloud(x,y,size) {
    const lobes=Array.from({length:32},()=>{
      const u=random()*2-1;
      const radius=(.06+random()*.18)*size;
      return [x+u*size,y-(1-abs(u))*size*random()*.25,radius];
    });
    for (let col=round(x-size*1.25);col<x+size*1.25;col++) {
      let top=y;
      for(const [u,v,r] of lobes) {
        if(abs(col-u)<r) top=min(top,v-Math.sqrt(r*r-(col-u)**2)*.78);
      }
      for(let row=round(top);row<y;row++) {
        const edge=(row-top)/(size*.4)+.07*sin(col*.44+row*.31)+random()*.07;
        box(col,row,1,1,p.cloud[edge<.13?4:edge<.32?3:edge<.6?2:1]);
      }
    }
    for(let i=0;i<24;i++) box(x+(random()*2-1)*size,y+random()*6,random()*13,1,pick(p.cloud));
  }
  cloud(w*.10,20,45);
  cloud(w*.35,40,34);
  cloud(w*.98,26,compact?38:59);
  cloud(w*.69,37,20);
  for (let i=0;i<w/4;i++) box(random()*w,34+random()*21,1+random()*18,1,pick(p.cloud)+'80');

  for(let layer=0;layer<3;layer++) {
    for(let x=0;x<w;x++) {
      const y=shore-12+layer*4+3*sin(x*.07+layer)+2*sin(x*.22)+random()*2;
      box(x,y,1,shore-y+1,p.hills[layer]);
    }
  }
  function tower(x,h,r,type) {
    const y=shore-h, face=pick(p.city.slice(0,3));
    for(let j=0;j<h;j++) {
      const k=type===1?max(1,round(r*sin(1.93*j/h)**.66)):type===2?min(r,1+floor(j/4)):r;
      box(x-k,y+j,2*k+1,1,face);
      box(x-k,y+j,k,1,p.city[2]);
      if (j%3===0) {
        box(x-k,y+j,k*2,1,ink+'99');
        for(let a=1-k;a<k;a+=2) if(random()<.49) box(x+a,y+j,1,1,pick(p.light));
      }
      if (type) box(x-k,y+j,1,1,p.light[0]);
      if(type===1) box(x-k*.5,y+j,1,1,p.city[4]);
    }
    if(type===2) {
      line(x,y-5,x,y+1,ink);
      box(x,y-5,1,1,'#ff8886');
    }
  }
  for(let x=0;x<w+6;x+=5) {
    const nearSubject=(rider || id==='about') && abs(x-subject)<44;
    const range=abs(x-sunX)<32 || nearSubject ? 4 : x>w*.69 || x<w*.37 ? 21 : 12;
    tower(x,round(4+random()*range),2+floor(random()*3),0);
  }
  for(const [f,h,r,type] of [[.24,45,6,1],[.32,31,5,0],[.72,33,5,0],[.78,54,6,1],[.84,41,6,2],[.93,35,4,2]]) {
    if (f<.34 && compact) continue;
    if (f>.7 && (rider || id==='about')) {
      if (f===.93) tower(round(f*w),43,6,1);
      if (f===.84 && !compact) tower(round(.88*w),28,5,0);
      continue;
    }
    tower(round(f*w),h,r,type);
  }
  for(let x=0;x<w;x+=7) tower(x,round(4+random()*6),4,0);
  const bridge=round(w*.43);
  for(const x of [bridge-18,bridge+18]) {
    for(let j=-4;j<=4;j++) line(x,shore-16,x+j*4,shore-3,p.light[0]+'c0');
    box(x-1,shore-18,3,18,ink);
    box(x,shore-18,1,18,p.light[1]);
  }
  box(bridge-38,shore-3,76,2,ink);
  box(bridge-38,shore-4,76,1,p.light[1]);
  box(0,shore-1,w,1,ink);
  gradient(w,shore,height,p.sea);
  for(let y=0;y<height-shore;y++) {
    ctx.globalAlpha=.59-y*.013;
    for(let x=0;x<w;x+=7) {
      ctx.drawImage(sky,x+round((random()-.5)*y*.57),shore-1-y,7,1,x,y+shore,7,1);
    }
    ctx.globalAlpha=1;
    for(let i=0;i<6;i++) box(sunX+(random()-.5)*(10+y),y+shore,1+random()*7,1,p.tint+'b0');
    for(let i=0;i<w/13;i++) box(random()*w,y+shore,random()*6,1,pick(p.light)+'88');
  }
  for(const [dx,y] of [[-40,24],[-29,19],[-18,24],[-50,30]]) {
    const x=sunX+dx;
    line(x-3,y-1,x,y+1,ink); line(x,y+1,x+3,y-2,ink);
  }

  // A single cached landscape, with small animated details drawn on top.
  const main = canvas.getContext('2d', { alpha:false });
  main.imageSmoothingEnabled=false;
  const paint = brushes(main);
  const animations = [];
  function shrubs(x,y,r) {
    for (let j=0;j<8;j++) {
      const u=j/8, cx=x+(x>0?-1:1)*u*r, cy=y-r*(1-u)*.47;
      const size=5+r*.18;
      oval(cx,cy,size,size,p.leaves[0]);
      for (let i=0;i<55;i++) {
        const a=random()*6.28, d=size*Math.sqrt(random());
        const dx=cx+d*cos(a), dy=cy+d*sin(a);
        const shade=max(0,min(3,round(1-(dy-cy)/size*2+random()-.5)));
        oval(dx,dy,1+random()*2,1+random(),p.leaves[shade]);
        box(dx,dy-2,2,1,p.leaves[shade+1]);
        if (random()<.09) {
          box(dx,dy,2,2,pick(['#f78589','#ffbd67','#ff778f']));
          box(dx,dy-1,1,1,'#ffe69c');
        }
      }
    }
  }
  if (rider || id==='about') {
    const base=rider ? 86 : 92;
    gradient(w,base,height,p.road.slice().reverse());
    for(let x=0;x<w;x+=24) {
      box(x,base-15,2,16,p.rail[0]); box(x,base-15,1,15,p.rail[2]);
      line(x,base,x+11,base+6,p.rail[0]+'88');
      if (rider) box(x,99,15,1,p.road[2]);
    }
    for(const y of [base-15,base-8]) {
      box(0,y,w,3,p.rail[0]); box(0,y,w,1,p.rail[2]);
    }
    if (rider) {
      const sprite=buffer(66,54);
      animations.push(t=>{
        const x=subject+round(7*sin(.8*t));
        paint.oval(x,93,34,2,'#10153177');
        drawPelican(sprite.getContext('2d'),{ spin:t*2, dark:night, moving:t>0 });
        main.drawImage(sprite,x-33,40);
      });
    } else {
      bench(subject);
    }
    shrubs(w+6,108,compact?23:54);
    shrubs(0,112,compact?24:69);
  } else if (desk) {
    study(subject);
  } else if (arcade) {
    arcadeHall(subject);
  } else {
    const x=round(.666*w);
    for(let j=0;j<17;j++) box(x-1-round(j*.64),66+j,1+round(j*.64),1,'#fff8d9');
    for(let j=0;j<12;j++) box(x+2,71+j,round(j*.52),1,'#ffe8b2');
    box(x,65,1,20,ink); box(x-12,84,22,2,ink); box(x-10,86,18,1,ink);
    box(x-22,88,32,1,'#fff4d699');
    shrubs(w+4,109,compact?32:54);
    shrubs(0,112,compact?30:68);
  }
  const glints=Array.from({length:floor(w/4)},()=>[random()*w,shore+random()*(rider?6:18),random()*7]);
  return t=>{
    main.drawImage(sky,0,0);
    if (!desk && !arcade) for(const [x,y,a] of glints) {
      if(sin(a+t*2)>.74) paint.box(x,y,2,1,'#fff9ddc0');
    }
    for(const draw of animations) draw(t);
  };

  function bench(x) {
    const wood='#492345', edge='#f59768', steel='#191a39';
    oval(x,98,43,2,'#2b173099');
    for(const d of [-1,1]) {
      box(x+d*26,71,3,26,steel);
      box(x+d*26,70,3,1,edge);
    }
    // Two silhouettes facing the water.
    oval(x-9,63,9,10,steel);
    box(x-16,55,14,12,steel);
    box(x-18,59,3,5,edge);
    box(x-12,52,6,2,steel);
    line(x-8,54,x-5,50,steel,2);
    oval(x-9,81,14,12,'#222342');
    box(x-15,71,13,3,'#df6464');
    line(x-16,72,x-22,79,edge);
    box(x+12,61,1,7,steel);
    oval(x+12,60,2,2,'#ffe990');
    box(x+3,66,19,13,steel);
    box(x+5,65,15,12,'#ffdaaa');
    box(x+6,67,14,10,'#9488ac');
    box(x+9,70,6,1,steel); box(x+9,72,6,1,steel);
    box(x+6,79,13,9,steel);
    for(const y of [79,85,91]) {
      box(x-30,y,62,5,wood); box(x-30,y,62,1,edge);
      for(const d of [-1,1]) box(x+d*26,y+2,1,1,edge);
    }
  }

  function study(x) {
    const wood='#32243e';
    box(0,0,w,93,night?'#16284660':'#26578382');
    for(let i=0;i<w;i++) {
      const u=random()*w, v=random()*89;
      line(u,v,u-1,v+3,'#d3ffff66');
      box(u,v+3,1,1,'#ddfcff80');
    }
    for(let u=x+51;u>-10;u-=119) {
      box(u,0,7,95,'#19203c'); box(u,0,1,95,'#826076');
    }
    box(0,88,w,5,'#221a30');
    gradient(w,93,height,['#eb9962','#64364e']);
    for(let j=0;j<w/4;j++) box(random()*w,94+random()*10,random()*19,1,'#47192c66');
    // Desk lamp, notebook computer and a steaming ceramic mug.
    const lamp=x-49;
    if (!compact) {
      line(lamp-14,91,lamp-27,63,wood,4);
      line(lamp-27,63,lamp-6,42,wood,4);
      box(lamp-25,91,26,4,wood);
      glow(lamp,61,49,'#ffbb69','f0');
      for(let j=0;j<16;j++) box(lamp-j*.63,41+j,9+j*1.25,1,'#48233c');
      box(lamp-8,56,26,2,'#fff5b6');
      oval(lamp+4,59,5,3,'#ffea95');
      for(let i=0;i<3;i++) {
        box(lamp-6+i*2,89-5*i,26,5,wood);
        box(lamp-5+i*2,90-5*i,23,3,'#ffc581');
      }
    }
    box(x-35,47,70,47,'#151933'); box(x-34,46,68,1,'#9888a6');
    box(x-31,51,62,38,'#243356');
    box(x-31,51,62,4,'#505588');
    for(let i=0;i<3;i++) box(x-29+i*3,52,2,2,['#f8838a','#ffcf73','#80e8b0'][i]);
    for(let i=0;i<10;i++) {
      const u=x-23+3*(i%4), y=58+i*3;
      box(x-28,y,2,1,'#7583a7');
      box(u,y,7,1,'#df89bf');
      box(u+9,y,5+random()*16,1,pick(['#ffcc85','#65caef','#9fe2ad']));
    }
    box(x-41,93,82,3,'#9692ac'); box(x-37,96,74,1,wood);
    box(x-6,93,12,1,'#32243e');
    const cup=x+45;
    box(cup+12,83,7,8,wood); box(cup+13,85,4,4,'#be796f');
    box(cup-1,80,15,15,wood); box(cup,80,13,14,'#efab68'); box(cup,80,4,13,'#ffe2aa');
    box(cup,80,13,1,'#fff0b6');
    animations.push(t=>{
      for(let j=0;j<11;j++) paint.box(cup+6+2*sin(t*2+j*.6),77-j,2,1,'#fffde999');
      for(let i=0;i<w/7;i++) {
        const y=(i*83+t*36)%89, u=(i*71-y*.32)%w;
        if(u<x-80 || u>x+70) paint.line(u,y,u-1,y+3,'#d3ffff77');
      }
    });
  }

  function arcadeHall(x) {
    gradient(w,80,height,['#61399b','#120e36']);
    for(let i=0;i<w;i+=26) line(i,80,i+(i-x)*.33,104,'#bc6ff6');
    for(const y of [81,84,89,96]) box(0,y,w,1,'#8864ce');
    for(const i of [-1,1,0]) {
      const u=x+i*48, y=i===0?9:22;
      const neon=['#40f6ff','#ff70cc','#ffba4b'][i+1];
      const shell='#100f2e';
      glow(u,y+25,48,neon,'66');
      box(u-23,y,46,96-y,shell);
      box(u-23,y,46,2,neon); box(u-23,y,2,96-y,neon);
      box(u+21,y,2,96-y,neon);
      box(u-18,y+4,36,9,neon);
      for(let k=-15;k<16;k+=5) line(u+k,y+10,u+k+3,y+6,shell,2);
      box(u-18,y+17,36,28,'#36386d'); box(u-16,y+19,32,24,'#191540');
      const icon=[['0100010','1111111','1011101','1111111','0101010'],
        ['0110110','1111111','1111111','0111110','0011100'],
        ['0001000','0011100','1111111','0111110','0100010']][i+1];
      icon.forEach((row,j)=>[...row].forEach((bit,k)=>{
        if(bit==='1') box(u-10+3*k,y+23+3*j,3,3,neon);
      }));
      box(u-23,y+49,46,9,'#58508a'); box(u-23,y+57,46,2,neon);
      box(u-11,y+46,2,8,shell); oval(u-10,y+46,3,3,'#ff5783');
      for(let j=0;j<3;j++) box(u+j*6+1,y+51,4,2,neon);
      box(u-4,y+63,8,10,'#322252'); box(u-2,y+65,4,1,neon);
      animations.push(t=>paint.glow(u,y+31,21,neon,sin(t*2+i)>.3?'68':'32'));
    }
  }
}

// Pause when the artwork leaves the viewport. Reading pages settle after a brief intro.
export function mountVista(header) {
  if (!header || header.querySelector('canvas')) return;
  const canvas=document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  header.prepend(canvas);
  const id=header.parentElement.id;
  const motion=header.querySelector('.pelican-motion');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let visible=false, timer, render, key, tick=0;
  function update() {
    clearInterval(timer);
    if (!visible || document.hidden || !canvas.clientWidth || !canvas.clientHeight) return;
    const dark=document.documentElement.dataset.theme==='dark';
    const size=[canvas.clientWidth,canvas.clientHeight,dark].join('/');
    if (size!==key) {
      key=size;
      render=panorama(canvas,id,dark);
    }
    const paused=reduce.matches || motion?.getAttribute('aria-pressed')==='true';
    render(reduce.matches ? 0 : tick/16);
    if (paused || (!motion && tick>=72)) return;
    timer=setInterval(()=>{
      render(++tick/16);
      if (!motion && tick>=72) clearInterval(timer);
    },1000/16);
  }
  if (motion) new MutationObserver(update).observe(motion,{attributes:true,attributeFilter:['aria-pressed']});
  new ResizeObserver(update).observe(canvas);
  new IntersectionObserver(([entry])=>{ visible=entry.isIntersecting; update(); }).observe(canvas);
  document.addEventListener('visibilitychange',update);
  document.addEventListener('themechange',update);
  reduce.addEventListener('change',update);
}
