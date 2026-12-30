import React from 'react';
import { Redirect, type Href } from 'expo-router';
export default function Screen(){return <Redirect href={'/(auth)/login' as Href}/>;}
