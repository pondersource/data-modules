// SPDX-License-Identifier: MIT
// Compatible with remotestorage-module-shares 2.1.4 public paths and API.
// Legacy timestamp format and thumbnail naming originated in Sebastian Kippe
// and Garret Alfert's MIT-licensed remotestorage-module-shares.
function filename(name) {
  if (typeof name !== 'string' || !name || /[\\/\u0000-\u001f]/.test(name) || name === '.' || name === '..') throw Error('Invalid share filename');
  return name;
}
function timestamp(date) {
  return date.toISOString().slice(2,16).replace(/-/g,'').replace('T','-').replace(':','');
}
function thumbnailPath(name) { return 'thumbnails/'+filename(name)+'.png'; }
async function checkedRemove(client,path) {
  const result=await client.remove(path);
  if (!result || !((result.statusCode>=200 && result.statusCode<300)||result.statusCode===404)) throw Error('Public file removal was not confirmed');
  return result;
}
async function publicURL(client,path) {
  const url=await client.getItemURL(path);
  if (!url || !/^https?:\/\//i.test(url)) throw Error('Storage did not provide a public HTTP URL');
  return url;
}
async function thumbnail(type,data) {
  if (!/^image\/(jpeg|png|gif|webp)$/i.test(type) || typeof createImageBitmap !== 'function' || typeof document === 'undefined') return;
  const bitmap=await createImageBitmap(new Blob([data],{type}));
  try {
    const canvas=document.createElement('canvas');canvas.width=canvas.height=200;
    const side=Math.min(bitmap.width,bitmap.height);
    canvas.getContext('2d').drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,200,200);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(blob)return blob.arrayBuffer();
  } finally {bitmap.close();}
}
export const Shares={name:'shares',builder(_privateClient,publicClient){
  if(!publicClient)throw Error('Shares requires a public client');
  return {exports:{
    async storeFile(type,name,data){
      const base=timestamp(new Date())+'-'+filename(name);
      // Keep the historical format; refuse accidental replacement of existing shares.
      const listing=await publicClient.getListing('')||{};
      if(Object.hasOwn(listing,base))throw Error('A share with this filename already exists');
      const preview=await thumbnail(type,data);
      await publicClient.storeFile(type,base,data);
      try {
        const url=await publicURL(publicClient,base);
        if(preview)await publicClient.storeFile('image/png',thumbnailPath(base),preview);
        return url;
      } catch(error) {
        try {await checkedRemove(publicClient,thumbnailPath(base));await checkedRemove(publicClient,base);}
        catch(cleanup){throw new AggregateError([error,cleanup],'Publication failed; public copy cleanup was not confirmed');}
        throw error;
      }
    },
    async list(){
      const listing=await publicClient.getListing('')||{};
      return Object.fromEntries(Object.entries(listing).filter(([key])=>!key.endsWith('/')));
    },
    getFileURL:name=>publicURL(publicClient,filename(name)),
    getThumbnailURL:name=>publicURL(publicClient,thumbnailPath(name)),
    async remove(name){
      await checkedRemove(publicClient,thumbnailPath(name));
      return checkedRemove(publicClient,filename(name));
    }
  }};
}};
