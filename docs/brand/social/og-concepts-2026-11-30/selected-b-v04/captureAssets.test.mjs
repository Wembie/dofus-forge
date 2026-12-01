import {afterEach,describe,expect,it,vi} from 'vitest';
import {createHash} from 'node:crypto';
import {appendFileSync,existsSync,mkdtempSync,readFileSync,readSync,renameSync,rmdirSync,rmSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadCaptureAssets} from './captureAssets.mjs';

vi.mock('node:fs',async importOriginal=>{
  const fs=await importOriginal();
  return {...fs,readSync:vi.fn(fs.readSync)};
});
const nativeFs=await vi.importActual('node:fs');
const originals=fileURLToPath(new URL('./sources/game-assets/',import.meta.url));
const png=readFileSync(join(originals,'item-694.png'));
const fixtures=[];

function fixture(change={},bytes=png){
  const directory=mkdtempSync(join(tmpdir(),'forge-capture-'));
  fixtures.push(directory);
  const record={id:1,file:'item-1.png',source:'https://dofusforge.com/img/item/23001-128.png',sha256:createHash('sha256').update(bytes).digest('hex'),...change};
  writeFileSync(join(directory,'manifest.json'),JSON.stringify([record]));
  writeFileSync(join(directory,'item-1.png'),bytes);
  return {directory,item:{ankama_id:1,image_url:'/img/item/23001-128.png'}};
}

afterEach(()=>{
  vi.unstubAllGlobals();
  vi.mocked(readSync).mockImplementation(nativeFs.readSync);
  for(const directory of fixtures.splice(0)){
    for(const name of ['manifest.json','item-1.png','held-original.png']){
      rmSync(join(directory,name),{force:true});
    }
    rmdirSync(directory);
  }
});

describe('verified local artwork for OG capture',()=>{
  it('loads all original build assets without HTTP or manifest changes',()=>{
    const fetch=vi.fn(()=>{throw Error('Unexpected network request')});
    vi.stubGlobal('fetch',fetch);
    const manifest=readFileSync(join(originals,'manifest.json'));
    const records=JSON.parse(manifest);
    const equipment=records.map(record=>({ankama_id:record.id,image_url:new URL(record.source).pathname}));
    const loaded=loadCaptureAssets(originals,equipment,[...records.map(record=>record.id),null]);
    expect(loaded.chosen).toHaveLength(16);
    expect(loaded.icons.size).toBe(16);
    expect([...loaded.icons.values()].every(Buffer.isBuffer)).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
    expect(readFileSync(join(originals,'manifest.json'))).toEqual(manifest);
  });

  it('fails on a missing image without downloading or recreating it',()=>{
    const {directory,item}=fixture();
    const path=join(directory,'item-1.png');
    unlinkSync(path);
    const fetch=vi.fn();
    vi.stubGlobal('fetch',fetch);
    expect(()=>loadCaptureAssets(directory,[item],[1])).toThrow();
    expect(fetch).not.toHaveBeenCalled();
    expect(existsSync(path)).toBe(false);
  });

  it('rejects a changed image instead of accepting its previous checksum',()=>{
    const {directory,item}=fixture();
    const changed=Buffer.from(png);
    changed[changed.length-1]^=1;
    writeFileSync(join(directory,'item-1.png'),changed);
    expect(()=>loadCaptureAssets(directory,[item],[1])).toThrow(/checksum mismatch/);
  });

  it('rejects manifest paths outside the fixed item filename',()=>{
    const {directory,item}=fixture({file:'../private.png'});
    expect(()=>loadCaptureAssets(directory,[item],[1])).toThrow(/Invalid capture asset record/);
  });

  it.each([
    'https://example.com/img/item/23001-128.png',
    'https://dofusforge.com@example.com/img/item/23001-128.png',
    'https://user:password@dofusforge.com/img/item/23001-128.png',
    'https://dofusforge.com/img/item/23001-128.png?data=private',
    'https://dofusforge.com/img/item/23001-128.png#fragment',
    'https://dofusforge.com/other/23001-128.png',
  ])('rejects unexpected provenance URLs: %s',source=>{
    const {directory,item}=fixture({source});
    expect(()=>loadCaptureAssets(directory,[item],[1])).toThrow(/Unexpected capture image URL/);
  });

  it('rejects a catalog URL that differs from the recorded image',()=>{
    const {directory,item}=fixture();
    expect(()=>loadCaptureAssets(directory,[{...item,image_url:'/img/item/999-128.png'}],[1])).toThrow(/Unexpected capture image URL/);
  });

  it('rejects non-PNG bytes even with a matching manifest checksum',()=>{
    const {directory,item}=fixture({},Buffer.alloc(100));
    expect(()=>loadCaptureAssets(directory,[item],[1])).toThrow(/not a PNG/);
  });

  it('rejects dimensions that disagree with the recorded icon size',()=>{
    const changed=Buffer.from(png);
    changed.writeUInt32BE(129,16);
    const {directory,item}=fixture({},changed);
    expect(()=>loadCaptureAssets(directory,[item],[1])).toThrow(/Unexpected capture image dimensions/);
  });

  it('rejects oversized cached files',()=>{
    const {directory,item}=fixture({},Buffer.alloc(1024*1024+1));
    expect(()=>loadCaptureAssets(directory,[item],[1])).toThrow(/Invalid capture image file/);
  });

  it.each([['../private'],[0],[-1],[1.5]])('rejects unsafe selected ids: %j',id=>{
    const {directory,item}=fixture();
    expect(()=>loadCaptureAssets(directory,[item],[id])).toThrow(/invalid item ids/);
  });

  it('rejects a selected item missing from the manifest',()=>{
    const {directory,item}=fixture();
    expect(()=>loadCaptureAssets(directory,[item],[2])).toThrow(/Missing capture asset record/);
  });

  it('rejects duplicate manifest ids',()=>{
    const {directory,item}=fixture();
    const records=JSON.parse(readFileSync(join(directory,'manifest.json'),'utf8'));
    writeFileSync(join(directory,'manifest.json'),JSON.stringify([...records,...records]));
    expect(()=>loadCaptureAssets(directory,[item],[1])).toThrow(/duplicate item ids/);
  });

  it('reads the opened file even when its pathname is replaced before reading',()=>{
    const {directory,item}=fixture();
    const path=join(directory,'item-1.png');
    let swapped=false;
    vi.mocked(readSync).mockImplementation((descriptor,...args)=>{
      if(!swapped){
        swapped=true;
        renameSync(path,join(directory,'held-original.png'));
        writeFileSync(path,Buffer.alloc(100));
      }
      return nativeFs.readSync(descriptor,...args);
    });
    const loaded=loadCaptureAssets(directory,[item],[1]);
    expect(loaded.icons.get('23001-128.png')).toEqual(png);
    expect(readFileSync(path)).not.toEqual(png);
  });

  it('keeps the verified bytes when the path changes after validation',()=>{
    const {directory,item}=fixture();
    const loaded=loadCaptureAssets(directory,[item],[1]);
    writeFileSync(join(directory,'item-1.png'),Buffer.alloc(100));
    expect(loaded.icons.get('23001-128.png')).toEqual(png);
  });

  it.each(['grow','truncate'])('rejects files that %s during the bounded read',change=>{
    const {directory,item}=fixture();
    let changed=false;
    vi.mocked(readSync).mockImplementation((descriptor,...args)=>{
      if(!changed){
        changed=true;
        const path=join(directory,'item-1.png');
        if(change==='grow')appendFileSync(path,Buffer.from([0]));
        else writeFileSync(path,Buffer.alloc(10));
      }
      return nativeFs.readSync(descriptor,...args);
    });
    expect(()=>loadCaptureAssets(directory,[item],[1])).toThrow(/changed while reading/);
  });

  it('closes the descriptor when a read fails',()=>{
    const {directory,item}=fixture();
    let opened;
    vi.mocked(readSync).mockImplementation(descriptor=>{
      opened=descriptor;
      throw Error('Read failed');
    });
    expect(()=>loadCaptureAssets(directory,[item],[1])).toThrow('Read failed');
    expect(()=>nativeFs.fstatSync(opened)).toThrow(/EBADF/);
  });
});
