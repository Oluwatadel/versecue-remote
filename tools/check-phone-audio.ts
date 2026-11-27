import assert from 'node:assert/strict';
import {pcm16,PcmStreamSender} from '../src/audio/pcmStream';
async function main(){let count=0;const ok=(value:unknown)=>{assert.ok(value);count++;};
 const samples=new Float32Array(1600);samples.set([-2,-1,-.5,0,.5,1,2]);const encoded=pcm16(samples);const view=new DataView(encoded.bytes.buffer);ok(encoded.bytes.length===3200&&encoded.peak===1);assert.deepEqual(Array.from({length:7},(_,i)=>view.getInt16(i*2,true)),[-32768,-32768,-16384,0,16384,32767,32767]);count++;
 assert.throws(()=>pcm16(new Float32Array(1)));assert.throws(()=>pcm16(new Float32Array(160).fill(NaN)));count+=2;
 const sequences:number[]=[],packets:Uint8Array[]=[];let failed=0;
 const sender=new PcmStreamSender(async(sequence,bytes)=>{sequences.push(sequence);packets.push(bytes);},()=>failed++);const bytes=new Uint8Array([1,2]);sender.enqueue(bytes);bytes[0]=9;sender.enqueue(new Uint8Array([3,4]));await new Promise(r=>setTimeout(r,0));ok(sequences.join(',')==='0,1'&&packets[0][0]===1&&failed===0);sender.stop();sender.enqueue(bytes);ok(sequences.length===2);
 let signal:AbortSignal|undefined;const stalled=new PcmStreamSender(async(_,__,s)=>{signal=s;await new Promise(()=>{});},()=>failed++);for(let i=0;i<5;i++)stalled.enqueue(encoded.bytes);ok(failed===1&&signal?.aborted===true);
 const broken=new PcmStreamSender(async()=>{throw new Error('Disconnected');},()=>failed++);broken.enqueue(bytes);await new Promise(r=>setTimeout(r,0));ok(failed===2);broken.enqueue(bytes);ok(failed===2);
 console.log('PASS '+count+' phone PCM encoding, ordering, bounded latency and disconnect checks.');}
main().catch(e=>{console.error(e);process.exitCode=1;});
