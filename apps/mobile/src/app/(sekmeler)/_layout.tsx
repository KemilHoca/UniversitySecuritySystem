import { Redirect, Tabs } from 'expo-router'
import { Text, type ColorValue } from 'react-native'
import { useAuth } from '@/auth/AuthProvider'
import { colors } from '@/components/ui'

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => <Text style={{ color, fontSize: 18 }} accessibilityElementsHidden>{glyph}</Text>

export default function TabsLayout() {
  const { loading, profile } = useAuth()
  if (!loading && !profile) return <Redirect href="/giris" />
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.primary, headerTitleAlign: 'center' }}>
      <Tabs.Screen name="gecis" options={{ title: 'QR ile Geçiş', tabBarLabel: 'Geçiş', tabBarIcon: icon('▣') }} />
      <Tabs.Screen name="gecmis" options={{ title: 'Geçiş Geçmişim', tabBarLabel: 'Geçmişim', tabBarIcon: icon('☰') }} />
      <Tabs.Screen name="hesap" options={{ title: 'Hesabım', tabBarLabel: 'Hesabım', tabBarIcon: icon('●') }} />
    </Tabs>
  )
}
