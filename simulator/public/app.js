// Simülatör kontrol arayüzü (sade, çerçevesiz JavaScript).
const $ = (sel, el = document) => el.querySelector(sel)
const h = (tag, attrs = {}, ...children) => {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v === true ? '' : v)
  }
  for (const c of children.flat()) el.append(c instanceof Node ? c : document.createTextNode(String(c)))
  return el
}
const saat = (iso) => (iso ? new Date(iso).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul' }) : '—')
const ACANLAR = { sunucu_karari: 'sunucu kararı', terminal_komutu: 'merkez komutu (terminal / QR onayı)', fiziksel_dugme: 'fiziksel düğme' }

async function api(path, body) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json()
  if (!res.ok) throw new Error(data.hata || 'İşlem başarısız.')
  return data
}

function showResult(el, r) {
  el.className = `sonuc ${r.outcome ?? (r.ok ? 'izin' : 'ret')}`
  el.textContent = r.message
}

function renderController(d) {
  const root = h('section', { class: 'denetleyici', id: `d-${d.kod}` })
  const kampus = d.kampusGirisi === 'kuzey' ? 'Kuzey' : 'Güney'
  root.append(
    h('div', { class: 'ust' },
      h('h2', {}, `${kampus} girişi — ${d.kod}`),
      h('span', { class: 'rozet gri', 'data-durum': '' }, '…'),
    ),
  )
  if (d.hata) {
    root.append(h('p', { class: 'uyari-kutu' }, d.hata, ' Kurulum: simulator klasöründe "npm run kurulum:yerel" (yerel) veya yönetici panelinden anahtar üretin.'))
    return root
  }
  const agBtn = h('button', { class: 'tehlike', onclick: async () => {
    await api('/api/ag', { denetleyici: d.kod, kesik: agBtn.dataset.kesik !== 'true' })
  } }, 'Bağlantıyı kes')
  const aktarBtn = h('button', { class: 'ikincil', onclick: () => api('/api/aktar', { denetleyici: d.kod }) }, 'Kuyruğu şimdi aktar')
  root.append(h('div', { class: 'satir' }, agBtn, h('span', { 'data-kuyruk': '' }, ''), aktarBtn))
  root.agBtn = agBtn

  // Turnikeler
  root.append(h('h3', {}, 'Yaya turnikeleri (her biri: dış okuyucu = giriş, iç okuyucu = çıkış)'))
  const grid = h('div', { class: 'kapilar' })
  for (const t of d.turnikeler) {
    const kart = h('div', { class: 'kapi', id: `k-${t}` },
      h('div', { class: 'kapi-baslik' }, h('span', {}, t), h('span', { class: 'durum kapali', 'data-kapi': t }, 'KAPALI')),
      h('div', { class: 'muted', 'data-son': t }, ''),
    )
    for (const [taraf, etiket] of [['DIS', 'Dış/giriş'], ['IC', 'İç/çıkış']]) {
      const okuyucu = `${t}-${taraf}`
      const input = h('input', { list: 'kartlar', placeholder: 'Kart UID', 'aria-label': `${okuyucu} kart UID` })
      const sonuc = h('div', { class: 'sonuc' })
      const okut = h('button', { onclick: async () => {
        try { showResult(sonuc, await api('/api/kart', { denetleyici: d.kod, okuyucu, uid: input.value })) } catch (e) { showResult(sonuc, { outcome: 'hata', message: e.message }) }
      } }, 'Kart okut')
      const qrInput = h('input', { placeholder: 'Mobil QR içeriği (USS1:…)', 'aria-label': `${okuyucu} QR` })
      const qrBtn = h('button', { class: 'ikincil', onclick: async () => {
        try { showResult(sonuc, await api('/api/qr', { denetleyici: d.kod, okuyucu, icerik: qrInput.value })) } catch (e) { showResult(sonuc, { outcome: 'hata', message: e.message }) }
      } }, 'QR okut')
      const chBtn = h('button', { class: 'ikincil', onclick: async () => {
        try {
          const ch = await api('/api/challenge', { denetleyici: d.kod, okuyucu })
          $('#qrBaslik').textContent = `${okuyucu} — challenge QR`
          $('#qrResim').src = ch.resim
          $('#qrIcerik').textContent = ch.qr_icerigi
          $('#qrSure').textContent = `Geçerlilik: ${saat(ch.son_gecerlilik)}'e kadar`
          $('#qrDialog').showModal()
        } catch (e) { showResult(sonuc, { outcome: 'hata', message: e.message }) }
      } }, 'Ekranda QR göster')
      kart.append(
        h('div', { class: 'okuyucu' }, h('span', { class: 'muted' }, etiket), input, okut),
        h('div', { class: 'qr-satir' }, qrInput, qrBtn, chBtn),
        sonuc,
      )
    }
    grid.append(kart)
  }
  root.append(grid)

  // Bariyerler
  root.append(h('h3', {}, 'Araç bariyerleri (tek yönlü)'))
  const bgrid = h('div', { class: 'kapilar' })
  for (const b of d.bariyerler) {
    const plaka = h('input', { list: 'plakalar', placeholder: 'Plaka', 'aria-label': `${b.kod} plaka` })
    const sonuc = h('div', { class: 'sonuc' })
    bgrid.append(h('div', { class: 'kapi', id: `k-${b.kod}` },
      h('div', { class: 'kapi-baslik' }, h('span', {}, `${b.kod} (${b.yon === 'giris' ? 'giriş' : 'çıkış'})`), h('span', { class: 'durum kapali', 'data-kapi': b.kod }, 'KAPALI')),
      h('div', { class: 'muted', 'data-son': b.kod }, ''),
      h('div', { class: 'okuyucu' }, h('span', { class: 'muted' }, 'ANPR*'), plaka, h('button', { onclick: async () => {
        try { showResult(sonuc, await api('/api/plaka', { denetleyici: d.kod, bariyer: b.kod, plaka: plaka.value, guven: 91 })) } catch (e) { showResult(sonuc, { outcome: 'hata', message: e.message }) }
      } }, 'Plaka okut')),
      sonuc,
    ))
  }
  root.append(bgrid, h('p', { class: 'muted' }, '* Kampüste plaka tanıma cihazı varsayılmaz; plaka normalde güvenlik terminalinde elle girilir. Bu düğme gelecekteki ANPR adaptör yolunu gösterir.'))

  // Fiziksel manuel kontrol
  const kapiSec = h('select', { 'aria-label': 'Kapı' }, ...d.turnikeler.map((t) => h('option', { value: t }, t)), ...d.bariyerler.map((b) => h('option', { value: b.kod }, b.kod)))
  const yonSec = h('select', { 'aria-label': 'Yön' }, h('option', { value: 'giris' }, 'Giriş'), h('option', { value: 'cikis' }, 'Çıkış'))
  const ziyaretciMi = h('input', { type: 'checkbox', 'aria-label': 'Ziyaretçi girişi' })
  const zAd = h('input', { placeholder: 'Ziyaretçi adı' })
  const zSoyad = h('input', { placeholder: 'Soyadı' })
  const zNeden = h('select', { 'aria-label': 'Geliş nedeni' }, h('option', { value: '' }, 'Geliş nedeni…'),
    h('option', { value: 'ziyaret' }, 'Ziyaret'), h('option', { value: 'gorevli_teknik' }, 'Görevli/Teknik İş'), h('option', { value: 'teslimat' }, 'Teslimat'), h('option', { value: 'diger' }, 'Diğer'))
  const zDetay = h('input', { placeholder: 'Ek detay (zorunlu)' })
  const zKisi = h('input', { placeholder: 'Ziyaret edilen kişi/birim' })
  const fSonuc = h('div', { class: 'sonuc' })
  root.append(h('div', { class: 'fiziksel' },
    h('h3', {}, 'Kulübe fiziksel manuel kontrolü (kablolu, buluttan bağımsız)'),
    h('p', { class: 'muted' }, 'Gerçek kurulumda bu düğme kapı kartını doğrudan tetikler ve sunucu bağlantısına ihtiyaç duymaz. Olay, bağlantı varsa hemen, yoksa bağlantı gelince merkeze aktarılır. Acil çıkış her koşulda yazılımdan bağımsızdır.'),
    h('div', { class: 'satir' }, kapiSec, yonSec, h('label', {}, ziyaretciMi, ' Ziyaretçi girişi')),
    h('div', { class: 'satir' }, zAd, zSoyad, zNeden, zDetay, zKisi),
    h('div', { class: 'satir' }, h('button', { class: 'tehlike', onclick: async () => {
      const ziyaretci = ziyaretciMi.checked ? { ad: zAd.value, soyad: zSoyad.value, gelis_nedeni: zNeden.value, neden_detayi: zDetay.value, ziyaret_edilen_kisi: zKisi.value || undefined } : undefined
      try { showResult(fSonuc, await api('/api/fiziksel', { denetleyici: d.kod, kapi: kapiSec.value, yon: yonSec.value, ziyaretci })) } catch (e) { showResult(fSonuc, { ok: false, message: e.message }) }
    } }, 'Fiziksel düğmeye bas')),
    fSonuc,
  ))
  return root
}

function updateStates(list) {
  for (const d of list) {
    const root = document.getElementById(`d-${d.kod}`)
    if (!root) continue
    const rozet = root.querySelector('[data-durum]')
    if (d.hata) { rozet.textContent = 'Yapılandırılmamış'; rozet.className = 'rozet gri'; continue }
    rozet.textContent = d.cevrimici ? 'Merkeze bağlı (çevrimiçi)' : 'ÇEVRİMDIŞI — otomatik doğrulama durdu'
    rozet.className = `rozet ${d.cevrimici ? 'yesil' : 'kirmizi'}`
    if (root.agBtn) {
      root.agBtn.dataset.kesik = String(d.agKesik)
      root.agBtn.textContent = d.agKesik ? 'Bağlantıyı geri getir' : 'Bağlantıyı kes (simülasyon)'
      root.agBtn.className = d.agKesik ? '' : 'tehlike'
    }
    const kuyruk = root.querySelector('[data-kuyruk]')
    if (kuyruk) kuyruk.textContent = `Yerel kuyrukta aktarılmayı bekleyen olay: ${d.kuyruk}`
    for (const k of d.kapilar) {
      const el = root.querySelector(`[data-kapi="${k.code}"]`)
      el.textContent = k.state === 'acik' ? `AÇIK (${k.lastDirection === 'giris' ? 'giriş' : 'çıkış'})` : 'KAPALI'
      el.className = `durum ${k.state}`
      document.getElementById(`k-${k.code}`).classList.toggle('acik', k.state === 'acik')
      root.querySelector(`[data-son="${k.code}"]`).textContent = k.lastOpenedAt ? `Son açılma: ${saat(k.lastOpenedAt)} · ${ACANLAR[k.openedBy] ?? ''}` : 'Henüz açılmadı'
    }
  }
}

function addLog(entry, prepend = true) {
  const li = h('li', { class: entry.seviye }, `${saat(entry.zaman)} [${entry.denetleyici.replace('_DENETLEYICI', '')}] ${entry.mesaj}`)
  const ol = $('#log')
  prepend ? ol.prepend(li) : ol.append(li)
  while (ol.children.length > 300) ol.lastChild.remove()
}

async function init() {
  const data = await fetch('/api/durum').then((r) => r.json())
  $('#merkez').textContent = `Merkez: ${data.merkez || 'tanımsız'} · Kapılar 4 sn sonra kendiliğinden kapanır.`
  const main = $('#denetleyiciler')
  for (const d of data.denetleyiciler) main.append(renderController(d))
  updateStates(data.denetleyiciler)
  data.loglar.forEach((l) => addLog(l, false))
  const es = new EventSource('/api/olaylar')
  es.addEventListener('durum', (e) => updateStates(JSON.parse(e.data)))
  es.addEventListener('log', (e) => addLog(JSON.parse(e.data)))
  $('#qrKapat').addEventListener('click', () => $('#qrDialog').close())
}

init()
