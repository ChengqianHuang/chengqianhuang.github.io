// A west-to-east pixel panorama. Distances are compressed to keep the bay
// open behind the rider and preserve the landmark silhouettes on phones.
export function drawShenzhen(canvas, dark, compact = false) {
  const pixel = compact ? 1 : canvas.clientWidth > 640 ? 1.65 : 1.3;
  const w = canvas.width = Math.round(canvas.clientWidth / pixel);
  const h = canvas.height = Math.round(canvas.clientHeight / pixel);
  if (!w || !h) return;
  const ctx = canvas.getContext('2d');
  const shore = Math.round(.735 * h);
  const unit = Math.min(compact ? h * 1.04 : h, w * .65);
  const narrow = w < h * 2.25;
  const wide = w > h * 5;
  const tint = (day, night) => dark ? night : day;
  let seed = 2281;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const px = Math.round;
  function box(x, y, width, height, color) {
    ctx.fillStyle = color;
    ctx.fillRect(px(x), px(y), px(width), px(height));
  }
  function line(x, y, x2, y2, color, weight = 1) {
    const n = Math.ceil(Math.max(Math.abs(x2 - x), Math.abs(y2 - y), 1));
    for (let i = 0; i <= n; i++) {
      box(x + (x2 - x) * i / n, y + (y2 - y) * i / n, weight, weight, color);
    }
  }
  function disc(x, y, r, color) {
    for (let j = -r; j <= r; j++) {
      const dx = Math.floor(Math.sqrt(r * r - j * j));
      box(x - dx, y + j, dx * 2 + 1, 1, color);
    }
  }
  const edge = tint('#365e76', '#0a1928');
  const silver = tint('#e2f6f5', '#92cce2');
  const glint = tint('#fff8d5', '#ffe8ad');
  const light = tint('#fff1c3', '#ffc16b');
  const seaGlass = tint('#669aae', '#245576');
  const glass = tint('#4a778c', '#193650');
  const shadow = tint('#395e77', '#102639');
  const beacon = tint('#ee8052', '#ff8357');
  const sun = px(w * .402), sunY = px(h * .332), radius = Math.max(6, px(unit * .061));

  function atmosphere() {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    const stops = dark
      ? ['#0c1119', '#102136', '#163753', '#2d566d', '#956e62', '#1b4054', '#12293c', '#0c1119']
      : ['#f7f8f5', '#e5f3f7', '#bbdfeb', '#f9e6c8', '#ffd49e', '#8dc2d0', '#cfe6e7', '#f7f8f5'];
    [0, .21, .45, .65, .734, .74, .91, 1].forEach((pos, i) => sky.addColorStop(pos, stops[i]));
    box(0, 0, w, h, sky);
    const halo = ctx.createRadialGradient(sun, sunY, radius, sun, sunY, radius * 5);
    halo.addColorStop(0, tint('#ffefa8a6', '#fedb9c2b'));
    halo.addColorStop(1, '#ffefb600');
    box(0, 0, w, shore, halo);
    ctx.save();
    if (dark) {
      ctx.beginPath();
      ctx.arc(sun + radius * .47, sunY - radius * .3, radius, 0, 2 * Math.PI);
      ctx.rect(0, 0, w, h);
      ctx.clip('evenodd');
    }
    disc(sun, sunY, radius, tint('#ffb450', '#ffe2ae'));
    ctx.restore();
    for (let i = 0; i < w * .2; i++) {
      const x = rand() * w, y = rand() * shore * .8, size = rand();
      if (!dark || Math.hypot(x - sun, y - sunY) < radius * 2) continue;
      box(x, y, 1, 1, size < .7 ? '#a4cee974' : '#e1f4ffdf');
      if (size > .96) {
        box(x - 1, y, 3, 1, '#fefad68c');
        box(x, y - 1, 1, 3, '#fefad68c');
      }
    }
    for (const [cx, cy, length] of [[.04,.4,.14],[.18,.49,.16],[.34,.42,.10],[.56,.29,.11],[.69,.48,.16],[.92,.34,.15],[.49,.55,.05]]) {
      for (let i = 0; i < 9; i++) {
        const dx = rand() - .5;
        const y = cy * h - (1 - Math.abs(dx) * 2) * 6 * rand();
        box((cx + dx * length) * w, y, w * length * (.13 + rand() * .46), i % 3 ? 1 : 2, tint('#fffef974', '#9dd0ed12'));
      }
    }
    for (const [x,y] of [[.55,.408],[.578,.366],[.603,.431]]) {
      const c = tint('#66879a', '#9ab7bf');
      box(x * w, y * h, 2, 1, c);
      box(x * w + 2, y * h + 1, 1, 1, c);
      box(x * w + 3, y * h, 2, 1, c);
    }
    // Hazy mountain ridges, lower over the middle of the bay.
    for (let side = 0; side < 2; side++) {
      const color = side ? tint('#86aebc', '#24415a') : tint('#a5c5cc', '#3b5770');
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const ridge = .115 + .17 * Math.abs(2*u-1) - .062 * side
          + .035 * Math.sin(22*u+side*3) + .017 * Math.sin(55*u) + .007 * Math.sin(155*u+side);
        const high = px(shore - ridge * unit);
        box(x, high, 1, shore - high, color);
      }
    }
  }

  const lamps = dark ? ['#ffd388','#e89f57','#8fe8fb','#a3cdde','#ffdfac'] :
    ['#ffdfa2','#fff4c5','#a4d4e1','#dcf5fa','#95bdce'];
  function windows(x, y, width, height, density) {
    for (let row = y + 2; row < y + height - 1; row += 3) {
      for (let col = x + 1; col < x + width - 1; col += 3) {
        if (rand() > density) continue;
        ctx.globalAlpha = .35 + rand() * .6;
        box(col, row, rand() > .78 ? 2 : 1, 1, lamps[Math.floor(rand() * lamps.length)]);
      }
    }
    ctx.globalAlpha = 1;
  }
  function district(near) {
    const colors = dark
      ? (near ? ['#122639','#132c41','#1b3748'] : ['#24455e','#2d4f66','#325068'])
      : (near ? ['#497888','#568a96','#3f6e80'] : ['#8fb1bf','#99bcc6','#7da5b7']);
    for (let x = -3; x < w;) {
      const u = x / w;
      const cluster = Math.min(1, Math.max(0, (Math.abs(u - .5) - .125) * 9));
      const low = (u < .145 ? .46 : 1) * cluster;
      const width = px(3 + rand() * (near ? 7 : 12) * (narrow ? .65 : 1));
      const height = px(unit * (.018 + rand() * (.035 + low * (near ? .105 : .245))));
      const y = shore - height;
      const color = colors[Math.floor(rand() * colors.length)];
      box(x, y, width, height, color);
      if (rand() > .5) box(x + 1, y - 2, width * .55, 2, color);
      box(x, y, 1, height, '#dbfaff40');
      windows(x, y, width, height, near ? .43 : .23);
      x += width + Math.floor(rand() * 3);
    }
  }
  function office(at, height, width, style) {
    const cx = px(at * w), wide = Math.max(4, px(Math.min(width * unit, .041 * w)));
    const y = shore - px(height * unit);
    const x = cx - Math.floor(wide / 2);
    box(x, y, wide, shore - y, glass);
    box(x, y, wide * .62, shore - y, seaGlass);
    box(x + 1, y, 1, shore - y, silver);
    box(x + wide - 1, y, 1, shore - y, shadow);
    windows(x + 1, y, wide - 2, shore - y, .48);
    if (style === 'bands') {
      for (let k = y + 1; k < shore; k += 6) box(x, k, wide, 1, tint('#badce1', '#71bdd1'));
    }
    if (style === 'setback') {
      box(x + wide * .2, y - 3, wide * .66, 3, glass);
      box(cx, y - 6, 1, 4, edge);
      box(cx, y - 6, 1, 1, beacon);
    }
    box(x, y, wide, 1, style === 'warm' ? light : silver);
  }

  // China Resources Tower. The curved envelope tightens into a lattice crown.
  function bamboo() {
    const x = px(.219 * w), height = px(.47 * unit), top = shore - height;
    const r = Math.min(height * .123, w * .043);
    const rib = tint('#ccebf1', '#76cfe1');
    for (let i = 0; i < height; i++) {
      const t = i / height, y = top + i;
      const a = Math.max(1, px(r * Math.pow(Math.sin((t + .025) * 2.04), .58)));
      box(x - a, y, 2 * a + 1, 1, glass);
      box(x - a, y, a * 1.1, 1, seaGlass);
      box(x + a * .15, y, a * .49, 1, tint('#99c8d6', '#356987'));
      if (i % 3 === 1) box(x - a + 1, y, a * 2 - 1, 1, tint('#35637b88', '#091e3080'));
      if (i % 4 === 2 && i > 6) box(x + (rand() - .5) * a, y, 2, 1, light);
      for (const k of [-1,-.69,-.25,.18,.63,.96]) {
        const bend = t < .26 ? (.26-t) * k * 1.8 : 0;
        box(x + a * (k - bend), y, 1, 1, k > .5 ? silver : rib);
      }
      if (t < .28) {
        const step = Math.abs(i % 10 - 5) / 5;
        for (const sign of [-1,1]) box(x + sign * step * a, y, 1, 1, glint);
      }
    }
    box(x - 1, top, 3, 1, glint);
    box(x, top - 1, 1, 1, beacon);
  }

  // Ping An's chamfered corners, long silver ribs and eight-sided crown.
  function pingAn() {
    const cx = px(.788 * w), height = px(.591 * unit), top = shore - height;
    const r = Math.min(.098 * height, .04 * w);
    const shoulder = .155;
    for (let i = 0; i < height; i++) {
      const t = i / height, y = top + i;
      const width = t < shoulder ? .08 + .62 * (t / shoulder) : .7 + .3 * (t - shoulder) / (1 - shoulder);
      const a = Math.max(1, px(r * width));
      box(cx - a, y, 2 * a + 1, 1, shadow);
      box(cx - a, y, a * 1.22, 1, tint('#7facbf', '#27546f'));
      box(cx + a * .18, y, a * .53, 1, glass);
      if (i % 3 === 0 && t > shoulder) {
        box(cx - a + 1, y, 2*a-1, 1, tint('#365f796b','#0b263f'));
        for (let k = -a+2; k < a-1; k += 3) {
          if (rand() < .5) box(cx + k, y, 1, 1, rand() < .35 ? light : silver);
        }
      }
      if (t < shoulder) {
        box(cx - a, y, a, 1, tint('#97b8c9','#7ac1da'));
        box(cx, y, 1, 1, glint);
      }
      for (const k of [-1,-.68,.17,.7,1]) {
        box(cx + k * a, y, 1, 1, k === 1 ? edge : k === -.68 || k === .7 ? silver : glint);
      }
      if (Math.abs(t-shoulder) < .006 || i % 23 === 0) box(cx - a, y, a * 2, 1, silver);
      if (t < shoulder) box(cx - a, y, 1, 1, tint('#5c8297','#94c5d9'));
    }
    box(cx, top - 1, 1, 2, beacon);
  }

  // Diwang's green glass, stepped shoulders and pair of aerials.
  function diwang() {
    const cx = px(.907 * w), r = Math.max(3, px(Math.min(.043 * unit, .027 * w)));
    const top = shore - px(.315 * unit);
    const green = tint('#417c81', '#245264');
    const trim = tint('#9ad3ca', '#73c8b8');
    for (const side of [-1, 1]) {
      const x = cx + px(side * r * .55);
      box(x, top - r * 2, 1, r * 2, edge);
      box(x, top - r * 2, 1, 1, beacon);
      box(x - 1, top - r, 3, r, green);
      box(x - 1, top - r, 3, 1, trim);
    }
    box(cx - r, top, 2*r+1, shore - top, green);
    box(cx - r, top, 2*r+1, 2, trim);
    windows(cx - r, top, r * 2, shore - top, .43);
    for (const side of [-1, 1]) {
      const x = cx + side * r;
      box(x, top, 1, shore - top, trim);
      box(cx + side * px(.43*r), top, 1, shore - top, trim);
      box(x + side, top + r, 1, shore - top - r, shadow);
    }
    for (let y = top + 4; y < shore; y += 9) box(cx - r, y, 2*r+1, 1, trim);
  }

  function bayGlory() {
    const radius = px(Math.min(.137 * unit, .064 * w));
    const x = px(.083 * w), y = shore - radius - 4;
    const white = tint('#fffaf0', '#8adaed');
    const spoke = tint('#e6f7f8ad', '#6aaed1a3');
    const rim = tint('#547d94', '#5da4c3');
    const count = radius < 20 ? 16 : 28;
    for (let j = 0; j < count; j++) {
      const a = j * Math.PI * 2 / count;
      line(x, y, x + radius * Math.cos(a), y + radius * Math.sin(a), spoke);
    }
    for (const side of [-1, 1]) {
      line(x, y, x + side * radius * .55, shore - 1, rim, 3);
      line(x, y, x + side * radius * .55, shore - 1, white, 2);
    }
    for (let i = 0; i < 8 * radius; i++) {
      const a = i * Math.PI / (4 * radius);
      for (const dr of [-1, 0, 1]) {
        box(x + (radius + dr) * Math.cos(a), y + (radius + dr) * Math.sin(a), 1, 1, dr > 0 ? rim : white);
      }
    }
    for (let j = 0; j < count; j++) {
      const a = j * Math.PI * 2 / count;
      const cx = px(x + (radius + 1) * Math.cos(a)), cy = px(y + (radius + 1) * Math.sin(a));
      box(cx - 1, cy - 1, 3, 2, rim);
      box(cx - 1, cy - 1, 2, 1, glint);
    }
    disc(x, y, 2, white);
    box(x, y, 1, 1, beacon);
  }

  // The white, flattened lattice shell of the Spring Cocoon.
  function springCocoon() {
    const cx = px(.247 * w), r = px(Math.min(w * .09, unit * .32));
    const height = px(Math.min(r * .24, unit * .089));
    const bottom = shore - 3;
    for (let i = -r; i <= r; i++) {
      const t = i / r;
      const top = bottom - px(height * Math.sqrt(1 - t*t) * (1 - t * .2));
      const x = cx + i;
      box(x, top, 1, bottom - top, tint('#c9e1e7', '#56849e'));
      for (let y = top + 1; y < bottom; y++) {
        if ((i+y) % 5 === 0 || (i-y) % 5 === 0) box(x, y, 1, 1, silver);
      }
      box(x, top, 1, 1, glint);
      if (Math.abs(t+.13) < .42 && height > 7) box(x, top+1, 1, 2, glass);
      box(x, bottom - 2, 1, 3, i % 3 ? glass : light);
    }
  }

  // Civic Center. The two cores carry the blue wing-shaped canopy.
  function civicCenter() {
    const cx = px(w * .755), r = px(Math.min(w * .108, unit * .37));
    const height = Math.max(8, px(Math.min(unit * .13, r * .45)));
    const base = shore - 3;
    const size = px(r * .19);
    for (const side of [-1, 1]) {
      const x = cx + px(r * side * .205) - px(size / 2);
      const y = base - height;
      box(x, y, size, height, side < 0 ? '#b44934' : '#e2923a');
      box(x, y, size * .63, height, side < 0 ? '#ed6447' : '#ffcc54');
      for (let row = y + 2; row < base; row += 3) box(x, row, size, 1, '#672e293f');
      box(x, y, size, 1, side < 0 ? '#ff9470' : glint);
    }
    for (let i = -r; i <= r; i++) {
      const t = Math.abs(i / r);
      const y = base - px(height * (.56 + .41 * t**3 - .13 * Math.sin(t * Math.PI)));
      const x = cx + i;
      if (t > .36 && t < .93) {
        box(x, base - height * .32, 1, height * .32, i % 3 ? seaGlass : glint);
        if (i % 6 === 0) box(x, y, 1, base - y, silver);
      }
      const thickness = Math.max(2, px(height * (.16 + .06 * (1 - t))));
      box(x, y, 1, thickness, tint('#24587e', '#307cad'));
      box(x, y, 1, 1, silver);
      box(x, y + thickness - 1, 1, 1, tint('#6aa3bc', '#9adef1'));
      box(x, y + thickness, 1, 1, light);
    }
  }

  function bridge() {
    const deck = shore - px(.042 * unit);
    const steel = tint('#537990', '#5c8094'), face = tint('#fffdf3', '#b3e8fe');
    const cable = tint('#f6faf5b8', '#9ad3e898');
    const rise = px(Math.min(.189 * unit, .091 * w));
    const span = px(Math.min(.093 * w, 2.5 * rise));
    const girder = px(.32 * w);
    const end = w - girder;
    for (let x = girder; x < end; x += Math.max(6, px(.021 * w))) {
      box(x, deck, 2, shore - deck, steel);
      box(x, deck, 1, shore - deck, silver);
    }
    for (const side of [-1, 1]) {
      const foot = px(w * .5 + side * Math.min(.098 * w, span * 1.38));
      const tip = foot + px(side * rise * .32);
      const top = deck - rise;
      const count = narrow || compact ? 4 : 7;
      for (let i = 1; i <= count; i++) {
        const t = i / count;
        const y = top + px(rise * (.5 - .44 * t));
        const x = tip + px((foot - tip) * (y - top) / rise);
        line(x, y, foot - side * span * t, deck, cable);
        line(x, y, foot + side * span * .73 * t, deck, cable);
      }
      line(tip, top, foot, deck, steel, 3);
      line(tip, top, foot, deck, face, 2);
      box(foot - 1, deck, 5, shore - deck, steel);
      box(foot - 1, deck, 3, shore - deck, face);
      box(tip, top - 1, 2, 1, beacon);
    }
    box(girder, deck, end - girder, 3, steel);
    box(girder, deck, end - girder, 1, face);
    for (let x = girder; x < end; x += 5) box(x, deck - 1, 1, 1, light);
  }

  function waterfront() {
    // Pockets of mangrove green along the urban shore.
    for (let x = 0; x < w; x += 2) {
      if (x > .325 * w && x < .675 * w) continue;
      const r = 1 + px(rand() * 2);
      disc(x, shore - r, r, tint('#357b79', '#10333c'));
      box(x, shore - 2 * r, 2, 1, tint('#79b698', '#28706a'));
    }
    box(0, shore, w, 2, tint('#5c8d9c', '#0a1c28'));
    for (let x = 0; x < w; x += 2 + rand() * 5) {
      box(x, shore - 1, 2, 1, rand() < .6 ? light : silver);
    }
  }
  function water() {
    // Read the skyline once, then mirror it in short, displaced bands.
    const image = ctx.getImageData(0, 0, w, h);
    const rgb = image.data;
    const depth = h - shore;
    for (let y = shore + 2; y < h; y++) {
      const t = (y - shore) / depth;
      const row = Math.max(0, shore - px((y - shore) * 1.8));
      for (let x = 0; x < w;) {
        const run = 1 + Math.floor(rand() * (2 + 6 * t));
        const offset = px((rand() - .5) * (3 + 17 * t));
        const mix = (.38 + rand() * .45) * (1 - t);
        for (let j = x; j < Math.min(x + run, w); j++) {
          const src = (row * w + Math.max(0, Math.min(w - 1, j + offset))) * 4;
          const dest = (y * w + j) * 4;
          for (let k = 0; k < 3; k++) rgb[dest+k] += mix * (rgb[src+k] - rgb[dest+k]);
        }
        x += run;
      }
    }
    ctx.putImageData(image, 0, 0);
    for (let i = 0; i < w * .55; i++) {
      box(rand() * w, shore + 3 + rand() * (depth - 6), 1 + rand() * 7, 1, tint('#fffeee78', '#9adbfb38'));
    }
    for (const u of [.083,.219,.3,.402,.598,.745,.788,.907]) {
      for (let i = 0; i < 18; i++) {
        const t = rand();
        const x = u * w + (rand() - .5) * (5 + t * 15);
        box(x, shore + 2 + .76 * t * depth, rand() * 4, 1, tint('#fff3bdac', '#ffc674ae'));
      }
    }
  }

  // A small cross-bay ferry, with a broken wake at the waterline.
  function ferry() {
    const x = px(.651 * w), y = shore + px((h - shore) * .47);
    const foam = tint('#fffdf5', '#a6cfdb');
    const hull = tint('#294e65', '#091e34');
    for (let i = 0; i < 12; i++) {
      box(x + 10 + rand() * 19, y - 1 + rand() * 3, 1 + rand() * 4, 1, tint('#fffef3b3', '#8de6fb70'));
    }
    box(x - 11, y, 23, 1, hull);
    box(x - 13, y - 1, 25, 1, hull);
    box(x - 14, y - 2, 26, 1, foam);
    box(x - 9, y - 5, 18, 3, foam);
    box(x - 7, y - 7, 8, 2, foam);
    box(x, y - 9, 1, 2, edge);
    box(x, y - 10, 1, 1, beacon);
    box(x - 7, y - 6, 5, 1, hull);
    for (let i = -8; i <= 7; i += 3) box(x + i, y - 4, 2, 1, tint('#51899b', '#ffd180'));
    box(x - 7, y - 1, 17, 1, beacon);
    box(x - 9, y + 1, 22, 1, foam);
    box(x - 4, y + 3, 9, 1, tint('#69899385', '#fda3677a'));
  }

  atmosphere();
  district(false);
  office(.154,.277,.074,'setback');
  office(.265,.26,.066,'warm');
  office(.288,.326,.071,'bands');
  office(.321,.265,.072,'bands');
  if (!narrow) {
    // The two linked towers of Tencent's Binhai campus.
    if (!wide) {
      for (const level of [.225,.15]) {
        box(.292*w, shore - unit*level, w*.026, 3, tint('#cc8a52','#ffc273'));
      }
    }
    office(.187,.212,.069,'bands');
    office(.69,.272,.08,'warm');
    office(.826,.292,.065,'setback');
    office(.948,.274,.064,'bands');
  }
  if (wide) {
    for (const at of [.037,.127,.178,.244,.305,.681,.745,.804,.881,.975]) {
      office(at,.145 + rand() * .13,.065,'warm');
    }
  }
  office(.726,.318,.085,'bands');
  office(.852,.266,.072,'warm');
  diwang();
  bamboo();
  pingAn();
  district(true);
  bayGlory();
  springCocoon();
  civicCenter();
  bridge();
  waterfront();
  water();
  if (!compact && !narrow && h >= 120) ferry();
}
