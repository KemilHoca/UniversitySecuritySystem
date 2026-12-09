// Profil / hesap bilgileri, kart durumu, kayıp kart bildirimi, parola ve çıkış.
import { useCallback, useState } from 'react'
import { Alert, Platform, ScrollView, Text, View } from 'react-native'
import { router, useFocusEffect } from 'expo-router'
import { useAuth } from '@/auth/AuthProvider'
import { Button, Card, DemoBanner, Field, Message, s } from '@/components/ui'
import { errorMessage, formatDateTime, label } from '@/lib/format'
import { supabase, type Tables } from '@/lib/supabase'

interface Detail {
  ogrenci: Tables<'ogrenciler'> | null
  personel: Tables<'personeller'> | null
  cards: Tables<'kartlar'>[]
  vehicle: (Tables<'araclar'> & { arac_izinleri: Tables<'arac_izinleri'>[] }) | null
}

function confirm(title: string, message: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`))
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Vazgeç', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Bildir', style: 'destructive', onPress: () => resolve(true) },
    ]),
  )
}

export default function AccountScreen() {
  const { profile, signOut } = useAuth()
  const [detail, setDetail] = useState<Detail | null>(null)
  const [note, setNote] = useState('')
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!profile) return
    const id = profile.kullanici_id
    const [o, p, k, a] = await Promise.all([
      supabase.from('ogrenciler').select('*').eq('kullanici_id', id).maybeSingle(),
      supabase.from('personeller').select('*').eq('kullanici_id', id).maybeSingle(),
      supabase.from('kartlar').select('*').eq('kullanici_id', id).order('verilis_tarihi', { ascending: false }),
      supabase.from('araclar').select('*, arac_izinleri(*)').eq('kullanici_id', id).maybeSingle(),
    ])
    const err = o.error ?? p.error ?? k.error ?? a.error
    if (err) return setMessage({ tone: 'error', text: errorMessage(err) })
    setDetail({ ogrenci: o.data, personel: p.data, cards: k.data ?? [], vehicle: a.data as Detail['vehicle'] })
  }, [profile])

  useFocusEffect(useCallback(() => { void load() }, [load]))

  const activeCard = detail?.cards.find((c) => c.durum === 'aktif')
  const now = Date.now()
  const validPermit = detail?.vehicle?.arac_izinleri.find((i) => !i.iptal_zamani && new Date(i.baslangic_zamani).getTime() <= now && new Date(i.bitis_zamani).getTime() > now)

  async function reportLost() {
    if (!(await confirm('Kayıp kart bildirimi', 'Kartınız hemen kullanıma kapatılacak ve geri açılamayacak. Yeni kart için güvenlik/idari birime başvurmanız gerekir. Devam edilsin mi?'))) return
    setBusy(true)
    const { error } = await supabase.rpc('kayip_kart_bildir', { p_aciklama: note.trim() || undefined })
    setBusy(false)
    if (error) return setMessage({ tone: 'error', text: errorMessage(error) })
    setNote('')
    setMessage({ tone: 'success', text: 'Kayıp kart bildiriminiz alındı. Kartınız kullanıma kapatıldı.' })
    void load()
  }

  return (
    <View style={s.screen}>
      <DemoBanner />
      <ScrollView contentContainerStyle={s.content}>
        {message && <Message tone={message.tone}>{message.text}</Message>}
        <Card title={`${profile?.ad ?? ''} ${profile?.soyad ?? ''}`}>
          <Text>{label('kullanici_turu', profile?.kullanici_turu)}{detail?.personel ? ` · ${label('personel_turu', detail.personel.personel_turu)}` : ''}</Text>
          {detail?.ogrenci && (
            <>
              <Text style={s.muted}>Öğrenci no: {detail.ogrenci.ogrenci_no}</Text>
              <Text style={s.muted}>{detail.ogrenci.fakulte} · {detail.ogrenci.bolum}{detail.ogrenci.sinif ? ` · ${detail.ogrenci.sinif}. sınıf` : ''}</Text>
            </>
          )}
          {detail?.personel && (
            <>
              <Text style={s.muted}>Personel no: {detail.personel.personel_no}</Text>
              <Text style={s.muted}>{detail.personel.birim_adi}{detail.personel.unvan ? ` · ${detail.personel.unvan}` : ''}</Text>
            </>
          )}
        </Card>

        <Card title="Kartım">
          {activeCard ? (
            <>
              <Text>Durum: <Text style={{ fontWeight: '700' }}>{label('kart_durumu', activeCard.durum)}</Text></Text>
              <Text style={s.muted}>Kart no: •••• {activeCard.kart_uid.slice(-4)} · Veriliş: {formatDateTime(activeCard.verilis_tarihi)}</Text>
              <Field label="Açıklama (isteğe bağlı)" value={note} onChangeText={setNote} placeholder="Ör. kampüste kayboldu" maxLength={300} />
              <Button title="Kartımı kayıp olarak bildir" variant="danger" onPress={reportLost} loading={busy} />
            </>
          ) : (
            <Text style={s.muted}>Aktif kartınız yok. {detail?.cards[0] ? `Son kart durumu: ${label('kart_durumu', detail.cards[0].durum)}.` : ''} Yeni kart için ilgili birime başvurun.</Text>
          )}
        </Card>

        {detail?.vehicle && (
          <Card title="Aracım">
            <Text>Plaka: <Text style={{ fontWeight: '700' }}>{detail.vehicle.plaka}</Text></Text>
            <Text style={s.muted}>{validPermit ? `Araç izni geçerli: ${formatDateTime(validPermit.bitis_zamani)} tarihine kadar` : 'Geçerli araç izniniz yok.'}</Text>
          </Card>
        )}

        <Card title="Güvenlik">
          <Button title="Parolamı Değiştir" variant="secondary" onPress={() => router.push('/parola')} />
          <Button title="Çıkış yap" variant="secondary" onPress={() => signOut()} />
        </Card>
        <View style={{ height: 8 }} />
      </ScrollView>
    </View>
  )
}
