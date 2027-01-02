const { round, max, abs } = Math;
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

export { palettes, buffer, brushes };
