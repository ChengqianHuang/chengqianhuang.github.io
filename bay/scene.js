// Distances are compressed along the bay. Everything is drawn at the same
// integer resolution, including the reflections sampled from the skyline.
import { drawPelican } from '../pelican-sprite.js';

const { sin, cos, floor, round, PI, abs, pow, min, max } = Math;
const tau = PI * 2, H = 360, shore = 211;
const palettes = {
  night: {
    sky: ['#080f32','#172865','#384d9a','#9669ae','#ff9b81'],
    cloud: ['#242965','#3b3d83','#62539d','#9370bb','#d986b3'],
    hills: ['#695197','#433f80','#232e68'], sea: ['#5b5ca2','#243f8a','#0b285d'],
    city: ['#171b49','#252660','#2d3982','#454a95','#7869ab'],
    light: ['#ffbf74','#ffdf93','#f99885','#69c8ff','#96faff'],
    leaves: ['#060f23','#0c1c34','#11344a','#1a5260','#368777'],
    road: ['#302744','#584565','#987487'], rail: ['#10152f','#37315c','#8477aa'],
    sun: '#fff5cc', halo: '#9acfff', sunX: .586, sunY:85, tint:'#ffb573'
  },
  dusk: {
    sky:['#322867','#784f99','#e57c91','#ffad70','#ffe788'],
    cloud:['#633c78','#9e4c7d','#eb6f72','#ffac65','#ffe6a3'],
    hills:['#e18479','#ac5273','#754270'], sea:['#ffac70','#b25a85','#48407a'],
    city:['#342457','#532e66','#74407a','#ad567d','#e68c83'],
    light:['#ffc16b','#fff1ad','#ffa285','#ffd582','#ff9663'],
    leaves:['#191534','#322242','#534154','#9d5555','#e28c58'],
    road:['#673855','#b36569','#f7b279'],rail:['#281e41','#6b4058','#ffae6a'],
    sun:'#fff9bb',halo:'#ffbe44',sunX:.49,sunY:157,tint:'#ffe880'
  },
  dawn: {
    sky:['#3c659e','#819bcc','#eeb7ce','#ffd7ae','#fff2c6'],
    cloud:['#777baf','#ab89bb','#edafc7','#ffcfbd','#fff1d0'],
    hills:['#e8adad','#b08bab','#726da4'],sea:['#ffc7bc','#9a9bcb','#3e74a7'],
    city:['#384377','#50578c','#7575b4','#aa92c1','#e5b5bf'],
    light:['#ffd9aa','#fff2ba','#ffb592','#f0c6c6','#fff0d6'],
    leaves:['#151d42','#25335b','#345370','#4a8284','#a4b682'],
    road:['#836577','#be8890','#ffd7aa'],rail:['#363356','#766187','#ffd6ab'],
    sun:'#fffde8',halo:'#ffe792',sunX:.43,sunY:147,tint:'#fff7d7'
  },
  day: {
    sky:['#1867b2','#378eee','#75c9ff','#baedff','#fff8cf'],
    cloud:['#689fdf','#8cc5fb','#b8e1ff','#e3f4ff','#fffdf0'],
    hills:['#83cadd','#5faacc','#4186af'],sea:['#67cdec','#258ed0','#135880'],
    city:['#1c4678','#2b649c','#438fc0','#7dbde5','#b0dcf5'],
    light:['#d8f8ff','#ffe7ac','#80b8eb','#97e4ff','#dceafe'],
    leaves:['#082743','#074859','#0b7770','#3baf6a','#aae461'],
    road:['#887980','#c7ac95','#ffe0ad'],rail:['#1d3950','#3a6490','#ffedca'],
    sun:'#fffdeb',halo:'#fff3a8',sunX:.44,sunY:91,tint:'#fffacb'
  }
};

function buffer(w,h) {
  const c = document.createElement('canvas');
  c.width=w; c.height=h;
  return c;
}

function brushes(ctx) {
  const box = (x,y,w,h,color) => {
    ctx.fillStyle=color;
    ctx.fillRect(round(x),round(y),round(w),round(h));
  };
  function line(x,y,u,v,c,size=1) {
    const n=max(1,round(max(abs(x-u),abs(y-v))));
    for(let i=0;i<=n;i++) box(x+(u-x)*i/n,y+(v-y)*i/n,size,size,c);
  }
  function oval(x,y,a,b,c) {
    b=max(1,round(b));
    for(let j=-b;j<=b;j++) {
      const r=round(a*Math.sqrt(1-j*j/(b*b)));
      box(x-r,y+j,2*r+1,1,c);
    }
  }
  function glow(x,y,r,c,alpha='88') {
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,c+alpha); g.addColorStop(1,c+'00');
    box(x-r,y-r,r*2,r*2,g);
  }
  function gradient(width,from,to,colors) {
    const g=ctx.createLinearGradient(0,from,0,to);
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    box(0,from,width,to-from,g);
  }
  return {box,line,oval,glow,gradient};
}

export function scene(canvas,period) {
  const W = canvas.width = max(120,round(H*canvas.clientWidth/canvas.clientHeight));
  canvas.height=H;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.imageSmoothingEnabled=false;
  const p=palettes[period], night=period==='night', day=period==='day', slim=W<330;
  const compact=W<245;
  const sx=round(W*(compact && !night ? .5 : p.sunX)), sy=compact ? (night||day?99:130) : p.sunY;
  const r=compact?12:night?16:20;
  let seed=719;
  const random=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const pick=a=>a[floor(random()*a.length)];
  const noise=Array.from({length:8192},()=>random());
  const n=i=>noise[i&8191];
  const layer=(height=H)=>buffer(W+32,height);
  const sky=layer(), cloud=layer(shore), city=layer(shore+2), plants=layer(), path=layer();
  const sprite=buffer(66,54);
  const horizon=buffer(W,shore);
  const source=horizon.getContext('2d',{alpha:false});
  const rim=p.light[1], ink=p.city[0], white=p.light[0];
  const stars=[];
  {
    const {box,oval,glow,gradient}=brushes(sky.getContext('2d'));
    gradient(W+32,0,shore+2,p.sky);
    gradient(W+32,shore,294,p.sea);
    if(night) {
      for(let i=0;i<W*2.4;i++){
        const x=random()*W,y=random()*172;
        if (Math.hypot(x-sx,y-sy)<r*1.8) continue;
        if (random()<.055) stars.push([x,y,i]);
        box(x,y,1,1,pick(['#cedfff55','#decfff33','#dbe9ff99','#fff4d588']));
      }
      // A fine band of stardust cut through the upper atmosphere.
      for(let i=0;i<W*4;i++){
        const x=random()*W, y=152-x/W*164+(random()+random()+random()-1.5)*46;
        box(x,y,1,1,'#c7caff26');
      }
    }
    glow(sx,sy,r*6,p.halo,night?'54':'b5');
    glow(sx,sy,r*2,p.halo,'b0');
    oval(sx,sy,r,r,p.sun);
    if(night) for(let i=0;i<17;i++) {
      const a=random()*tau, d=random()*r*.79;
      oval(sx+cos(a)*d,sy+sin(a)*d,1+random()*2,1,'#eab4824d');
    }
  }

  // Paint banks of cumulus once. Height, tiny ragged edges and rim lighting
  // are sampled separately so the lit edge follows each lobe.
  {
    const {box}=brushes(cloud.getContext('2d'));
    function bank(cx,base,scale) {
      const lobes=[];
      for(let i=0;i<42;i++){
        const u=random()*2-1;
        const a=scale*(.1+random()*.24);
        lobes.push([cx+u*scale,base-scale*(1-abs(u))*(.09+random()*.24),a]);
      }
      for(let x=max(0,round(cx-scale*1.3));x<min(W+32,cx+scale*1.3);x++) {
        let y=base;
        for(const [a,b,rad] of lobes) {
          if(abs(a-x)<rad) y=min(y,b-Math.sqrt(rad*rad-(x-a)**2)*.84);
        }
        const top=round(y+n(x)*.9+sin(x*.65)*.5);
        const height=round(base-top);
        for(let j=0;j<height;j++) {
          const v=top+j;
          const light=1-j/(.34*scale+1)+.23*sin(x*.08+v*.12)+.16*sin(x*.21-v*.33)
            +.08*sin(x*.72+v*.51)+n(x+v*37)*.14;
          const index=light>.9?4:light>.65?3:light>.38?2:light>.03?1:0;
          box(x,v,1,1,p.cloud[index]);
        }
      }
      for(let i=0;i<27;i++) {
        const u=random()*2-1;
        const size=scale*(.02+random()*.105);
        const y=round(base-size*(1+random()*.75));
        const cx2=round(cx+scale*u);
        for(let j=0;j<size*1.35;j++) {
          const dx=round(Math.sqrt(size*size-(j-size)**2));
          box(cx2-dx,y+j,2*dx,1,p.cloud[max(0,3-floor(j/size*3))]);
        }
      }
      for(let i=0;i<scale*1.6;i++){
        const dx=(random()-.5)*scale*2.6;
        box(cx+dx,base+random()*9-4,1+random()*scale*.17,1,pick(p.cloud.slice(0,3)));
      }
    }
    if(!compact) {
      bank(W*.04,128,106);
      bank(W*.28,139,53);
      bank(W*.93,134,100);
      bank(W*.74,151,56);
      bank(W*.34,85,27);
    } else { bank(-3,155,57); bank(W+22,154,58); }
    for(let i=0;i<W*.38;i++){
      const x=random()*(W+32),y=153+random()*42;
      box(x,y,random()*36,1,pick(p.cloud)+'55');
    }
  }

  const wheelX=round(W*(compact ? .19 : .151))+16, wr=min(33,round(W*.063)), wy=shore-wr-7;
  {
    const {box,line,oval,glow}=brushes(city.getContext('2d'));
    const glass=p.city;
    for(let j=0;j<3;j++) for(let x=0;x<W+32;x++) {
      const f=x/W;
      const peak=sin(f*19+j*3)*10+sin(f*37+j)*4+sin(x*.24)*2+n(x)*2;
      box(x,162+j*13+peak,1,60,p.hills[j]);
    }
    function tower(x,h,b,style) {
      const y0=shore-h;
      const bright=style==='spire'||style==='bamboo';
      const left=x>sx+16;
      const face=bright?glass[2]:pick(glass.slice(0,3));
      const k=2+floor(random()*3);
      if(style==='mast') {
        box(x-2,y0-5,5,5,ink);
        line(x,y0-12,x,y0,ink);
        box(x,y0-12,1,1,'#ff805a');
      }
      for(let j=0;j<h;j++) {
        const t=j/h, y=y0+j;
        let a=b;
        if(style==='bamboo') a=round(b*pow(sin(t*2.16),.58));
        if(style==='spire') a=round(b*min(3.8*t,.6+.4*t));
        if(style==='steps' && t<.22) a=b-(t<.09?3:1);
        a=max(1,a);
        box(x-a,y,2*a+1,1,ink);
        box(x-a+1,y,2*a-1,1,face);
        box(left?x-a:x,y,a,1,glass[bright?3:2]);
        if(j%k===0) {
          box(x-a,y,2*a,1,ink+'99');
          for(let dx=-a+1;dx<a;dx+=2)
            if(random()<(night ? .58 : .29)) box(x+dx,y,1,1,pick(p.light));
        }
        if(bright) {
          for(const rib of [-.95,-.62,0,.58,.97]) box(x+rib*a,y,1,1,rib<0?p.light[3]:glass[4]);
          if(j%17===0) box(x-a,y,2*a,1,white);
        } else if(style==='bands' && j%6===0) box(x-a,y,2*a,1,glass[4]);
        box(left?x-a:x+a,y,1,1,bright?rim:glass[4]);
      }
      if(bright) {
        box(x,y0-1,1,2,'#ff715e'); glow(x,y0,6,'#ff86ae');
      }
    }
    for(let x=0;x<W+32;x+=4){
      const y=shore-8-random()*24;
      box(x,y,6,42,pick(p.city.slice(2,5)));
      for(let j=0;j<8;j++) box(x+random()*5,y+random()*(shore-y),1,1,white);
    }
    for(let x=0;x<W+32;x+=7+floor(random()*6)) {
      const u=(x-16)/W;
      const high=(u<.34||u>.65) && abs(u-.15)>.065;
      tower(x,round(8+random()*(high?43:12)),3+floor(random()*5),pick(['bands','steps','mast','plain']));
    }
    const buildings=compact?[[.75,93,7,'spire'],[.88,60,6,'bamboo']]:
      [[.045,56,8,'bands'],[.234,92,10,'bamboo'],[.276,63,8,'steps'],[.31,52,8,'bands'],
      [.697,62,8,'bands'],[.742,78,8,'steps'],[.797,126,11,'spire'],[.845,62,7,'mast'],[.88,76,7,'mast'],[.94,49,7,'bands']];
    for(const [x,h,b,s] of buildings) tower(round(x*W)+16,h,slim?max(4,b-3):b,s);
    for(let x=0;x<W+32;x+=9) tower(x,round(5+random()*15),5,'bands');
    for(let x=0;x<W+32;x+=2) {
      oval(x,shore-2,4,2+random()*3,ink);
      box(x,shore-2-random()*3,random()*3,1,pick(p.light));
    }
    box(0,shore-1,W+32,2,ink);
    // The fan cables meet the deck on both sides of the main channel.
    const span=round(min(126,W*(compact ? .23 : .19))), mid=16+round(W*.5);
    const bridge=night?'#8cdfff':p.light[0];
    for(const x of [mid-round(span/2),mid+round(span/2)]) {
      const height=round(max(24,span*.36));
      for(let i=1;i<=9;i++) for(const d of [-1,1]) {
        line(x,shore-height+i*height*.04,x+d*span*.05*i,shore-6,bridge+'bf');
      }
      box(x-2,shore-height,5,height,ink);
      box(x-1,shore-height-1,2,height,bridge);
      glow(x,shore-height,4,bridge);
    }
    box(mid-span,shore-6,span*2,3,ink);
    box(mid-span,shore-6,span*2,1,bridge);
    for(let x=mid-span;x<mid+span;x+=4) box(x,shore-7,1,1,rim);
  }

  // Promenade. Near plants move more than the background when looking around.
  {
    const {box,gradient,line}=brushes(path.getContext('2d'));
    const [shadow,middle,lit]=p.road;
    gradient(W+32,283,H,[lit,middle,shadow,shadow]);
    box(0,282,W+32,3,p.rail[0]); box(0,285,W+32,1,p.rail[2]);
    for(let y of [291,301,316,337]) {
      box(0,y,W+32,1,shadow+'b0'); box(0,y+1,W+32,1,lit+'65');
    }
    for(let i=0;i<W*2;i++) box(random()*(W+32),286+random()*52,random()*6,1,random()<.5?lit+'99':shadow+'77');
    for(let y of [251,263,275]) {
      box(0,y,W+32,y===251?4:2,p.rail[0]); box(0,y,W+32,1,p.rail[2]);
    }
  }
  {
    const {box,oval,line}=brushes(plants.getContext('2d'));
    function tuft(x,y,r,flower) {
      oval(x,y,r,r*.7,p.leaves[0]);
      for(let i=0;i<r*5;i++) {
        const a=random()*tau, length=r*Math.sqrt(random());
        const dx=cos(a)*length, dy=sin(a)*length*.8;
        const dark=round(min(3,max(0,1.3-dy/r*2+random()-.5)));
        const xx=round(x+dx),yy=round(y+dy);
        oval(xx,yy,1+random()*4,1+random()*3,p.leaves[dark]);
        for(let j=0;j<5;j++) box(xx-3+random()*6,yy-3+random()*3,1+random()*2,1,p.leaves[dark+1]);
        if(flower&&random()<.09) {
          box(xx,yy,3,2,pick(['#f49676','#ffa334','#977bff','#ed649a']));
          box(xx+1,yy-1,1,2,'#ffe8a6');
        }
      }
    }
    for(let x=0;x<W+42;x+=9) {
      const r=12+random()*9+24*pow(abs((x-16)/W-.5)*2,3);
      tuft(x,353,r,true);
    }
    for(const d of [1,-1]) {
      const edge=d===1?15:W+17;
      for(let k=0;k<9;k++) tuft(edge+d*(random()-.45)*24,248+k*10,16+random()*15,true);
      if(!compact) {
        // Canopy silhouettes along the top corners.
        line(edge-d*22,100,edge+d*30,31,p.leaves[0],4);
        line(edge-d*22,76,edge+d*19,67,p.leaves[0],2);
        for(let j=0;j<6;j++) tuft(edge+d*(j*4-5),76-j*6,7+random()*10,false);
        for(let i=0;i<30;i++){
          const j=random();
          tuft(edge+d*(j*W*.145-16),91-119*Math.sqrt(j)+random()*25,10+random()*16,false);
        }
      }
    }
  }
  const sparkles = [];
  function burst(x,y,t) {
    const color=pick(['#ff82a4','#ffd475','#62f5fe','#ca96ff']);
    for(let i=0;i<45;i++) {
      const angle=random()*tau, speed=5+random()*38;
      sparkles.push({x:x*W,y:y*H,vx:speed*cos(angle),vy:speed*sin(angle),color,t});
    }
    if(sparkles.length>225) sparkles.splice(0,45);
  }
  const {box,oval,line,glow}=brushes(ctx);
  const glints=Array.from({length:W},()=>[random()*W,random(),random()*6]);
  function render(t,look,moving) {
    const cityShift=round(look*4)-16;
    ctx.drawImage(sky,0,0);
    for(const [x,y,i] of stars) {
      if(sin(i+2*t)>.72) {
        box(x-1,y,3,1,'#fff6ca');box(x,y-1,1,3,'#e2ebff');
      }
    }
    const drift=round(look*2+sin(t*.06)*9)-16;
    if (night && t%12 < 1.4) {
      const phase=t%12/1.4;
      const x=W*.45-93*phase,y=34+56*phase;
      ctx.globalAlpha=sin(phase*PI);
      for(let i=0;i<27;i++) box(x+i,y-i*.6,1,1,i<6?'#fff4cd':'#9deaff7a');
      glow(x,y,5,'#b1eaff');
      ctx.globalAlpha=1;
    }
    ctx.drawImage(cloud,drift,0);
    const gull=night?'#ffd8b8':'#243559';
    for(let j=0;j<6;j++) {
      const x=(W*.35+t*4+13*j)%(W+80)-40, y=116+sin(t*.9+j)*3+n(j)*15;
      const dy=-1.5+sin(t*4+j)*1.5;
      line(x-3,y+dy,x,y,gull);line(x,y,x+3,y+dy,gull);
    }
    ctx.drawImage(city,cityShift,0);
    const cx=wheelX+cityShift;
    const wheel=night?'#ffb6e5':p.sun;
    for(let d of [-1,1]) line(cx,wy,cx+d*wr*.55,shore-2,ink,3);
    for(let i=0;i<24;i++) {
      const a=i*tau/24+t*.098;
      const x=cx+cos(a)*wr, y=wy+sin(a)*wr;
      if(i%2===0) line(cx,wy,x,y,wheel+'99');
      line(x,y,cx+cos(a+tau/24)*wr,wy+sin(a+tau/24)*wr,wheel);
      box(x-1,y-1,3,2,i%2?wheel:p.light[3]);
      if (night) glow(x,y,compact?2:5,wheel,'75');
    }
    oval(cx,wy,2,2,wheel);
    // Refract short, uneven strips of the actual skyline, wheel and moving clouds.
    source.drawImage(canvas,0,0);
    for(let j=0;j<72;j++) {
      const depth=j/72;
      ctx.globalAlpha=.69-.54*depth;
      for(let x=0;x<W;) {
        const size=round(7+n(x+j*97)*24+depth*10);
        const dx=round((sin(j*1.37+x*.05+t*2)+sin(j*.32-t*3+x*.17))*(1.2+depth*5));
        ctx.drawImage(horizon,x+dx,shore-1-round(j*2.1+sin(j+t*2)*min(j,3)),size,1,x,shore+j,size,1);
        x+=size;
      }
    }
    ctx.globalAlpha=1;
    for(const [x,f,a] of glints) {
      const y=shore+f*69;
      const v=sin(a+t*2+f*5);
      if(v>.02) box(x+v*3,y,v*6+1,1,day?'#ebffff9c':'#afaaff7a');
      const offset=(x/W-.5)*(6+f*92);
      if(v>-.3) box(sx+offset+v*3,y,1+(v+.5)*6,1,p.tint+'b0');
    }
    for(let i=0;i<2;i++) {
      const x=((i ? .73 : .76)*(W+80)+t*(i?3:5))%(W+80)-40;
      const y=(i?231:242)+sin(t*1.8)*.6;
      const X=i?W-x:x;
      box(X+(i?-2:-22),y+1,20,1,'#e6ebff66');
      if(i) {
        for(let j=0;j<13;j++) box(X-j*.58,y-15+j,1+j*.58,1,night?'#aaa8dd':'#fff6db');
      } else {
        box(X-11,y-5,21,4,p.light[0]); box(X-6,y-8,12,3,p.light[0]);
        for(let k=-8;k<=8;k+=4) box(X+k,y-4,2,2,ink);
        box(X,y-10,1,2,white);
      }
      box(X-13,y-1,i?18:27,2,ink);box(X-10,y+1,i?13:22,1,rim);
    }
    for(let j=sparkles.length-1;j>=0;j--){
      const f=sparkles[j], age=t-f.t;
      if(age>1.6) {sparkles.splice(j,1);continue;}
      const x=f.x+f.vx*age,y=f.y+f.vy*age+age*age*19;
      ctx.globalAlpha=1-age/1.6; glow(x,y,4,f.color);box(x,y,1,1,p.sun);
    }
    ctx.globalAlpha=1;
    const railShift=round(look*9)-16;
    ctx.drawImage(path,railShift,0);
    const speed=26;
    for(let x=round(look*9-(t*speed)%48)-48;x<W+3;x+=48) {
      box(x,250,4,36,p.rail[0]); box(x+1,250,1,35,p.rail[2]);
      box(x-1,249,6,2,p.rail[1]); box(x-1,249,6,1,p.rail[2]);
      line(x,286,x+13,294,p.rail[0]+'66');
      line(x,292,x+5,301,p.road[0]+'88');
      line(x+13,302,x+22,316,p.road[0]+'88');
      box(x,321,22,2,p.road[2]);
    }
    for(const y of [251,263,275]) {
      box(0,y,W,y===251?4:2,p.rail[0]); box(0,y,W,1,p.rail[2]);
    }
    const scale=compact?1:1.23;
    const bx=round(W*.5+sin(t*.33)*min(32,W*.065)+look*6);
    oval(bx,308,scale*35,3,'#0a122970');
    drawPelican(sprite.getContext('2d'),{spin:(t*speed+sin(t*.33)*min(32,W*.065))/(10*scale),dark:!day,moving});
    ctx.drawImage(sprite,bx-round(33*scale),308-round(54*scale),round(66*scale),round(54*scale));
    ctx.drawImage(plants,round(look*14)-16,0);
    if(!day) for(let j=0;j<W/7;j++) {
      const x=n(j)*W+4*sin(t*.8+j),y=295+n(j+500)*58+sin(t+j)*4;
      if(abs(x-bx)<48||sin(t*1.4+j*3)<0)continue;
      glow(x,y,5,'#ffbd44');box(x,y,1,1,'#fff198');
    }
  }
  return {render,burst};
}
