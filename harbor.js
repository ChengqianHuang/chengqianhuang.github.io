import { element, readIndex } from './collections.js?v=8';
import { dailyIssues, issuePath } from './ai-daily.mjs?v=3';
import { homeGames } from './game-catalog.mjs';
import { galleryEntries } from './bay/entries.js';

async function compare(panel) {
  const records = await galleryEntries();
  const prompt = records.find(item => item.animated)?.prompt;
  const entries = records.filter(item => item.animated && item.prompt === prompt);
  if (entries.length < 2) throw new Error('缺少可比较的作品');
  const pair = panel.querySelector('.pair');
  const motion = panel.querySelector('.pair-motion');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduce.matches;
  const sides = ['左','右'].map(label => {
    const side = element('div', 'side');
    const link = element('a');
    const image = new Image();
    image.loading = 'lazy';
    link.append(image);
    const picker = element('select');
    picker.setAttribute('aria-label', label + '侧模型');
    entries.forEach((e,i) => picker.add(new Option(e.model+' · '+e.harness,i)));
    const harness = element('span','harness');
    side.append(link,picker,harness);
    pair.append(side);
    return {link, image, picker, harness};
  });
  const choice = ['GPT-6.3 Astra max','Qwen4-Max'].map((model,i) => {
    const found = entries.findIndex(item => item.model === model);
    return found < 0 ? i : found;
  });
  if (choice[0] === choice[1]) choice[1] = (choice[0]+1) % entries.length;
  function show() {
    sides.forEach(({image, link, picker, harness},i) => {
      const e = entries[choice[i]];
      const src = paused && e.poster ? e.poster : e.svg;
      if (image.getAttribute('src') !== src) image.src = src;
      image.alt = e.model + ' · ' + e.harness;
      link.href = '#result=' + encodeURIComponent(e.id);
      picker.selectedIndex = choice[i];
      harness.textContent = e.harness;
      for (const opt of picker.options) {
        opt.text = opt.selected ? e.model : entries[opt.index].model+' · '+entries[opt.index].harness;
        opt.disabled = opt.index === choice[1-i];
      }
    });
    motion.textContent = paused ? '播放' : '暂停';
  }
  sides.forEach(({picker},i) => picker.addEventListener('change',() => {
    choice[i] = picker.selectedIndex;
    show();
  }));
  panel.querySelector('.shuffle').addEventListener('click', () => {
    const pool = entries.map((_,i)=>i).filter(i => !choice.includes(i));
    if (pool.length < 2) choice.reverse();
    else for (let i=0;i<2;i++) choice[i] = pool.splice(Math.floor(Math.random()*pool.length),1)[0];
    show();
  });
  motion.addEventListener('click', () => { paused = !paused; show(); });
  reduce.addEventListener('change', () => { paused = reduce.matches; show(); });
  show();
}

async function picks(list) {
  const games = homeGames(await readIndex('games.json'));
  const selection = games.slice(0,2);
  const third = games.slice(2).find(g => g.id === 'periapsis') || games[2];
  if (third) selection.push(third);
  for (const game of selection) {
    const link = element('a');
    const img = new Image();
    img.loading = 'lazy';
    img.alt = '';
    img.src = game.cover;
    link.href = game.url;
    link.append(img,element('strong','',game.title));
    list.append(link);
  }
}

export function loadDigest() {
  const duel = document.querySelector('.duel');
  const pair = duel.querySelector('.pair');
  compare(duel).catch(() => {
    pair.textContent = '暂时无法加载作品';
    duel.querySelector('.compare-tools').hidden = true;
  }).finally(() => pair.setAttribute('aria-busy','false'));
  const list = document.querySelector('.play-list');
  picks(list).catch(() => { list.textContent = '暂时无法加载游戏'; })
    .finally(() => list.setAttribute('aria-busy','false'));

  const panel = document.querySelector('.bulletin');
  const news = panel.querySelector('ol');
  readIndex('ai-news.json').then(stories => {
    const issue = dailyIssues(stories)[0];
    if (!issue) return;
    const date = panel.querySelector('time');
    date.dateTime = issue.date;
    date.textContent = issue.date.replaceAll('-', '.');
    panel.querySelector('.issue-link').href = issuePath(issue.date);
    for (const [i, story] of issue.items.slice(0,5).entries()) {
      const item = element('li');
      const a = element('a', '', story.title);
      a.href = issuePath(issue.date) + '?item=' + (i+1);
      item.append(a);
      news.append(item);
    }
  }).catch(console.warn).finally(() => {
    if (!news.children.length) news.textContent = '暂时没有可显示的新闻。';
    news.setAttribute('aria-busy','false');
  });
}
