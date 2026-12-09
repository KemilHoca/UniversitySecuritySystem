// Sade, okunaklı ve erişilebilir temel bileşenler.
import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'

export const colors = {
  bg: '#f1f5f9', card: '#ffffff', text: '#0f172a', muted: '#64748b', border: '#cbd5e1',
  primary: '#1d4ed8', danger: '#b91c1c', success: '#047857', warn: '#92400e', warnBg: '#fef3c7',
}

export function Button({ title, onPress, variant = 'primary', disabled, loading }: {
  title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger'; disabled?: boolean; loading?: boolean
}) {
  const bg = variant === 'primary' ? colors.primary : variant === 'danger' ? colors.danger : colors.card
  const fg = variant === 'secondary' ? colors.text : '#fff'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [s.button, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, variant === 'secondary' && s.secondary]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  )
}

export function Field({ label, ...props }: { label: string } & TextInputProps) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} style={s.input} {...props} />
    </View>
  )
}

export const Card = ({ children, title }: { children: ReactNode; title?: string }) => (
  <View style={s.card}>
    {title && <Text style={s.cardTitle}>{title}</Text>}
    {children}
  </View>
)

export function Message({ tone, children }: { tone: 'error' | 'success' | 'info' | 'warn'; children: ReactNode }) {
  const color = tone === 'error' ? colors.danger : tone === 'success' ? colors.success : tone === 'warn' ? colors.warn : colors.primary
  return (
    <View accessibilityRole={tone === 'error' ? 'alert' : undefined} style={[s.message, { borderColor: color }]}>
      <Text style={{ color }}>{children}</Text>
    </View>
  )
}

export const DemoBanner = () => (
  <View style={s.demo}><Text style={s.demoText}>DEMO / TEST — Tüm veriler sahtedir. Gerçek kişisel veri girmeyin.</Text></View>
)

export const s = StyleSheet.create({
  button: { borderRadius: 8, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  secondary: { borderWidth: 1, borderColor: colors.border },
  buttonText: { fontSize: 16, fontWeight: '600' },
  label: { fontSize: 14, fontWeight: '500', color: colors.text },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, backgroundColor: '#fff', color: colors.text },
  card: { backgroundColor: colors.card, borderRadius: 10, padding: 16, gap: 10, borderWidth: 1, borderColor: '#e2e8f0' },
  cardTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  message: { borderLeftWidth: 4, paddingVertical: 8, paddingHorizontal: 10, backgroundColor: '#fff', borderRadius: 4 },
  demo: { backgroundColor: colors.warnBg, paddingVertical: 4, paddingHorizontal: 8 },
  demoText: { color: '#78350f', fontSize: 11, textAlign: 'center', fontWeight: '600' },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12 },
  muted: { color: colors.muted, fontSize: 13 },
  h1: { fontSize: 22, fontWeight: '700', color: colors.text },
})
