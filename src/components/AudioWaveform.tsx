import React,{useState} from 'react';
import {View} from 'react-native';
import {useRemote} from '../state/RemoteProvider';
import {useUI} from './UI';
export function AudioWaveform(){const {snapshot}=useRemote(),{colors}=useUI();const level=Math.max(0,Math.min(100,snapshot?.micLevel||0)),listening=snapshot?.listening==='listening';const [history,setHistory]=useState({level,listening,samples:Array<number>(24).fill(0)});if(history.level!==level||history.listening!==listening)setHistory({level,listening,samples:listening?[...history.samples.slice(1),level]:Array<number>(24).fill(0)});const levels=history.samples;return <View accessibilityLabel={listening?'Microphone signal':'Microphone paused'} style={{height:24,flexDirection:'row',alignItems:'center',gap:2}}>{levels.map((value,index)=><View key={index} style={{width:3,height:2+22*Math.sqrt(value/100),borderRadius:2,backgroundColor:colors.accentText,opacity:listening?1:.35}}/>)}</View>;}
