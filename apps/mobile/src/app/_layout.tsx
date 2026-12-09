import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider } from '@/auth/AuthProvider'

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerTitleAlign: 'center' }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="giris" options={{ headerShown: false }} />
          <Stack.Screen name="(sekmeler)" options={{ headerShown: false }} />
          <Stack.Screen name="tara" options={{ title: 'Turnike QR kodunu okut', presentation: 'modal' }} />
          <Stack.Screen name="parola" options={{ title: 'Parolamı Değiştir' }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  )
}
