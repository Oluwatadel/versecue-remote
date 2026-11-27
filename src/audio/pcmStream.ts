export function pcm16(samples:Float32Array){
 if(samples.length<160||samples.length>3200)throw new Error('This phone supplied an unsupported audio buffer.');
 const bytes=new Uint8Array(samples.length*2),view=new DataView(bytes.buffer);let peak=0;
 for(let i=0;i<samples.length;i++){if(!Number.isFinite(samples[i]))throw new Error('Invalid microphone sample.');const value=Math.max(-1,Math.min(1,samples[i]));peak=Math.max(peak,Math.abs(value));view.setInt16(i*2,Math.round(value*(value<0?32768:32767)),true);}
 return {bytes,peak};
}
// A weak network stops capture instead of silently accumulating seconds of old sermon audio.
export class PcmStreamSender{
 private queue:Uint8Array[]=[];private sending=false;private running=true;private sequence=0;private controller:AbortController|null=null;
 constructor(private send:(sequence:number,bytes:Uint8Array,signal:AbortSignal)=>Promise<void>,private failed:(error:Error)=>void){}
 enqueue(bytes:Uint8Array){if(!this.running)return;if(this.queue.length>=3){this.fail(new Error('Wi-Fi cannot keep up with live phone audio. Move closer and restart the microphone.'));return;}this.queue.push(bytes.slice());void this.drain();}
 stop(){this.running=false;this.queue=[];this.controller?.abort();}
 private fail(error:Error){if(!this.running)return;this.stop();this.failed(error);}
 private async drain(){if(this.sending)return;this.sending=true;try{while(this.running&&this.queue.length){const packet=this.queue.shift()!;this.controller=new AbortController();await this.send(this.sequence++,packet,this.controller.signal);}}catch(error){if(this.running)this.fail(error instanceof Error?error:new Error('Phone audio connection stopped.'));}finally{this.sending=false;this.controller=null;}}
}
