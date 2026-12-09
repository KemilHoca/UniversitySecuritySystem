
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "arac_bariyerleri": {
                  Row: {
                    "aciklama": string | null,"aktif": boolean,"baglanti_durumu": Database["public"]['Enums']["baglanti_durumu"],"bariyer_id": string,"islev": Database["public"]['Enums']["bariyer_islevi"],"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kod": string,"olusturma_tarihi": string,"sira_no": number,"son_acilma_zamani": string | null,"son_sinyal_zamani": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "aciklama"?: string | null,"aktif"?: boolean,"baglanti_durumu"?: Database["public"]['Enums']["baglanti_durumu"],"bariyer_id"?: string,"islev"?: Database["public"]['Enums']["bariyer_islevi"],"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kod": string,"olusturma_tarihi"?: string,"sira_no": number,"son_acilma_zamani"?: string | null,"son_sinyal_zamani"?: string | null
                  }
                  Update: {
                    "aciklama"?: string | null,"aktif"?: boolean,"baglanti_durumu"?: Database["public"]['Enums']["baglanti_durumu"],"bariyer_id"?: string,"islev"?: Database["public"]['Enums']["bariyer_islevi"],"kampus_girisi"?: Database["public"]['Enums']["kampus_girisi"],"kod"?: string,"olusturma_tarihi"?: string,"sira_no"?: number,"son_acilma_zamani"?: string | null,"son_sinyal_zamani"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"arac_izinleri": {
                  Row: {
                    "arac_id": string,"arac_izni_id": string,"baslangic_zamani": string,"bitis_zamani": string,"iptal_nedeni": string | null,"iptal_zamani": string | null,"olusturan_yonetici_id": string | null,"olusturma_tarihi": string
                  }
                  ComputedFields: never
                  Insert: {
                    "arac_id": string,"arac_izni_id"?: string,"baslangic_zamani": string,"bitis_zamani": string,"iptal_nedeni"?: string | null,"iptal_zamani"?: string | null,"olusturan_yonetici_id"?: string | null,"olusturma_tarihi"?: string
                  }
                  Update: {
                    "arac_id"?: string,"arac_izni_id"?: string,"baslangic_zamani"?: string,"bitis_zamani"?: string,"iptal_nedeni"?: string | null,"iptal_zamani"?: string | null,"olusturan_yonetici_id"?: string | null,"olusturma_tarihi"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "arac_izinleri_arac_id_fkey"
      columns: ["arac_id"]
isOneToOne: false
      referencedRelation: "araclar"
      referencedColumns: ["arac_id"]
    },{
      foreignKeyName: "arac_izinleri_olusturan_yonetici_id_fkey"
      columns: ["olusturan_yonetici_id"]
isOneToOne: false
      referencedRelation: "yoneticiler"
      referencedColumns: ["kullanici_id"]
    }
                  ]
                },"araclar": {
                  Row: {
                    "arac_id": string,"guncelleme_tarihi": string,"kullanici_id": string,"marka_model": string | null,"olusturma_tarihi": string,"plaka": string,"renk": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "arac_id"?: string,"guncelleme_tarihi"?: string,"kullanici_id": string,"marka_model"?: string | null,"olusturma_tarihi"?: string,"plaka": string,"renk"?: string | null
                  }
                  Update: {
                    "arac_id"?: string,"guncelleme_tarihi"?: string,"kullanici_id"?: string,"marka_model"?: string | null,"olusturma_tarihi"?: string,"plaka"?: string,"renk"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "araclar_kullanici_id_fkey"
      columns: ["kullanici_id"]
isOneToOne: true
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    }
                  ]
                },"calisma_saatleri": {
                  Row: {
                    "acik": boolean,"acilis_saati": string,"gun": number,"guncelleme_tarihi": string,"guncelleyen_kullanici_id": string | null,"kapanis_saati": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acik"?: boolean,"acilis_saati": string,"gun": number,"guncelleme_tarihi"?: string,"guncelleyen_kullanici_id"?: string | null,"kapanis_saati": string
                  }
                  Update: {
                    "acik"?: boolean,"acilis_saati"?: string,"gun"?: number,"guncelleme_tarihi"?: string,"guncelleyen_kullanici_id"?: string | null,"kapanis_saati"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calisma_saatleri_guncelleyen_kullanici_id_fkey"
      columns: ["guncelleyen_kullanici_id"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    }
                  ]
                },"demo_donemleri": {
                  Row: {
                    "baslangic_zamani": string,"bitis_zamani": string | null,"donem_id": string,"donem_no": number
                  }
                  ComputedFields: never
                  Insert: {
                    "baslangic_zamani"?: string,"bitis_zamani"?: string | null,"donem_id"?: string,"donem_no": number
                  }
                  Update: {
                    "baslangic_zamani"?: string,"bitis_zamani"?: string | null,"donem_id"?: string,"donem_no"?: number
                  }
                  Relationships: [
                    
                  ]
                },"denetim_kayitlari": {
                  Row: {
                    "ayrintilar": NonNullable<Json>,"denetim_kaydi_id": string,"hedef_kayit_id": string | null,"hedef_tablo": string | null,"islem_turu": string,"islem_yapan_kullanici_id": string | null,"islem_zamani": string,"kayit_ozeti": string,"onceki_ozet": string,"sira_no": number
                  }
                  ComputedFields: never
                  Insert: {
                    "ayrintilar"?: NonNullable<Json>,"denetim_kaydi_id"?: string,"hedef_kayit_id"?: string | null,"hedef_tablo"?: string | null,"islem_turu": string,"islem_yapan_kullanici_id"?: string | null,"islem_zamani"?: string,"kayit_ozeti": string,"onceki_ozet": string,"sira_no": number
                  }
                  Update: {
                    "ayrintilar"?: NonNullable<Json>,"denetim_kaydi_id"?: string,"hedef_kayit_id"?: string | null,"hedef_tablo"?: string | null,"islem_turu"?: string,"islem_yapan_kullanici_id"?: string | null,"islem_zamani"?: string,"kayit_ozeti"?: string,"onceki_ozet"?: string,"sira_no"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "denetim_kayitlari_islem_yapan_kullanici_id_fkey"
      columns: ["islem_yapan_kullanici_id"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    }
                  ]
                },"donanim_denetleyicileri": {
                  Row: {
                    "ad": string,"aktif": boolean,"anahtar_olusturma_tarihi": string | null,"anahtar_ozeti": string | null,"denetleyici_id": string,"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kod": string,"olusturma_tarihi": string,"son_sinyal_zamani": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ad": string,"aktif"?: boolean,"anahtar_olusturma_tarihi"?: string | null,"anahtar_ozeti"?: string | null,"denetleyici_id"?: string,"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kod": string,"olusturma_tarihi"?: string,"son_sinyal_zamani"?: string | null
                  }
                  Update: {
                    "ad"?: string,"aktif"?: boolean,"anahtar_olusturma_tarihi"?: string | null,"anahtar_ozeti"?: string | null,"denetleyici_id"?: string,"kampus_girisi"?: Database["public"]['Enums']["kampus_girisi"],"kod"?: string,"olusturma_tarihi"?: string,"son_sinyal_zamani"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"erisim_kayitlari": {
                  Row: {
                    "arac_id": string | null,"bariyer_id": string | null,"cevrimdisi": boolean,"donem_id": string,"erisim_kaydi_id": string,"gecis_turu": Database["public"]['Enums']["gecis_turu"],"islem_yapan_guvenlik_id": string | null,"istisna": boolean,"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kart_id": string | null,"kart_uid_snapshot": string | null,"kayit_ozeti": string,"kayit_zamani": string,"kaynak": Database["public"]['Enums']["erisim_kaynagi"],"kullanici_id": string | null,"manuel_neden": Database["public"]['Enums']["gelis_nedeni"] | null,"manuel_neden_detayi": string | null,"okuyucu_id": string | null,"olay_kimligi": string,"olay_zamani": string,"onceki_ozet": string,"plaka_snapshot": string | null,"ret_nedeni": Database["public"]['Enums']["ret_nedeni"] | null,"sira_no": number,"sonuc": Database["public"]['Enums']["erisim_sonucu"],"terminal_id": string | null,"turnike_id": string | null,"yon": Database["public"]['Enums']["gecis_yonu"],"ziyaret_id": string | null,"ziyaretci_karti_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "arac_id"?: string | null,"bariyer_id"?: string | null,"cevrimdisi"?: boolean,"donem_id": string,"erisim_kaydi_id"?: string,"gecis_turu": Database["public"]['Enums']["gecis_turu"],"islem_yapan_guvenlik_id"?: string | null,"istisna"?: boolean,"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kart_id"?: string | null,"kart_uid_snapshot"?: string | null,"kayit_ozeti": string,"kayit_zamani"?: string,"kaynak": Database["public"]['Enums']["erisim_kaynagi"],"kullanici_id"?: string | null,"manuel_neden"?: Database["public"]['Enums']["gelis_nedeni"] | null,"manuel_neden_detayi"?: string | null,"okuyucu_id"?: string | null,"olay_kimligi": string,"olay_zamani": string,"onceki_ozet": string,"plaka_snapshot"?: string | null,"ret_nedeni"?: Database["public"]['Enums']["ret_nedeni"] | null,"sira_no": number,"sonuc": Database["public"]['Enums']["erisim_sonucu"],"terminal_id"?: string | null,"turnike_id"?: string | null,"yon": Database["public"]['Enums']["gecis_yonu"],"ziyaret_id"?: string | null,"ziyaretci_karti_id"?: string | null
                  }
                  Update: {
                    "arac_id"?: string | null,"bariyer_id"?: string | null,"cevrimdisi"?: boolean,"donem_id"?: string,"erisim_kaydi_id"?: string,"gecis_turu"?: Database["public"]['Enums']["gecis_turu"],"islem_yapan_guvenlik_id"?: string | null,"istisna"?: boolean,"kampus_girisi"?: Database["public"]['Enums']["kampus_girisi"],"kart_id"?: string | null,"kart_uid_snapshot"?: string | null,"kayit_ozeti"?: string,"kayit_zamani"?: string,"kaynak"?: Database["public"]['Enums']["erisim_kaynagi"],"kullanici_id"?: string | null,"manuel_neden"?: Database["public"]['Enums']["gelis_nedeni"] | null,"manuel_neden_detayi"?: string | null,"okuyucu_id"?: string | null,"olay_kimligi"?: string,"olay_zamani"?: string,"onceki_ozet"?: string,"plaka_snapshot"?: string | null,"ret_nedeni"?: Database["public"]['Enums']["ret_nedeni"] | null,"sira_no"?: number,"sonuc"?: Database["public"]['Enums']["erisim_sonucu"],"terminal_id"?: string | null,"turnike_id"?: string | null,"yon"?: Database["public"]['Enums']["gecis_yonu"],"ziyaret_id"?: string | null,"ziyaretci_karti_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "erisim_kayitlari_arac_id_fkey"
      columns: ["arac_id"]
isOneToOne: false
      referencedRelation: "araclar"
      referencedColumns: ["arac_id"]
    },{
      foreignKeyName: "erisim_kayitlari_bariyer_id_fkey"
      columns: ["bariyer_id"]
isOneToOne: false
      referencedRelation: "arac_bariyerleri"
      referencedColumns: ["bariyer_id"]
    },{
      foreignKeyName: "erisim_kayitlari_donem_id_fkey"
      columns: ["donem_id"]
isOneToOne: false
      referencedRelation: "demo_donemleri"
      referencedColumns: ["donem_id"]
    },{
      foreignKeyName: "erisim_kayitlari_islem_yapan_guvenlik_id_fkey"
      columns: ["islem_yapan_guvenlik_id"]
isOneToOne: false
      referencedRelation: "guvenlikler"
      referencedColumns: ["kullanici_id"]
    },{
      foreignKeyName: "erisim_kayitlari_kart_id_fkey"
      columns: ["kart_id"]
isOneToOne: false
      referencedRelation: "kartlar"
      referencedColumns: ["kart_id"]
    },{
      foreignKeyName: "erisim_kayitlari_kullanici_id_fkey"
      columns: ["kullanici_id"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    },{
      foreignKeyName: "erisim_kayitlari_okuyucu_id_fkey"
      columns: ["okuyucu_id"]
isOneToOne: false
      referencedRelation: "kart_okuyuculari"
      referencedColumns: ["okuyucu_id"]
    },{
      foreignKeyName: "erisim_kayitlari_terminal_id_fkey"
      columns: ["terminal_id"]
isOneToOne: false
      referencedRelation: "guvenlik_terminalleri"
      referencedColumns: ["terminal_id"]
    },{
      foreignKeyName: "erisim_kayitlari_turnike_id_fkey"
      columns: ["turnike_id"]
isOneToOne: false
      referencedRelation: "turnikeler"
      referencedColumns: ["turnike_id"]
    },{
      foreignKeyName: "erisim_kayitlari_ziyaret_id_fkey"
      columns: ["ziyaret_id"]
isOneToOne: false
      referencedRelation: "ziyaretler"
      referencedColumns: ["ziyaret_id"]
    },{
      foreignKeyName: "erisim_kayitlari_ziyaretci_karti_id_fkey"
      columns: ["ziyaretci_karti_id"]
isOneToOne: false
      referencedRelation: "ziyaretci_kartlari"
      referencedColumns: ["ziyaretci_karti_id"]
    }
                  ]
                },"guvenlik_terminalleri": {
                  Row: {
                    "ad": string,"aktif": boolean,"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kod": string,"olusturma_tarihi": string,"terminal_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ad": string,"aktif"?: boolean,"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kod": string,"olusturma_tarihi"?: string,"terminal_id"?: string
                  }
                  Update: {
                    "ad"?: string,"aktif"?: boolean,"kampus_girisi"?: Database["public"]['Enums']["kampus_girisi"],"kod"?: string,"olusturma_tarihi"?: string,"terminal_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"guvenlikler": {
                  Row: {
                    "kullanici_id": string,"kullanici_turu": Database["public"]['Enums']["kullanici_turu"],"sicil_no": string
                  }
                  ComputedFields: never
                  Insert: {
                    "kullanici_id": string,"kullanici_turu"?: Database["public"]['Enums']["kullanici_turu"],"sicil_no": string
                  }
                  Update: {
                    "kullanici_id"?: string,"kullanici_turu"?: Database["public"]['Enums']["kullanici_turu"],"sicil_no"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "guvenlikler_kullanici_fk"
      columns: ["kullanici_id","kullanici_turu"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id","kullanici_turu"]
    }
                  ]
                },"kapi_komutlari": {
                  Row: {
                    "bariyer_id": string | null,"durum": Database["public"]['Enums']["kapi_komut_durumu"],"erisim_kaydi_id": string,"iletilme_zamani": string | null,"komut_id": string,"olusturma_zamani": string,"tamamlanma_zamani": string | null,"turnike_id": string | null,"yon": Database["public"]['Enums']["gecis_yonu"]
                  }
                  ComputedFields: never
                  Insert: {
                    "bariyer_id"?: string | null,"durum"?: Database["public"]['Enums']["kapi_komut_durumu"],"erisim_kaydi_id": string,"iletilme_zamani"?: string | null,"komut_id"?: string,"olusturma_zamani"?: string,"tamamlanma_zamani"?: string | null,"turnike_id"?: string | null,"yon": Database["public"]['Enums']["gecis_yonu"]
                  }
                  Update: {
                    "bariyer_id"?: string | null,"durum"?: Database["public"]['Enums']["kapi_komut_durumu"],"erisim_kaydi_id"?: string,"iletilme_zamani"?: string | null,"komut_id"?: string,"olusturma_zamani"?: string,"tamamlanma_zamani"?: string | null,"turnike_id"?: string | null,"yon"?: Database["public"]['Enums']["gecis_yonu"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "kapi_komutlari_bariyer_id_fkey"
      columns: ["bariyer_id"]
isOneToOne: false
      referencedRelation: "arac_bariyerleri"
      referencedColumns: ["bariyer_id"]
    },{
      foreignKeyName: "kapi_komutlari_erisim_kaydi_id_fkey"
      columns: ["erisim_kaydi_id"]
isOneToOne: true
      referencedRelation: "erisim_kayitlari"
      referencedColumns: ["erisim_kaydi_id"]
    },{
      foreignKeyName: "kapi_komutlari_turnike_id_fkey"
      columns: ["turnike_id"]
isOneToOne: false
      referencedRelation: "turnikeler"
      referencedColumns: ["turnike_id"]
    }
                  ]
                },"kart_okuyuculari": {
                  Row: {
                    "aktif": boolean,"kod": string,"okuyucu_id": string,"olusturma_tarihi": string,"taraf": Database["public"]['Enums']["okuyucu_tarafi"],"turnike_id": string,"yon": Database["public"]['Enums']["gecis_yonu"]
                  }
                  ComputedFields: never
                  Insert: {
                    "aktif"?: boolean,"kod": string,"okuyucu_id"?: string,"olusturma_tarihi"?: string,"taraf": Database["public"]['Enums']["okuyucu_tarafi"],"turnike_id": string,"yon": Database["public"]['Enums']["gecis_yonu"]
                  }
                  Update: {
                    "aktif"?: boolean,"kod"?: string,"okuyucu_id"?: string,"olusturma_tarihi"?: string,"taraf"?: Database["public"]['Enums']["okuyucu_tarafi"],"turnike_id"?: string,"yon"?: Database["public"]['Enums']["gecis_yonu"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "kart_okuyuculari_turnike_id_fkey"
      columns: ["turnike_id"]
isOneToOne: false
      referencedRelation: "turnikeler"
      referencedColumns: ["turnike_id"]
    }
                  ]
                },"kartlar": {
                  Row: {
                    "durum": Database["public"]['Enums']["kart_durumu"],"kart_id": string,"kart_uid": string,"kullanici_id": string,"pasif_aciklamasi": string | null,"pasif_tarihi": string | null,"verilis_tarihi": string
                  }
                  ComputedFields: never
                  Insert: {
                    "durum"?: Database["public"]['Enums']["kart_durumu"],"kart_id"?: string,"kart_uid": string,"kullanici_id": string,"pasif_aciklamasi"?: string | null,"pasif_tarihi"?: string | null,"verilis_tarihi"?: string
                  }
                  Update: {
                    "durum"?: Database["public"]['Enums']["kart_durumu"],"kart_id"?: string,"kart_uid"?: string,"kullanici_id"?: string,"pasif_aciklamasi"?: string | null,"pasif_tarihi"?: string | null,"verilis_tarihi"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kartlar_kullanici_id_fkey"
      columns: ["kullanici_id"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    }
                  ]
                },"kayip_kart_bildirimleri": {
                  Row: {
                    "aciklama": string | null,"bildirim_id": string,"bildirim_zamani": string,"kart_id": string,"kullanici_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aciklama"?: string | null,"bildirim_id"?: string,"bildirim_zamani"?: string,"kart_id": string,"kullanici_id": string
                  }
                  Update: {
                    "aciklama"?: string | null,"bildirim_id"?: string,"bildirim_zamani"?: string,"kart_id"?: string,"kullanici_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kayip_kart_bildirimleri_kart_id_fkey"
      columns: ["kart_id"]
isOneToOne: false
      referencedRelation: "kartlar"
      referencedColumns: ["kart_id"]
    },{
      foreignKeyName: "kayip_kart_bildirimleri_kullanici_id_fkey"
      columns: ["kullanici_id"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    }
                  ]
                },"kullanicilar": {
                  Row: {
                    "ad": string,"aktif": boolean,"eposta": string,"guncelleme_tarihi": string,"kullanici_id": string,"kullanici_turu": Database["public"]['Enums']["kullanici_turu"],"olusturma_tarihi": string,"pasif_tarihi": string | null,"soyad": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ad": string,"aktif"?: boolean,"eposta": string,"guncelleme_tarihi"?: string,"kullanici_id": string,"kullanici_turu": Database["public"]['Enums']["kullanici_turu"],"olusturma_tarihi"?: string,"pasif_tarihi"?: string | null,"soyad": string
                  }
                  Update: {
                    "ad"?: string,"aktif"?: boolean,"eposta"?: string,"guncelleme_tarihi"?: string,"kullanici_id"?: string,"kullanici_turu"?: Database["public"]['Enums']["kullanici_turu"],"olusturma_tarihi"?: string,"pasif_tarihi"?: string | null,"soyad"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ogrenciler": {
                  Row: {
                    "bolum": string,"fakulte": string,"kullanici_id": string,"kullanici_turu": Database["public"]['Enums']["kullanici_turu"],"ogrenci_no": string,"sinif": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bolum": string,"fakulte": string,"kullanici_id": string,"kullanici_turu"?: Database["public"]['Enums']["kullanici_turu"],"ogrenci_no": string,"sinif"?: number | null
                  }
                  Update: {
                    "bolum"?: string,"fakulte"?: string,"kullanici_id"?: string,"kullanici_turu"?: Database["public"]['Enums']["kullanici_turu"],"ogrenci_no"?: string,"sinif"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ogrenciler_kullanici_fk"
      columns: ["kullanici_id","kullanici_turu"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id","kullanici_turu"]
    }
                  ]
                },"panel_oturumlari": {
                  Row: {
                    "auth_oturum_id": string,"baslangic_zamani": string,"kapanis_nedeni": string | null,"kapanis_zamani": string | null,"kullanici_id": string,"son_etkinlik": string,"terminal_cihaz_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_oturum_id": string,"baslangic_zamani"?: string,"kapanis_nedeni"?: string | null,"kapanis_zamani"?: string | null,"kullanici_id": string,"son_etkinlik"?: string,"terminal_cihaz_id"?: string | null
                  }
                  Update: {
                    "auth_oturum_id"?: string,"baslangic_zamani"?: string,"kapanis_nedeni"?: string | null,"kapanis_zamani"?: string | null,"kullanici_id"?: string,"son_etkinlik"?: string,"terminal_cihaz_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "panel_oturumlari_kullanici_id_fkey"
      columns: ["kullanici_id"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    },{
      foreignKeyName: "panel_oturumlari_terminal_cihaz_id_fkey"
      columns: ["terminal_cihaz_id"]
isOneToOne: false
      referencedRelation: "terminal_cihazlari"
      referencedColumns: ["terminal_cihaz_id"]
    }
                  ]
                },"parola_denemeleri": {
                  Row: {
                    "basarili": boolean,"deneme_id": string,"deneme_zamani": string,"kullanici_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "basarili": boolean,"deneme_id"?: string,"deneme_zamani"?: string,"kullanici_id": string
                  }
                  Update: {
                    "basarili"?: boolean,"deneme_id"?: string,"deneme_zamani"?: string,"kullanici_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "parola_denemeleri_kullanici_id_fkey"
      columns: ["kullanici_id"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    }
                  ]
                },"personeller": {
                  Row: {
                    "birim_adi": string,"kullanici_id": string,"kullanici_turu": Database["public"]['Enums']["kullanici_turu"],"personel_no": string,"personel_turu": Database["public"]['Enums']["personel_turu"],"unvan": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "birim_adi": string,"kullanici_id": string,"kullanici_turu"?: Database["public"]['Enums']["kullanici_turu"],"personel_no": string,"personel_turu": Database["public"]['Enums']["personel_turu"],"unvan"?: string | null
                  }
                  Update: {
                    "birim_adi"?: string,"kullanici_id"?: string,"kullanici_turu"?: Database["public"]['Enums']["kullanici_turu"],"personel_no"?: string,"personel_turu"?: Database["public"]['Enums']["personel_turu"],"unvan"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "personeller_kullanici_fk"
      columns: ["kullanici_id","kullanici_turu"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id","kullanici_turu"]
    }
                  ]
                },"plaka_okuma_kayitlari": {
                  Row: {
                    "bariyer_id": string,"erisim_kaydi_id": string,"guven_skoru": number | null,"kayit_zamani": string,"kaynak": Database["public"]['Enums']["plaka_kaynagi"],"kaynak_cihaz": string | null,"normalize_plaka": string,"okuma_zamani": string,"okunan_plaka": string,"plaka_okuma_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bariyer_id": string,"erisim_kaydi_id": string,"guven_skoru"?: number | null,"kayit_zamani"?: string,"kaynak": Database["public"]['Enums']["plaka_kaynagi"],"kaynak_cihaz"?: string | null,"normalize_plaka": string,"okuma_zamani": string,"okunan_plaka": string,"plaka_okuma_id"?: string
                  }
                  Update: {
                    "bariyer_id"?: string,"erisim_kaydi_id"?: string,"guven_skoru"?: number | null,"kayit_zamani"?: string,"kaynak"?: Database["public"]['Enums']["plaka_kaynagi"],"kaynak_cihaz"?: string | null,"normalize_plaka"?: string,"okuma_zamani"?: string,"okunan_plaka"?: string,"plaka_okuma_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plaka_okuma_kayitlari_bariyer_id_fkey"
      columns: ["bariyer_id"]
isOneToOne: false
      referencedRelation: "arac_bariyerleri"
      referencedColumns: ["bariyer_id"]
    },{
      foreignKeyName: "plaka_okuma_kayitlari_erisim_kaydi_id_fkey"
      columns: ["erisim_kaydi_id"]
isOneToOne: true
      referencedRelation: "erisim_kayitlari"
      referencedColumns: ["erisim_kaydi_id"]
    }
                  ]
                },"qr_challengeleri": {
                  Row: {
                    "challenge_id": string,"kullanan_kullanici_id": string | null,"kullanim_zamani": string | null,"nonce_ozeti": string,"okuyucu_id": string,"olusturma_zamani": string,"son_gecerlilik": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id"?: string,"kullanan_kullanici_id"?: string | null,"kullanim_zamani"?: string | null,"nonce_ozeti": string,"okuyucu_id": string,"olusturma_zamani"?: string,"son_gecerlilik": string
                  }
                  Update: {
                    "challenge_id"?: string,"kullanan_kullanici_id"?: string | null,"kullanim_zamani"?: string | null,"nonce_ozeti"?: string,"okuyucu_id"?: string,"olusturma_zamani"?: string,"son_gecerlilik"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "qr_challengeleri_kullanan_kullanici_id_fkey"
      columns: ["kullanan_kullanici_id"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    },{
      foreignKeyName: "qr_challengeleri_okuyucu_id_fkey"
      columns: ["okuyucu_id"]
isOneToOne: false
      referencedRelation: "kart_okuyuculari"
      referencedColumns: ["okuyucu_id"]
    }
                  ]
                },"qr_kodlari": {
                  Row: {
                    "belirtec_ozeti": string,"kullanan_okuyucu_id": string | null,"kullanici_id": string,"kullanim_zamani": string | null,"olusturma_zamani": string,"qr_kodu_id": string,"son_gecerlilik": string
                  }
                  ComputedFields: never
                  Insert: {
                    "belirtec_ozeti": string,"kullanan_okuyucu_id"?: string | null,"kullanici_id": string,"kullanim_zamani"?: string | null,"olusturma_zamani"?: string,"qr_kodu_id"?: string,"son_gecerlilik": string
                  }
                  Update: {
                    "belirtec_ozeti"?: string,"kullanan_okuyucu_id"?: string | null,"kullanici_id"?: string,"kullanim_zamani"?: string | null,"olusturma_zamani"?: string,"qr_kodu_id"?: string,"son_gecerlilik"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "qr_kodlari_kullanan_okuyucu_id_fkey"
      columns: ["kullanan_okuyucu_id"]
isOneToOne: false
      referencedRelation: "kart_okuyuculari"
      referencedColumns: ["okuyucu_id"]
    },{
      foreignKeyName: "qr_kodlari_kullanici_id_fkey"
      columns: ["kullanici_id"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    }
                  ]
                },"qr_rol_ayarlari": {
                  Row: {
                    "guncelleme_tarihi": string,"guncelleyen_kullanici_id": string | null,"kullanici_turu": Database["public"]['Enums']["kullanici_turu"],"qr_aktif": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "guncelleme_tarihi"?: string,"guncelleyen_kullanici_id"?: string | null,"kullanici_turu": Database["public"]['Enums']["kullanici_turu"],"qr_aktif"?: boolean
                  }
                  Update: {
                    "guncelleme_tarihi"?: string,"guncelleyen_kullanici_id"?: string | null,"kullanici_turu"?: Database["public"]['Enums']["kullanici_turu"],"qr_aktif"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "qr_rol_ayarlari_guncelleyen_kullanici_id_fkey"
      columns: ["guncelleyen_kullanici_id"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    }
                  ]
                },"sistem_ayarlari": {
                  Row: {
                    "ayar_id": boolean,"guncelleme_tarihi": string,"ortam_kodu": string,"panel_hareketsizlik_dakika": number,"qr_gecerlilik_saniye": number,"saat_dilimi": string,"supabase_proje_ref": string | null,"supheli_deneme_esigi": number,"supheli_deneme_penceresi_saniye": number
                  }
                  ComputedFields: never
                  Insert: {
                    "ayar_id"?: boolean,"guncelleme_tarihi"?: string,"ortam_kodu"?: string,"panel_hareketsizlik_dakika"?: number,"qr_gecerlilik_saniye"?: number,"saat_dilimi"?: string,"supabase_proje_ref"?: string | null,"supheli_deneme_esigi"?: number,"supheli_deneme_penceresi_saniye"?: number
                  }
                  Update: {
                    "ayar_id"?: boolean,"guncelleme_tarihi"?: string,"ortam_kodu"?: string,"panel_hareketsizlik_dakika"?: number,"qr_gecerlilik_saniye"?: number,"saat_dilimi"?: string,"supabase_proje_ref"?: string | null,"supheli_deneme_esigi"?: number,"supheli_deneme_penceresi_saniye"?: number
                  }
                  Relationships: [
                    
                  ]
                },"supheli_gecis_uyarilari": {
                  Row: {
                    "deneme_sayisi": number,"donem_id": string,"kart_uid_snapshot": string | null,"kullanici_id": string | null,"olusturma_zamani": string,"tetikleyen_erisim_kaydi_id": string,"uyari_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "deneme_sayisi": number,"donem_id": string,"kart_uid_snapshot"?: string | null,"kullanici_id"?: string | null,"olusturma_zamani"?: string,"tetikleyen_erisim_kaydi_id": string,"uyari_id"?: string
                  }
                  Update: {
                    "deneme_sayisi"?: number,"donem_id"?: string,"kart_uid_snapshot"?: string | null,"kullanici_id"?: string | null,"olusturma_zamani"?: string,"tetikleyen_erisim_kaydi_id"?: string,"uyari_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supheli_gecis_uyarilari_donem_id_fkey"
      columns: ["donem_id"]
isOneToOne: false
      referencedRelation: "demo_donemleri"
      referencedColumns: ["donem_id"]
    },{
      foreignKeyName: "supheli_gecis_uyarilari_kullanici_id_fkey"
      columns: ["kullanici_id"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    },{
      foreignKeyName: "supheli_gecis_uyarilari_tetikleyen_erisim_kaydi_id_fkey"
      columns: ["tetikleyen_erisim_kaydi_id"]
isOneToOne: true
      referencedRelation: "erisim_kayitlari"
      referencedColumns: ["erisim_kaydi_id"]
    }
                  ]
                },"terminal_cihazlari": {
                  Row: {
                    "acik_anahtar_jwk": Json | null,"aktiflestirme_tarihi": string | null,"cihaz_adi": string,"eslestirme_kodu_ozeti": string | null,"eslestirme_son_gecerlilik": string | null,"iptal_tarihi": string | null,"olusturan_yonetici_id": string | null,"olusturma_tarihi": string,"son_kullanim_tarihi": string | null,"terminal_cihaz_id": string,"terminal_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acik_anahtar_jwk"?: Json | null,"aktiflestirme_tarihi"?: string | null,"cihaz_adi": string,"eslestirme_kodu_ozeti"?: string | null,"eslestirme_son_gecerlilik"?: string | null,"iptal_tarihi"?: string | null,"olusturan_yonetici_id"?: string | null,"olusturma_tarihi"?: string,"son_kullanim_tarihi"?: string | null,"terminal_cihaz_id"?: string,"terminal_id": string
                  }
                  Update: {
                    "acik_anahtar_jwk"?: Json | null,"aktiflestirme_tarihi"?: string | null,"cihaz_adi"?: string,"eslestirme_kodu_ozeti"?: string | null,"eslestirme_son_gecerlilik"?: string | null,"iptal_tarihi"?: string | null,"olusturan_yonetici_id"?: string | null,"olusturma_tarihi"?: string,"son_kullanim_tarihi"?: string | null,"terminal_cihaz_id"?: string,"terminal_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "terminal_cihazlari_olusturan_yonetici_id_fkey"
      columns: ["olusturan_yonetici_id"]
isOneToOne: false
      referencedRelation: "yoneticiler"
      referencedColumns: ["kullanici_id"]
    },{
      foreignKeyName: "terminal_cihazlari_terminal_id_fkey"
      columns: ["terminal_id"]
isOneToOne: false
      referencedRelation: "guvenlik_terminalleri"
      referencedColumns: ["terminal_id"]
    }
                  ]
                },"terminal_kapi_yetkileri": {
                  Row: {
                    "bariyer_id": string | null,"olusturma_tarihi": string,"terminal_id": string,"terminal_kapi_yetkisi_id": string,"turnike_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bariyer_id"?: string | null,"olusturma_tarihi"?: string,"terminal_id": string,"terminal_kapi_yetkisi_id"?: string,"turnike_id"?: string | null
                  }
                  Update: {
                    "bariyer_id"?: string | null,"olusturma_tarihi"?: string,"terminal_id"?: string,"terminal_kapi_yetkisi_id"?: string,"turnike_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "terminal_kapi_yetkileri_bariyer_id_fkey"
      columns: ["bariyer_id"]
isOneToOne: false
      referencedRelation: "arac_bariyerleri"
      referencedColumns: ["bariyer_id"]
    },{
      foreignKeyName: "terminal_kapi_yetkileri_terminal_id_fkey"
      columns: ["terminal_id"]
isOneToOne: false
      referencedRelation: "guvenlik_terminalleri"
      referencedColumns: ["terminal_id"]
    },{
      foreignKeyName: "terminal_kapi_yetkileri_turnike_id_fkey"
      columns: ["turnike_id"]
isOneToOne: false
      referencedRelation: "turnikeler"
      referencedColumns: ["turnike_id"]
    }
                  ]
                },"turnikeler": {
                  Row: {
                    "aktif": boolean,"baglanti_durumu": Database["public"]['Enums']["baglanti_durumu"],"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kod": string,"olusturma_tarihi": string,"sira_no": number,"son_acilma_zamani": string | null,"son_sinyal_zamani": string | null,"turnike_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aktif"?: boolean,"baglanti_durumu"?: Database["public"]['Enums']["baglanti_durumu"],"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kod": string,"olusturma_tarihi"?: string,"sira_no": number,"son_acilma_zamani"?: string | null,"son_sinyal_zamani"?: string | null,"turnike_id"?: string
                  }
                  Update: {
                    "aktif"?: boolean,"baglanti_durumu"?: Database["public"]['Enums']["baglanti_durumu"],"kampus_girisi"?: Database["public"]['Enums']["kampus_girisi"],"kod"?: string,"olusturma_tarihi"?: string,"sira_no"?: number,"son_acilma_zamani"?: string | null,"son_sinyal_zamani"?: string | null,"turnike_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"yoneticiler": {
                  Row: {
                    "kullanici_id": string,"kullanici_turu": Database["public"]['Enums']["kullanici_turu"],"sicil_no": string,"unvan": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "kullanici_id": string,"kullanici_turu"?: Database["public"]['Enums']["kullanici_turu"],"sicil_no": string,"unvan"?: string | null
                  }
                  Update: {
                    "kullanici_id"?: string,"kullanici_turu"?: Database["public"]['Enums']["kullanici_turu"],"sicil_no"?: string,"unvan"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "yoneticiler_kullanici_fk"
      columns: ["kullanici_id","kullanici_turu"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id","kullanici_turu"]
    }
                  ]
                },"ziyaretci_kartlari": {
                  Row: {
                    "aktif": boolean,"etiket": string,"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kart_uid": string,"olusturma_tarihi": string,"ziyaretci_karti_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aktif"?: boolean,"etiket": string,"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kart_uid": string,"olusturma_tarihi"?: string,"ziyaretci_karti_id"?: string
                  }
                  Update: {
                    "aktif"?: boolean,"etiket"?: string,"kampus_girisi"?: Database["public"]['Enums']["kampus_girisi"],"kart_uid"?: string,"olusturma_tarihi"?: string,"ziyaretci_karti_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ziyaretciler": {
                  Row: {
                    "ad": string,"kurum_adi": string | null,"olusturan_kullanici_id": string | null,"olusturma_tarihi": string,"soyad": string,"tc_kimlik_no": string | null,"tekrarlayan": boolean,"telefon": string | null,"ziyaretci_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ad": string,"kurum_adi"?: string | null,"olusturan_kullanici_id"?: string | null,"olusturma_tarihi"?: string,"soyad": string,"tc_kimlik_no"?: string | null,"tekrarlayan"?: boolean,"telefon"?: string | null,"ziyaretci_id"?: string
                  }
                  Update: {
                    "ad"?: string,"kurum_adi"?: string | null,"olusturan_kullanici_id"?: string | null,"olusturma_tarihi"?: string,"soyad"?: string,"tc_kimlik_no"?: string | null,"tekrarlayan"?: boolean,"telefon"?: string | null,"ziyaretci_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ziyaretciler_olusturan_kullanici_id_fkey"
      columns: ["olusturan_kullanici_id"]
isOneToOne: false
      referencedRelation: "kullanicilar"
      referencedColumns: ["kullanici_id"]
    }
                  ]
                },"ziyaretler": {
                  Row: {
                    "arac_plakasi": string | null,"cevrimdisi_kayit": boolean,"cikis_guvenlik_id": string | null,"cikis_terminal_id": string | null,"cikis_zamani": string | null,"gelis_nedeni": Database["public"]['Enums']["gelis_nedeni"],"giris_guvenlik_id": string | null,"giris_terminal_id": string | null,"giris_zamani": string,"neden_detayi": string,"ziyaret_edilen_birim": string | null,"ziyaret_edilen_kisi": string | null,"ziyaret_id": string,"ziyaretci_id": string,"ziyaretci_karti_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "arac_plakasi"?: string | null,"cevrimdisi_kayit"?: boolean,"cikis_guvenlik_id"?: string | null,"cikis_terminal_id"?: string | null,"cikis_zamani"?: string | null,"gelis_nedeni": Database["public"]['Enums']["gelis_nedeni"],"giris_guvenlik_id"?: string | null,"giris_terminal_id"?: string | null,"giris_zamani"?: string,"neden_detayi": string,"ziyaret_edilen_birim"?: string | null,"ziyaret_edilen_kisi"?: string | null,"ziyaret_id"?: string,"ziyaretci_id": string,"ziyaretci_karti_id"?: string | null
                  }
                  Update: {
                    "arac_plakasi"?: string | null,"cevrimdisi_kayit"?: boolean,"cikis_guvenlik_id"?: string | null,"cikis_terminal_id"?: string | null,"cikis_zamani"?: string | null,"gelis_nedeni"?: Database["public"]['Enums']["gelis_nedeni"],"giris_guvenlik_id"?: string | null,"giris_terminal_id"?: string | null,"giris_zamani"?: string,"neden_detayi"?: string,"ziyaret_edilen_birim"?: string | null,"ziyaret_edilen_kisi"?: string | null,"ziyaret_id"?: string,"ziyaretci_id"?: string,"ziyaretci_karti_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ziyaretler_cikis_guvenlik_id_fkey"
      columns: ["cikis_guvenlik_id"]
isOneToOne: false
      referencedRelation: "guvenlikler"
      referencedColumns: ["kullanici_id"]
    },{
      foreignKeyName: "ziyaretler_cikis_terminal_id_fkey"
      columns: ["cikis_terminal_id"]
isOneToOne: false
      referencedRelation: "guvenlik_terminalleri"
      referencedColumns: ["terminal_id"]
    },{
      foreignKeyName: "ziyaretler_giris_guvenlik_id_fkey"
      columns: ["giris_guvenlik_id"]
isOneToOne: false
      referencedRelation: "guvenlikler"
      referencedColumns: ["kullanici_id"]
    },{
      foreignKeyName: "ziyaretler_giris_terminal_id_fkey"
      columns: ["giris_terminal_id"]
isOneToOne: false
      referencedRelation: "guvenlik_terminalleri"
      referencedColumns: ["terminal_id"]
    },{
      foreignKeyName: "ziyaretler_ziyaretci_id_fkey"
      columns: ["ziyaretci_id"]
isOneToOne: false
      referencedRelation: "ziyaretciler"
      referencedColumns: ["ziyaretci_id"]
    },{
      foreignKeyName: "ziyaretler_ziyaretci_karti_id_fkey"
      columns: ["ziyaretci_karti_id"]
isOneToOne: false
      referencedRelation: "ziyaretci_kartlari"
      referencedColumns: ["ziyaretci_karti_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "acik_ziyaretleri_ara":
{ Args: { "p_arama"?: string }; Returns: {
              "ad": string,"arac_plakasi": string,"gelis_nedeni": Database["public"]['Enums']["gelis_nedeni"],"giris_zamani": string,"kurum_adi": string,"neden_detayi": string,"soyad": string,"ziyaret_edilen_birim": string,"ziyaret_edilen_kisi": string,"ziyaret_id": string,"ziyaretci_id": string,"ziyaretci_karti_etiketi": string
            }[]
                           },
"aktif_donem_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"aktif_terminal_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"arac_izni_iptal":
{ Args: { "p_arac_izni_id": string,"p_neden": string }; Returns: undefined
                           },
"arac_izni_ver":
{ Args: { "p_arac_id": string,"p_baslangic": string,"p_bitis": string }; Returns: string
                           },
"arac_kaydet":
{ Args: { "p_kullanici_id": string,"p_marka_model"?: string,"p_plaka": string,"p_renk"?: string }; Returns: string
                           },
"bariyer_guncelle":
{ Args: { "p_aciklama": string,"p_aktif": boolean,"p_bariyer_id": string,"p_islev": Database["public"]['Enums']["bariyer_islevi"] }; Returns: undefined
                           },
"bariyer_varsayilanlarini_uygula":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"bugun_baslangic":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"calisma_saati_acik_mi":
{ Args: { "p_zaman": string }; Returns: boolean
                           },
"calisma_saati_guncelle":
{ Args: { "p_acik": boolean,"p_acilis": string,"p_gun": number,"p_kapanis": string }; Returns: undefined
                           },
"cevrimdisi_olaylari_aktar":
{ Args: { "p_kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"p_olaylar": Json }; Returns: {
              "durum": string,"hata": string,"olay_kimligi": string
            }[]
                           },
"demo_auth_kullanicisi_yaz":
{ Args: { "p_eposta": string,"p_id": string,"p_parola": string }; Returns: undefined
                           },
"demo_verilerini_sifirla":
{ Args: { "p_onay_metni": string,"p_proje_ref": string }; Returns: Json
                           },
"demo_verilerini_yukle":
{ Args: { "p_islem_yapan"?: string,"p_sifirlama"?: boolean }; Returns: Json
                           },
"denetim_kaydi_ekle":
{ Args: { "p_ayrintilar"?: Json,"p_hedef_kayit_id"?: string,"p_hedef_tablo"?: string,"p_islem_turu": string,"p_islem_yapan"?: string }; Returns: string
                           },
"denetleyici_anahtari_olustur":
{ Args: { "p_denetleyici_id": string }; Returns: string
                           },
"denetleyici_anahtari_olustur_sunucu":
{ Args: { "p_kod": string }; Returns: string
                           },
"denetleyici_dogrula":
{ Args: { "p_anahtar": string,"p_kod": string }; Returns: Database["public"]['Enums']["kampus_girisi"]
                           },
"denetleyici_sinyali":
{ Args: { "p_durum"?: Database["public"]['Enums']["baglanti_durumu"],"p_kampus_girisi": Database["public"]['Enums']["kampus_girisi"] }; Returns: undefined
                           },
"erisim_kayitlarini_disa_aktar":
{ Args: { "p_baslangic": string,"p_bicim": string,"p_bitis": string,"p_donem_id"?: string }; Returns: {
              "cevrimdisi": boolean,"gecis_turu": Database["public"]['Enums']["gecis_turu"],"islem_yapan": string,"istisna": boolean,"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kart_uid": string,"kayit_ozeti": string,"kaynak": Database["public"]['Enums']["erisim_kaynagi"],"kisi_adi": string,"kisi_turu": string,"manuel_neden": Database["public"]['Enums']["gelis_nedeni"],"manuel_neden_detayi": string,"nokta_kodu": string,"olay_zamani": string,"plaka": string,"ret_nedeni": Database["public"]['Enums']["ret_nedeni"],"sira_no": number,"sonuc": Database["public"]['Enums']["erisim_sonucu"],"terminal_kodu": string,"yon": Database["public"]['Enums']["gecis_yonu"]
            }[]
                           },
"erisim_kayitlarini_listele":
{ Args: { "p_arama"?: string,"p_baslangic"?: string,"p_bitis"?: string,"p_donem_id"?: string,"p_kampus_girisi"?: Database["public"]['Enums']["kampus_girisi"],"p_limit"?: number,"p_once_sira_no"?: number,"p_sadece_ret"?: boolean }; Returns: {
              "cevrimdisi": boolean,"erisim_kaydi_id": string,"gecis_turu": Database["public"]['Enums']["gecis_turu"],"islem_yapan": string,"istisna": boolean,"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kart_uid": string,"kaynak": Database["public"]['Enums']["erisim_kaynagi"],"kisi_adi": string,"kisi_turu": string,"manuel_neden": Database["public"]['Enums']["gelis_nedeni"],"manuel_neden_detayi": string,"nokta_kodu": string,"okuyucu_kodu": string,"olay_zamani": string,"plaka": string,"ret_nedeni": Database["public"]['Enums']["ret_nedeni"],"sira_no": number,"sonuc": Database["public"]['Enums']["erisim_sonucu"],"terminal_kodu": string,"yon": Database["public"]['Enums']["gecis_yonu"]
            }[]
                           },
"gecis_gecmisim":
{ Args: { "p_limit"?: number,"p_once_sira_no"?: number }; Returns: {
              "gecis_turu": Database["public"]['Enums']["gecis_turu"],"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kaynak": Database["public"]['Enums']["erisim_kaynagi"],"nokta_kodu": string,"olay_zamani": string,"ret_nedeni": Database["public"]['Enums']["ret_nedeni"],"sira_no": number,"sonuc": Database["public"]['Enums']["erisim_sonucu"],"yon": Database["public"]['Enums']["gecis_yonu"]
            }[]
                           },
"guvenlik_mi":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"guvenlik_plaka_kontrol":
{ Args: { "p_bariyer_id": string,"p_plaka": string,"p_yon"?: Database["public"]['Enums']["gecis_yonu"] }; Returns: Database["public"]['CompositeTypes']["erisim_karari"]
                          SetofOptions: {
        from: "*"
        to: "erisim_karari"
        isOneToOne: true
        isSetofReturn: false
      } },
"guvenlik_terminali_gerekli":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"jwt_oturum_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"kapi_komutlarini_al":
{ Args: { "p_kampus_girisi": Database["public"]['Enums']["kampus_girisi"] }; Returns: {
              "kapi_kodu": string,"kapi_turu": string,"komut_id": string,"olusturma_zamani": string,"yon": Database["public"]['Enums']["gecis_yonu"]
            }[]
                           },
"kapi_komutu_tamamlandi":
{ Args: { "p_kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"p_komut_id": string }; Returns: undefined
                           },
"kapi_manuel_ac":
{ Args: { "p_bariyer_id"?: string,"p_kullanici_id"?: string,"p_neden"?: Database["public"]['Enums']["gelis_nedeni"],"p_neden_detayi"?: string,"p_plaka"?: string,"p_turnike_id"?: string,"p_yon"?: Database["public"]['Enums']["gecis_yonu"] }; Returns: string
                           },
"kart_ata":
{ Args: { "p_eski_kart_durumu"?: Database["public"]['Enums']["kart_durumu"],"p_kart_uid": string,"p_kullanici_id": string }; Returns: string
                           },
"kart_okutma_degerlendir":
{ Args: { "p_kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"p_kart_uid": string,"p_okuyucu_kodu": string,"p_olay_kimligi": string,"p_olay_zamani"?: string }; Returns: Database["public"]['CompositeTypes']["erisim_karari"]
                          SetofOptions: {
        from: "*"
        to: "erisim_karari"
        isOneToOne: true
        isSetofReturn: false
      } },
"kart_pasiflestir":
{ Args: { "p_aciklama"?: string,"p_durum": Database["public"]['Enums']["kart_durumu"],"p_kart_id": string }; Returns: undefined
                           },
"kayip_kart_bildir":
{ Args: { "p_aciklama"?: string }; Returns: string
                           },
"kayit_ozeti_hesapla":
{ Args: { "p_onceki": string,"p_satir": Json }; Returns: string
                           },
"kayit_zinciri_raporu":
{ Args: { "p_tablo": string }; Returns: {
              "beklenen_ozet": string,"kayitli_ozet": string,"sira_no": number,"sorun": string
            }[]
                           },
"kayit_zincirini_dogrula":
{ Args: { "p_tablo": string }; Returns: {
              "beklenen_ozet": string,"kayitli_ozet": string,"sira_no": number,"sorun": string
            }[]
                           },
"kullanici_alt_rol_yaz":
{ Args: { "p_ek": Json,"p_kullanici_id": string,"p_tur": Database["public"]['Enums']["kullanici_turu"] }; Returns: undefined
                           },
"kullanici_guncelle":
{ Args: { "p_ad": string,"p_ek": Json,"p_kullanici_id": string,"p_soyad": string }; Returns: undefined
                           },
"kullanici_ice_aktarma_denetle":
{ Args: { "p_ayrintilar": Json,"p_islem_yapan": string }; Returns: string
                           },
"kullanici_olustur_sunucu":
{ Args: { "p_ad": string,"p_ek": Json,"p_eposta": string,"p_islem_yapan": string,"p_kaynak"?: string,"p_kullanici_id": string,"p_soyad": string,"p_tur": Database["public"]['Enums']["kullanici_turu"] }; Returns: string
                           },
"kullanici_pasiflestir":
{ Args: { "p_aciklama": string,"p_kullanici_id": string }; Returns: undefined
                           },
"kullanici_pasiflestir_ic":
{ Args: { "p_aciklama": string,"p_islem_yapan": string,"p_kullanici_id": string }; Returns: undefined
                           },
"mevcut_erisim_karari":
{ Args: { "p_olay_kimligi": string }; Returns: Database["public"]['CompositeTypes']["erisim_karari"]
                          SetofOptions: {
        from: "*"
        to: "erisim_karari"
        isOneToOne: true
        isSetofReturn: false
      } },
"mevcut_kullanici_turu":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["kullanici_turu"]
                           },
"mevcut_parolayi_dogrula_sunucu":
{ Args: { "p_kullanici_id": string,"p_parola": string }; Returns: boolean
                           },
"oturum_bilgim":
{ Args: Record<PropertyKey, never>; Returns: {
              "aal": string,"ad": string,"kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"kullanici_id": string,"kullanici_turu": Database["public"]['Enums']["kullanici_turu"],"panel_oturumu_gecerli": boolean,"soyad": string,"terminal_id": string,"terminal_kodu": string
            }[]
                           },
"panel_etkinligi_bildir":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"panel_oturumu_baslat_sunucu":
{ Args: { "p_auth_oturum_id": string,"p_kullanici_id": string,"p_terminal_cihaz_id"?: string }; Returns: string
                           },
"panel_oturumu_gecerli":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"panel_oturumunu_kapat":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"parola_degisimi_denetle":
{ Args: { "p_kullanici_id": string }; Returns: undefined
                           },
"plaka_degerlendir_ic":
{ Args: { "p_bariyer_id": string,"p_guven_skoru": number,"p_guvenlik_id": string,"p_kaynak_cihaz": string,"p_olay_kimligi": string,"p_olay_zamani": string,"p_plaka": string,"p_plaka_kaynagi": Database["public"]['Enums']["plaka_kaynagi"],"p_terminal_id": string,"p_yon": Database["public"]['Enums']["gecis_yonu"] }; Returns: Database["public"]['CompositeTypes']["erisim_karari"]
                          SetofOptions: {
        from: "*"
        to: "erisim_karari"
        isOneToOne: true
        isSetofReturn: false
      } },
"plaka_normalize":
{ Args: { "p_plaka": string }; Returns: string
                           },
"plaka_okuma_degerlendir":
{ Args: { "p_bariyer_kodu": string,"p_guven_skoru"?: number,"p_kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"p_kaynak_cihaz"?: string,"p_olay_kimligi": string,"p_olay_zamani"?: string,"p_plaka": string,"p_yon": Database["public"]['Enums']["gecis_yonu"] }; Returns: Database["public"]['CompositeTypes']["erisim_karari"]
                          SetofOptions: {
        from: "*"
        to: "erisim_karari"
        isOneToOne: true
        isSetofReturn: false
      } },
"qr_challenge_olustur":
{ Args: { "p_kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"p_okuyucu_kodu": string }; Returns: {
              "challenge_id": string,"qr_icerigi": string,"son_gecerlilik": string
            }[]
                           },
"qr_challenge_yanitla":
{ Args: { "p_qr_icerigi": string }; Returns: Database["public"]['CompositeTypes']["erisim_karari"]
                          SetofOptions: {
        from: "*"
        to: "erisim_karari"
        isOneToOne: true
        isSetofReturn: false
      } },
"qr_karari_kaydet":
{ Args: { "p_komut_olustur": boolean,"p_kullanici_id": string,"p_neden": Database["public"]['Enums']["ret_nedeni"],"p_okuyucu_id": string,"p_olay_kimligi": string,"p_olay_zamani": string }; Returns: Database["public"]['CompositeTypes']["erisim_karari"]
                          SetofOptions: {
        from: "*"
        to: "erisim_karari"
        isOneToOne: true
        isSetofReturn: false
      } },
"qr_kodu_olustur":
{ Args: Record<PropertyKey, never>; Returns: {
              "belirtec": string,"son_gecerlilik": string
            }[]
                           },
"qr_okutma_degerlendir":
{ Args: { "p_kampus_girisi": Database["public"]['Enums']["kampus_girisi"],"p_okuyucu_kodu": string,"p_olay_kimligi": string,"p_olay_zamani"?: string,"p_qr_icerigi": string }; Returns: Database["public"]['CompositeTypes']["erisim_karari"]
                          SetofOptions: {
        from: "*"
        to: "erisim_karari"
        isOneToOne: true
        isSetofReturn: false
      } },
"qr_rol_ayari_guncelle":
{ Args: { "p_kullanici_turu": Database["public"]['Enums']["kullanici_turu"],"p_qr_aktif": boolean }; Returns: undefined
                           },
"terminal_cihazi_eslestir_sunucu":
{ Args: { "p_acik_anahtar_jwk": Json,"p_eslestirme_kodu": string }; Returns: {
              "terminal_cihaz_id": string,"terminal_kodu": string
            }[]
                           },
"terminal_cihazi_iptal":
{ Args: { "p_terminal_cihaz_id": string }; Returns: undefined
                           },
"terminal_eslestirme_kodu_olustur":
{ Args: { "p_cihaz_adi": string,"p_terminal_id": string }; Returns: {
              "eslestirme_kodu": string,"son_gecerlilik": string,"terminal_cihaz_id": string
            }[]
                           },
"terminal_kapiya_yetkili_mi":
{ Args: { "p_bariyer_id": string,"p_terminal_id": string,"p_turnike_id": string }; Returns: boolean
                           },
"yonetici_gerekli":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"yonetici_mi":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"yonetici_veya_guvenlik_mi":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"ziyaretci_ara":
{ Args: { "p_arama": string }; Returns: {
              "ad": string,"kurum_adi": string,"son_ziyaret": string,"soyad": string,"tekrarlayan": boolean,"ziyaretci_id": string
            }[]
                           },
"ziyaretci_cikis_kaydet":
{ Args: { "p_bariyer_id"?: string,"p_turnike_id"?: string,"p_ziyaret_id": string }; Returns: string
                           },
"ziyaretci_giris_kaydet":
{ Args: { "p_ad"?: string,"p_arac_plakasi"?: string,"p_bariyer_id"?: string,"p_gelis_nedeni": Database["public"]['Enums']["gelis_nedeni"],"p_kurum_adi"?: string,"p_neden_detayi": string,"p_soyad"?: string,"p_tc_kimlik_no"?: string,"p_tekrarlayan"?: boolean,"p_telefon"?: string,"p_turnike_id"?: string,"p_ziyaret_edilen_birim"?: string,"p_ziyaret_edilen_kisi"?: string,"p_ziyaretci_id"?: string,"p_ziyaretci_karti_id"?: string }; Returns: string
                           }
          }
          Enums: {
            "baglanti_durumu": "cevrimici"|"cevrimdisi"|"bilinmiyor","bariyer_islevi": "giris"|"cikis"|"cift_yonlu"|"bilinmiyor","erisim_kaynagi": "kart"|"ziyaretci_karti"|"qr"|"plaka"|"manuel"|"fiziksel_manuel","erisim_sonucu": "izin"|"ret","gecis_turu": "yaya"|"arac","gecis_yonu": "giris"|"cikis","gelis_nedeni": "ziyaret"|"gorevli_teknik"|"teslimat"|"diger","kampus_girisi": "kuzey"|"guney","kapi_komut_durumu": "bekliyor"|"iletildi"|"tamamlandi"|"zaman_asimi","kart_durumu": "aktif"|"kayip"|"hasarli"|"degistirildi"|"iptal","kullanici_turu": "ogrenci"|"personel"|"guvenlik"|"yonetici","okuyucu_tarafi": "dis"|"ic","personel_turu": "akademik"|"idari"|"hizmet","plaka_kaynagi": "manuel"|"otomatik","ret_nedeni": "bilinmeyen_kart"|"pasif_kart"|"pasif_kullanici"|"kapali_saat"|"arac_izni_yok"|"bilinmeyen_plaka"|"qr_gecersiz"|"qr_suresi_doldu"|"qr_tekrar_kullanim"|"qr_rol_kapali"|"ziyaret_bulunamadi"|"nokta_pasif"
          }
          CompositeTypes: {
            "erisim_karari": {
                        "erisim_kaydi_id": string | null,"sonuc": Database["public"]['Enums']["erisim_sonucu"] | null,"ret_nedeni": Database["public"]['Enums']["ret_nedeni"] | null,"kullanici_adi": string | null,"tekrar": boolean | null
                      }
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "baglanti_durumu": ["cevrimici", "cevrimdisi", "bilinmiyor"],"bariyer_islevi": ["giris", "cikis", "cift_yonlu", "bilinmiyor"],"erisim_kaynagi": ["kart", "ziyaretci_karti", "qr", "plaka", "manuel", "fiziksel_manuel"],"erisim_sonucu": ["izin", "ret"],"gecis_turu": ["yaya", "arac"],"gecis_yonu": ["giris", "cikis"],"gelis_nedeni": ["ziyaret", "gorevli_teknik", "teslimat", "diger"],"kampus_girisi": ["kuzey", "guney"],"kapi_komut_durumu": ["bekliyor", "iletildi", "tamamlandi", "zaman_asimi"],"kart_durumu": ["aktif", "kayip", "hasarli", "degistirildi", "iptal"],"kullanici_turu": ["ogrenci", "personel", "guvenlik", "yonetici"],"okuyucu_tarafi": ["dis", "ic"],"personel_turu": ["akademik", "idari", "hizmet"],"plaka_kaynagi": ["manuel", "otomatik"],"ret_nedeni": ["bilinmeyen_kart", "pasif_kart", "pasif_kullanici", "kapali_saat", "arac_izni_yok", "bilinmeyen_plaka", "qr_gecersiz", "qr_suresi_doldu", "qr_tekrar_kullanim", "qr_rol_kapali", "ziyaret_bulunamadi", "nokta_pasif"]
          }
        }
} as const
