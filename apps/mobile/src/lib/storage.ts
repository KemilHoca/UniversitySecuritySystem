// Oturum belirteçlerinin saklanması.
// Telefonda: expo-secure-store (iOS Keychain / Android Keystore). Bazı iOS sürümleri
// ~2 KB üzerindeki değerleri reddettiği için değer parçalara bölünerek saklanır.
// Web önizlemesinde SecureStore yoktur; yalnızca geliştirme amaçlı localStorage kullanılır.
import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'

const CHUNK = 1800
const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_')

const nativeStorage = {
  async getItem(key: string): Promise<string | null> {
    const k = safeKey(key)
    const count = await SecureStore.getItemAsync(`${k}.n`)
    if (!count) return null
    const parts: string[] = []
    for (let i = 0; i < Number(count); i++) {
      const part = await SecureStore.getItemAsync(`${k}.${i}`)
      if (part === null) return null
      parts.push(part)
    }
    return parts.join('')
  },
  async setItem(key: string, value: string): Promise<void> {
    const k = safeKey(key)
    await nativeStorage.removeItem(key)
    const parts = value.match(new RegExp(`.{1,${CHUNK}}`, 'gs')) ?? ['']
    for (let i = 0; i < parts.length; i++) await SecureStore.setItemAsync(`${k}.${i}`, parts[i])
    await SecureStore.setItemAsync(`${k}.n`, String(parts.length))
  },
  async removeItem(key: string): Promise<void> {
    const k = safeKey(key)
    const count = Number((await SecureStore.getItemAsync(`${k}.n`)) ?? 0)
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${k}.${i}`)
    await SecureStore.deleteItemAsync(`${k}.n`)
  },
}

const webStorage = {
  getItem: async (key: string) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(key)),
  setItem: async (key: string, value: string) => { if (typeof localStorage !== 'undefined') localStorage.setItem(key, value) },
  removeItem: async (key: string) => { if (typeof localStorage !== 'undefined') localStorage.removeItem(key) },
}

export const sessionStorage = Platform.OS === 'web' ? webStorage : nativeStorage
