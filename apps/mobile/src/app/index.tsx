import { Redirect } from 'expo-router'
import { ActivityIndicator, View } from 'react-native'
import { useAuth } from '@/auth/AuthProvider'

export default function Index() {
  const { loading, profile } = useAuth()
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator accessibilityLabel="Yükleniyor" />
      </View>
    )
  }
  return <Redirect href={profile ? '/gecis' : '/giris'} />
}
