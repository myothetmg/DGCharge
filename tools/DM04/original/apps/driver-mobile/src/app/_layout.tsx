import React from 'react';
import {SessionProvider,useSession} from '../features/auth/session';
import {AppButton,AppScreen,AppText} from '../ui';
import { LanguageProvider } from '../i18n';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  SafeAreaProvider,
} from 'react-native-safe-area-context';

import {
  ThemeProvider,
  useAppTheme,
} from '../ui';

function RootNavigator() {
  const { colors, mode } = useAppTheme();
  const session=useSession();
  if(session.state==='loading') return <AppScreen><AppText>Restoring session...</AppText></AppScreen>;

  return (
    <>
      <StatusBar
        style={mode === 'dark' ? 'light' : 'dark'}
      />

      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: colors.background,
          },
        }}
      >
        <Stack.Protected guard={session.state==='signed-out'}><Stack.Screen name="(auth)" /></Stack.Protected>

        <Stack.Protected guard={session.state==='signed-in'}>
          <Stack.Screen name="(tabs)" options={{headerShown:true,title:"DGCharge",headerRight:()=> <AppButton title="Logout" disabled={session.busy} onPress={()=>{void session.logout().catch(()=>{});}} />}} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LanguageProvider>
          <SessionProvider><RootNavigator /></SessionProvider>
        </LanguageProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
