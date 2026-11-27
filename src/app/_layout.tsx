import {InstallationAnalytics} from '../analytics/InstallationAnalytics';
import {BackgroundUpdates} from '../updates/BackgroundUpdates';
import React from 'react';
import {Slot} from 'expo-router';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {RemoteProvider} from '../state/RemoteProvider';
import {PhoneAudioProvider} from '../state/PhoneAudioProvider';
import {WorkspaceShell} from '../components/WorkspaceShell';
export default function Layout(){return <SafeAreaProvider><RemoteProvider><PhoneAudioProvider><BackgroundUpdates/><InstallationAnalytics/><WorkspaceShell><Slot/></WorkspaceShell></PhoneAudioProvider></RemoteProvider></SafeAreaProvider>;}
