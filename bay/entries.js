let entriesPromise;
export function galleryEntries() {
  const safeAsset = path => typeof path === 'string' && /^pelican-assets\/[A-Za-z0-9_./-]+\.svg$/.test(path) && !path.includes('..');
  return entriesPromise ??= (async () => {
    const response = await fetch('pelican.json', {cache:'no-cache'});
    if (!response.ok) throw new Error('列表加载失败');
    const data = await response.json();
    if (!['1.0.0','1.1.0'].includes(data.schemaVersion)) throw new Error('不支持的数据版本');
    return Promise.all(data.results.map(async reference => {
      if (!/^pelican-results\/[a-z0-9][a-z0-9-]*\.json$/.test(reference)) throw new Error('无效的记录路径');
      const response = await fetch(reference, {cache:'no-cache'});
      if (!response.ok) throw new Error('记录加载失败');
      const record = await response.json();
      if (!['1.0.0','1.1.0'].includes(record.schemaVersion) || !safeAsset(record.artifact.path) || (record.poster && !safeAsset(record.poster.path))) throw new Error('无效的记录');
      return {id:record.id, model:record.model.name, harness:record.harness.name,
        prompt:record.run.prompt, svg:record.artifact.path, poster:record.poster?.path,
        animated:Boolean(record.animation), width:record.artifact.width, height:record.artifact.height};
    }));
  })().catch(error => { entriesPromise = null; throw error; });
}
