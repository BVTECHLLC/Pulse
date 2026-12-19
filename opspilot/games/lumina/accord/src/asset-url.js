// The offline build embeds the same binaries served by dist/assets.
export function assetURL(name){
 if(globalThis.__luminaAssets){
  const url=globalThis.__luminaAssets[name]
  if(!url)throw Error('Missing embedded asset '+name)
  return url
 }
 return './assets/'+name
}
