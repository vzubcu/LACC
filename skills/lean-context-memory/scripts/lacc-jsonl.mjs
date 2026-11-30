// Explicit, bounded JSONL input; never discover traces or log raw records.
import fs from 'node:fs';
export const JSONL_LIMITS = Object.freeze({ bytes:64*1024*1024, lineBytes:1024*1024, records:100000 });
export function explicitInput(file, stdin=process.stdin) {
  if (file==='-') return stdin;
  const stat=fs.lstatSync(file);
  if (!stat.isFile() || stat.size>JSONL_LIMITS.bytes) throw Error('input must be a bounded regular file');
  const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW??0));
  try {
    const opened=fs.fstatSync(fd);
    if(!opened.isFile() || opened.dev!==stat.dev || opened.ino!==stat.ino || opened.size>JSONL_LIMITS.bytes)
      throw Error('input changed or exceeds limit');
    return fs.createReadStream(file,{fd,autoClose:true});
  } catch(error) { fs.closeSync(fd); throw error; }
}
export async function* jsonlRecords(stream, limits=JSONL_LIMITS) {
  let pending=Buffer.alloc(0), total=0, line=0, records=0;
  const decode=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  function parse(bytes) {
    line++;
    if(bytes.length>limits.lineBytes) throw Error('JSONL line byte limit exceeded');
    let value;
    try { value=decode.decode(bytes); }
    catch { throw Error('invalid UTF-8 at JSONL line '+line); }
    if(!value.trim()) return undefined;
    if(++records>limits.records) throw Error('JSONL record limit exceeded');
    try { return JSON.parse(value); }
    catch { throw Error('invalid JSON at JSONL line '+line); }
  }
  for await(const input of stream) {
    const chunk=Buffer.isBuffer(input)?input:Buffer.from(input);
    total+=chunk.length;
    if(total>limits.bytes) throw Error('JSONL total byte limit exceeded');
    let start=0;
    for(let i=0;i<chunk.length;i++) {
      if(chunk[i]!==10) continue;
      const len=i-start;
      if(pending.length+len>limits.lineBytes) throw Error('JSONL line byte limit exceeded');
      const row=parse(Buffer.concat([pending,chunk.subarray(start,i)]));
      if(row!==undefined) yield row;
      pending=Buffer.alloc(0); start=i+1;
    }
    if(pending.length+chunk.length-start>limits.lineBytes) throw Error('JSONL line byte limit exceeded');
    pending=Buffer.concat([pending,chunk.subarray(start)]);
  }
  if(pending.length) {
    const row=parse(pending);
    if(row!==undefined) yield row;
  }
}
