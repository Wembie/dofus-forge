import {createHash} from 'node:crypto';
import {closeSync,constants,fstatSync,openSync,readFileSync,readSync} from 'node:fs';
import {basename,resolve} from 'node:path';

const PNG_SIGNATURE=Buffer.from([137,80,78,71,13,10,26,10]);
const MAX_ICON_BYTES=1024*1024;

export function loadCaptureAssets(directory,equipment,selectedIds){
  if(!Array.isArray(selectedIds)||selectedIds.some(id=>id!==null&&(!Number.isSafeInteger(id)||id<=0))){
    throw Error('Capture build has invalid item ids');
  }
  const manifest=JSON.parse(readFileSync(resolve(directory,'manifest.json'),'utf8'));
  if(!Array.isArray(manifest))throw Error('Invalid capture asset manifest');
  const records=new Map();
  for(const record of manifest){
    if(!Number.isSafeInteger(record.id)||record.id<=0||records.has(record.id)){
      throw Error('Capture manifest has invalid or duplicate item ids');
    }
    records.set(record.id,record);
  }
  const chosen=[];
  const icons=new Map();
  for(const id of new Set(selectedIds.filter(id=>id!==null))){
    const item=equipment.find(candidate=>candidate.ankama_id===id);
    const record=records.get(id);
    if(!item||!record)throw Error('Missing capture asset record for item '+id);
    const filename='item-'+id+'.png';
    if(record.file!==filename||typeof record.sha256!=='string'||!/^[a-f0-9]{64}$/.test(record.sha256)){
      throw Error('Invalid capture asset record for item '+id);
    }
    const source=new URL(record.source);
    const match=/^\/img\/item\/\d+-(64|128)\.png$/.exec(source.pathname);
    if(source.origin!=='https://dofusforge.com'||source.username||source.password||source.search||source.hash||!match||item.image_url!==source.pathname){
      throw Error('Unexpected capture image URL for item '+id);
    }
    const path=resolve(directory,filename);
    const descriptor=openSync(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
    let bytes;
    try{
      const info=fstatSync(descriptor);
      if(!info.isFile()||info.size<33||info.size>MAX_ICON_BYTES){
        throw Error('Invalid capture image file for item '+id);
      }
      bytes=Buffer.alloc(info.size);
      let offset=0;
      while(offset<bytes.length){
        const count=readSync(descriptor,bytes,offset,bytes.length-offset,null);
        if(count===0)throw Error('Capture image changed while reading: '+filename);
        offset+=count;
      }
      if(readSync(descriptor,Buffer.alloc(1),0,1,null)!==0){
        throw Error('Capture image changed while reading: '+filename);
      }
    }finally{
      closeSync(descriptor);
    }
    if(!bytes.subarray(0,8).equals(PNG_SIGNATURE)||bytes.readUInt32BE(8)!==13||bytes.toString('ascii',12,16)!=='IHDR'){
      throw Error('Capture asset is not a PNG: '+filename);
    }
    const size=Number(match[1]);
    if(bytes.readUInt32BE(16)!==size||bytes.readUInt32BE(20)!==size){
      throw Error('Unexpected capture image dimensions: '+filename);
    }
    if(createHash('sha256').update(bytes).digest('hex')!==record.sha256){
      throw Error('Capture image checksum mismatch: '+filename);
    }
    chosen.push(item);
    icons.set(basename(source.pathname),bytes);
  }
  return {chosen,icons};
}
