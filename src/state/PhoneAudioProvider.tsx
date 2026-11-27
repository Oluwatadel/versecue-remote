import React,{createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import * as Crypto from 'expo-crypto';
import {fromByteArray} from 'base64-js';
import type {AudioRecorder} from 'react-native-audio-api';
import {RemoteClient,type Session} from '../protocol';
import {useRemote} from './RemoteProvider';
import {pcm16,PcmStreamSender} from '../audio/pcmStream';
import {setPhoneAudioActive} from '../audio/phoneActivity';
const client=new RemoteClient(n=>Crypto.getRandomBytes(n)),AWAKE='versevio-phone-microphone';
type Device={id:string;name:string};
type State={status:'idle'|'starting'|'streaming'|'error';error:string;level:number;inputs:Device[];input:string;refreshInputs:()=>Promise<void>;selectInput:(value:string)=>Promise<void>;start:()=>Promise<void>;stop:(reason?:string)=>Promise<void>};
const Context=createContext<State|null>(null);
type Resources={session:Session;recorder?:AudioRecorder;sender?:PcmStreamSender;cleanups:(()=>void)[]};
export function PhoneAudioProvider({children}:{children:React.ReactNode}){
 const{session,snapshot}=useRemote(),[status,setStatus]=useState<State['status']>('idle'),[error,setError]=useState(''),[level,setLevel]=useState(0),[inputs,setInputs]=useState<Device[]>([]),[input,setInput]=useState('default');
 const resources=useRef<Resources|null>(null),generation=useRef(0),starting=useRef(false),selected=useRef('default'),mounted=useRef(true),latest=useRef({session,snapshot});useEffect(()=>{latest.current={session,snapshot};},[session,snapshot]);
 const stop=useCallback(async(reason='')=>{
  generation.current++;const current=resources.current;resources.current=null;setPhoneAudioActive(false);
  current?.sender?.stop();current?.cleanups.forEach(clean=>clean());
  if(mounted.current){setStatus(reason?'error':'idle');setError(reason);setLevel(0);}
  if(current){try{await current.recorder?.stop();}catch{}current.recorder?.clearOnAudioReady();current.recorder?.clearOnError();
   try{const{AudioManager}=await import('react-native-audio-api');if(!resources.current)await AudioManager.setAudioSessionActivity(false);}catch{}
   try{await client.command(current.session,'phone-mic-stop');}catch{}
  }
  try{const awake=await import('expo-keep-awake');await awake.deactivateKeepAwake(AWAKE);}catch{}
 },[]);
 const refreshInputs=useCallback(async()=>{try{if(!latest.current.snapshot?.aiAvailable)throw new Error('Phone microphone requires Pro access.');const{AudioManager}=await import('react-native-audio-api');if(await AudioManager.requestRecordingPermissions()!=='Granted')throw new Error('Microphone permission is required.');if(starting.current)return;const temporary=!resources.current;if(temporary){AudioManager.setSystemOptions({ios:{category:'record',mode:'default',options:[]}});await AudioManager.setAudioSessionActivity(true);}try{const devices=await AudioManager.getDevicesInfo();setInputs(devices.availableInputs.map(device=>({id:device.id,name:device.name})));}finally{if(temporary&&!resources.current)await AudioManager.setAudioSessionActivity(false);}}catch(e){setError((e as Error).message);}},[]);
 const start=useCallback(async()=>{
  if(starting.current||resources.current)return;
  const{session:paired,snapshot:state}=latest.current;
  if(!paired||!state?.aiAvailable){setError('Phone microphone requires a paired desktop with Pro AI access.');return;}
  if(!state.phoneAudio?.selected){setError('Select Phone microphone in the desktop microphone list and click Save first.');return;}
  starting.current=true;const ticket=++generation.current,current:Resources={session:paired,cleanups:[]};resources.current=current;setStatus('starting');setError('');setPhoneAudioActive(true);
  const check=()=>{if(ticket!==generation.current||resources.current!==current||AppState.currentState!=='active')throw new Error('Phone microphone start was cancelled.');};
  try{
   const{AudioManager,AudioRecorder}=await import('react-native-audio-api');check();
   if(await AudioManager.requestRecordingPermissions()!=='Granted')throw new Error('Microphone permission is required.');check();
   AudioManager.setSystemOptions({ios:{category:'record',mode:'default',options:[]}});
   await AudioManager.setInputDevice(selected.current);check();await AudioManager.setAudioSessionActivity(true);check();
   let ready=await client.command(paired,'phone-mic-start');check();const deadline=Date.now()+60000;
   while(ready.listening!=='listening'||!ready.phoneAudio?.capturing){
    if(!ready.aiAvailable||!ready.phoneAudio?.streamId)throw new Error(ready.notice||'Desktop could not prepare phone transcription.');
    if(Date.now()>deadline)throw new Error('Desktop model preparation took too long. Check its status and try again.');
    await new Promise(resolve=>setTimeout(resolve,300));check();ready=await client.state(paired);
   }
   const streamId=ready.phoneAudio.streamId!;
   current.sender=new PcmStreamSender(async(sequence,bytes,signal)=>{const reply=await client.audio(paired,{streamId,sequence,pcm:fromByteArray(bytes),sampleRate:16000,channels:1},signal);if(reply.accepted!==sequence)throw new Error('Invalid phone audio acknowledgement.');},reason=>{void stop(reason.message);});
   current.recorder=new AudioRecorder({androidInputPreset:'voiceRecognition',iosVoiceProcessing:false});
   let shown=0;
   const callback=current.recorder.onAudioReady({sampleRate:16000,bufferLength:1600,channelCount:1},({buffer,numFrames})=>{
    if(resources.current!==current)return;
    try{if(buffer.sampleRate!==16000)throw new Error('This audio input cannot provide the required speech sample rate.');const packet=pcm16(buffer.getChannelData(0).slice(0,numFrames));current.sender?.enqueue(packet.bytes);if(Date.now()-shown>250){shown=Date.now();setLevel(packet.peak);}}catch(e){void stop((e as Error).message);}
   });if(callback.status==='error')throw new Error(callback.message);
   current.recorder.onError(reason=>{if(resources.current===current)void stop(reason.message);});
   AudioManager.observeAudioInterruptions(true);
   const interruption=AudioManager.addSystemEventListener('interruption',event=>{if(event.type==='began')void stop('A call or audio interruption stopped the phone microphone. Restart when ready.');});current.cleanups.push(()=>interruption.remove());
   const route=AudioManager.addSystemEventListener('routeChange',event=>{if(event.reason==='OldDeviceUnavailable'||event.reason==='NoSuitableRouteForCategory')void stop('The selected microphone was disconnected. Choose an input and restart.');});current.cleanups.push(()=>route.remove());
   const result=await current.recorder.start();check();if(result.status==='error')throw new Error(result.message);
   const awake=await import('expo-keep-awake');await awake.activateKeepAwakeAsync(AWAKE);check();setStatus('streaming');
  }catch(e){if(resources.current===current)await stop((e as Error).message);else{try{await current.recorder?.stop();if(!resources.current){const{AudioManager}=await import('react-native-audio-api');await AudioManager.setAudioSessionActivity(false);}}catch{}}}
  finally{starting.current=false;}
 },[stop]);
 const selectInput=useCallback(async(value:string)=>{const restart=resources.current!==null;await stop();selected.current=value;setInput(value);if(restart)await start();},[start,stop]);
 useEffect(()=>{mounted.current=true;const event=AppState.addEventListener('change',value=>{if(value!=='active'&&resources.current)void stop('Phone microphone paused because the app left the foreground. Reopen this screen to restart.');});return()=>{mounted.current=false;event.remove();void stop();};},[stop]);
 useEffect(()=>{if(resources.current&&(session?.sessionId!==resources.current.session.sessionId||snapshot?.aiAvailable===false))void stop('Connection or Pro access ended. Phone microphone stopped.');},[session?.sessionId,snapshot?.aiAvailable,stop]);
 return <Context.Provider value={{status,error,level,inputs,input,refreshInputs,selectInput,start,stop}}>{children}</Context.Provider>;
}
export function usePhoneAudio(){const value=useContext(Context);if(!value)throw new Error('PhoneAudioProvider is missing');return value;}
