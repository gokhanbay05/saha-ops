export interface TurkeyCitySpec {
  name: string
  lat: number
  lng: number
  districts: string[]
}

export const TURKEY_CITIES: TurkeyCitySpec[] = [
  {
    name: 'Ankara',
    lat: 39.9208,
    lng: 32.8541,
    districts: [
      'Akyurt', 'Altındağ', 'Ayaş', 'Bala', 'Beypazarı', 'Çamlıdere', 'Çankaya', 'Çubuk',
      'Elmadağ', 'Etimesgut', 'Evren', 'Gölbaşı', 'Güdül', 'Haymana', 'Kahramankazan',
      'Kalecik', 'Keçiören', 'Kızılcahamam', 'Mamak', 'Nallıhan', 'Polatlı', 'Pursaklar',
      'Sincan', 'Şereflikoçhisar', 'Yenimahalle',
    ],
  },
  {
    name: 'İstanbul',
    lat: 41.0082,
    lng: 28.9784,
    districts: [
      'Adalar', 'Arnavutköy', 'Ataşehir', 'Avcılar', 'Bağcılar', 'Bahçelievler', 'Bakırköy',
      'Başakşehir', 'Bayrampaşa', 'Beşiktaş', 'Beykoz', 'Beylikdüzü', 'Beyoğlu', 'Büyükçekmece',
      'Çatalca', 'Çekmeköy', 'Esenler', 'Esenyurt', 'Eyüpsultan', 'Fatih', 'Gaziosmanpaşa',
      'Güngören', 'Kadıköy', 'Kağıthane', 'Kartal', 'Küçükçekmece', 'Maltepe', 'Pendik',
      'Sancaktepe', 'Sarıyer', 'Silivri', 'Sultanbeyli', 'Sultangazi', 'Şile', 'Şişli',
      'Tuzla', 'Ümraniye', 'Üsküdar', 'Zeytinburnu',
    ],
  },
  {
    name: 'İzmir',
    lat: 38.4237,
    lng: 27.1428,
    districts: [
      'Aliağa', 'Balçova', 'Bayındır', 'Bayraklı', 'Bergama', 'Beydağ', 'Bornova', 'Buca',
      'Çeşme', 'Çiğli', 'Dikili', 'Foça', 'Gaziemir', 'Güzelbahçe', 'Karabağlar', 'Karaburun',
      'Karşıyaka', 'Kemalpaşa', 'Kınık', 'Kiraz', 'Konak', 'Menderes', 'Menemen', 'Narlıdere',
      'Ödemiş', 'Seferihisar', 'Selçuk', 'Tire', 'Torbalı', 'Urla',
    ],
  },
  {
    name: 'Bursa',
    lat: 40.1885,
    lng: 29.061,
    districts: [
      'Büyükorhan', 'Gemlik', 'Gürsu', 'Harmancık', 'İnegöl', 'İznik', 'Karacabey', 'Keles',
      'Kestel', 'Mudanya', 'Mustafakemalpaşa', 'Nilüfer', 'Orhaneli', 'Orhangazi', 'Osmangazi',
      'Yenişehir', 'Yıldırım',
    ],
  },
  {
    name: 'Antalya',
    lat: 36.8969,
    lng: 30.7133,
    districts: [
      'Akseki', 'Aksu', 'Alanya', 'Demre', 'Döşemealtı', 'Elmalı', 'Finike', 'Gazipaşa',
      'Gündoğmuş', 'İbradı', 'Kaş', 'Kemer', 'Kepez', 'Konyaaltı', 'Korkuteli', 'Kumluca',
      'Manavgat', 'Muratpaşa', 'Serik',
    ],
  },
  {
    name: 'Adana',
    lat: 37.0,
    lng: 35.3213,
    districts: ['Aladağ', 'Ceyhan', 'Çukurova', 'Feke', 'İmamoğlu', 'Karaisalı', 'Karataş', 'Kozan', 'Pozantı', 'Saimbeyli', 'Sarıçam', 'Seyhan', 'Tufanbeyli', 'Yumurtalık', 'Yüreğir'],
  },
  {
    name: 'Konya',
    lat: 37.8746,
    lng: 32.4932,
    districts: ['Akşehir', 'Beyşehir', 'Cihanbeyli', 'Çumra', 'Ereğli', 'Ilgın', 'Karatay', 'Kulu', 'Meram', 'Selçuklu', 'Seydişehir'],
  },
  {
    name: 'Gaziantep',
    lat: 37.0662,
    lng: 37.3833,
    districts: ['Araban', 'İslahiye', 'Karkamış', 'Nizip', 'Nurdağı', 'Oğuzeli', 'Şahinbey', 'Şehitkamil', 'Yavuzeli'],
  },
  {
    name: 'Kocaeli',
    lat: 40.7654,
    lng: 29.9408,
    districts: ['Başiskele', 'Çayırova', 'Darıca', 'Derince', 'Dilovası', 'Gebze', 'Gölcük', 'İzmit', 'Kandıra', 'Karamürsel', 'Kartepe', 'Körfez'],
  },
  {
    name: 'Mersin',
    lat: 36.8121,
    lng: 34.6415,
    districts: ['Akdeniz', 'Anamur', 'Aydıncık', 'Bozyazı', 'Çamlıyayla', 'Erdemli', 'Gülnar', 'Mezitli', 'Mut', 'Silifke', 'Tarsus', 'Toroslar', 'Yenişehir'],
  },
  {
    name: 'Eskişehir',
    lat: 39.7767,
    lng: 30.5206,
    districts: ['Alpu', 'Beylikova', 'Çifteler', 'Günyüzü', 'Han', 'İnönü', 'Mahmudiye', 'Mihalgazi', 'Mihalıççık', 'Odunpazarı', 'Sarıcakaya', 'Seyitgazi', 'Sivrihisar', 'Tepebaşı'],
  },
  {
    name: 'Kayseri',
    lat: 38.7312,
    lng: 35.4787,
    districts: ['Akkışla', 'Bünyan', 'Develi', 'Felahiye', 'Hacılar', 'İncesu', 'Kocasinan', 'Melikgazi', 'Özvatan', 'Pınarbaşı', 'Sarıoğlan', 'Sarız', 'Talas', 'Tomarza', 'Yahyalı', 'Yeşilhisar'],
  },
  {
    name: 'Samsun',
    lat: 41.2867,
    lng: 36.33,
    districts: ['Alaçam', 'Asarcık', 'Atakum', 'Ayvacık', 'Bafra', 'Canik', 'Çarşamba', 'Havza', 'İlkadım', 'Kavak', 'Ladik', 'Ondokuzmayıs', 'Salıpazarı', 'Tekkeköy', 'Terme', 'Vezirköprü', 'Yakakent'],
  },
  {
    name: 'Trabzon',
    lat: 41.0015,
    lng: 39.7178,
    districts: ['Akçaabat', 'Araklı', 'Arsin', 'Beşikdüzü', 'Çarşıbaşı', 'Çaykara', 'Dernekpazarı', 'Düzköy', 'Hayrat', 'Köprübaşı', 'Maçka', 'Of', 'Ortahisar', 'Sürmene', 'Şalpazarı', 'Tonya', 'Vakfıkebir', 'Yomra'],
  },
  {
    name: 'Diyarbakır',
    lat: 37.9144,
    lng: 40.2306,
    districts: ['Bağlar', 'Bismil', 'Çermik', 'Çınar', 'Ergani', 'Kayapınar', 'Silvan', 'Sur', 'Yenişehir'],
  },
  {
    name: 'Şanlıurfa',
    lat: 37.1591,
    lng: 38.7969,
    districts: ['Akçakale', 'Birecik', 'Bozova', 'Ceylanpınar', 'Eyyübiye', 'Halfeti', 'Haliliye', 'Harran', 'Hilvan', 'Karaköprü', 'Siverek', 'Suruç', 'Viranşehir'],
  },
  {
    name: 'Sakarya',
    lat: 40.7569,
    lng: 30.3781,
    districts: ['Adapazarı', 'Akyazı', 'Arifiye', 'Erenler', 'Ferizli', 'Geyve', 'Hendek', 'Karapürçek', 'Karasu', 'Kaynarca', 'Kocaali', 'Pamukova', 'Sapanca', 'Serdivan', 'Söğütlü', 'Taraklı'],
  },
  {
    name: 'Denizli',
    lat: 37.7765,
    lng: 29.0864,
    districts: ['Acıpayam', 'Buldan', 'Çal', 'Çivril', 'Honaz', 'Merkezefendi', 'Pamukkale', 'Sarayköy', 'Tavas'],
  },
  {
    name: 'Muğla',
    lat: 37.2153,
    lng: 28.3636,
    districts: ['Bodrum', 'Dalaman', 'Datça', 'Fethiye', 'Kavaklıdere', 'Köyceğiz', 'Marmaris', 'Menteşe', 'Milas', 'Ortaca', 'Seydikemer', 'Ula', 'Yatağan'],
  },
  {
    name: 'Aydın',
    lat: 37.856,
    lng: 27.8416,
    districts: ['Bozdoğan', 'Çine', 'Didim', 'Efeler', 'Germencik', 'İncirliova', 'Kuşadası', 'Nazilli', 'Söke'],
  },
  {
    name: 'Balıkesir',
    lat: 39.6484,
    lng: 27.8826,
    districts: ['Altıeylül', 'Ayvalık', 'Bandırma', 'Bigadiç', 'Burhaniye', 'Edremit', 'Erdek', 'Gönen', 'Karesi', 'Susurluk'],
  },
  {
    name: 'Tekirdağ',
    lat: 40.9833,
    lng: 27.5167,
    districts: ['Çerkezköy', 'Çorlu', 'Ergene', 'Hayrabolu', 'Kapaklı', 'Malkara', 'Marmaraereğlisi', 'Muratlı', 'Saray', 'Süleymanpaşa', 'Şarköy'],
  },
  {
    name: 'Manisa',
    lat: 38.6191,
    lng: 27.4289,
    districts: ['Akhisar', 'Alaşehir', 'Demirci', 'Kırkağaç', 'Salihli', 'Saruhanlı', 'Soma', 'Şehzadeler', 'Turgutlu', 'Yunusemre'],
  },
  {
    name: 'Hatay',
    lat: 36.2023,
    lng: 36.1613,
    districts: ['Antakya', 'Arsuz', 'Defne', 'Dörtyol', 'Erzin', 'İskenderun', 'Kırıkhan', 'Payas', 'Reyhanlı', 'Samandağ'],
  },
  {
    name: 'Kahramanmaraş',
    lat: 37.5858,
    lng: 36.9371,
    districts: ['Afşin', 'Andırın', 'Dulkadiroğlu', 'Elbistan', 'Göksun', 'Onikişubat', 'Pazarcık', 'Türkoğlu'],
  },
  {
    name: 'Erzurum',
    lat: 39.9043,
    lng: 41.2679,
    districts: ['Aziziye', 'Horasan', 'Oltu', 'Palandöken', 'Pasinler', 'Yakutiye'],
  },
  {
    name: 'Malatya',
    lat: 38.3552,
    lng: 38.3095,
    districts: ['Akçadağ', 'Battalgazi', 'Darende', 'Doğanşehir', 'Yeşilyurt'],
  },
  {
    name: 'Van',
    lat: 38.4891,
    lng: 43.4089,
    districts: ['Edremit', 'Erciş', 'Gevaş', 'İpekyolu', 'Tuşba'],
  },
  {
    name: 'Sivas',
    lat: 39.7477,
    lng: 37.0179,
    districts: ['Merkez', 'Divriği', 'Kangal', 'Suşehri', 'Şarkışla', 'Zara'],
  },
  {
    name: 'Çanakkale',
    lat: 40.1553,
    lng: 26.4142,
    districts: ['Merkez', 'Ayvacık', 'Biga', 'Bozcaada', 'Çan', 'Ezine', 'Gelibolu', 'Gökçeada', 'Lapseki'],
  },
  {
    name: 'Edirne',
    lat: 41.6771,
    lng: 26.5557,
    districts: ['Merkez', 'Enez', 'Havsa', 'İpsala', 'Keşan', 'Uzunköprü'],
  },
  {
    name: 'Bolu',
    lat: 40.735,
    lng: 31.6061,
    districts: ['Merkez', 'Gerede', 'Göynük', 'Mengen', 'Mudurnu', 'Yeniçağa'],
  },
  {
    name: 'Yalova',
    lat: 40.65,
    lng: 29.2667,
    districts: ['Merkez', 'Altınova', 'Armutlu', 'Çınarcık', 'Çiftlikköy', 'Termal'],
  },
  // Remaining provinces (alphabetical) with Merkez + primary districts
  { name: 'Adıyaman', lat: 37.7648, lng: 38.2786, districts: ['Merkez', 'Besni', 'Gölbaşı', 'Kahta'] },
  { name: 'Afyonkarahisar', lat: 38.7507, lng: 30.5567, districts: ['Merkez', 'Bolvadin', 'Dinar', 'Emirdağ', 'Sandıklı'] },
  { name: 'Ağrı', lat: 39.7191, lng: 43.0503, districts: ['Merkez', 'Doğubayazıt', 'Patnos'] },
  { name: 'Aksaray', lat: 38.3687, lng: 34.037, districts: ['Merkez', 'Eskil', 'Ortaköy'] },
  { name: 'Amasya', lat: 40.6499, lng: 35.8353, districts: ['Merkez', 'Merzifon', 'Suluova', 'Taşova'] },
  { name: 'Ardahan', lat: 41.1105, lng: 42.7022, districts: ['Merkez', 'Göle', 'Posof'] },
  { name: 'Artvin', lat: 41.1828, lng: 41.8183, districts: ['Merkez', 'Arhavi', 'Borçka', 'Hopa'] },
  { name: 'Bartın', lat: 41.6344, lng: 32.3375, districts: ['Merkez', 'Amasra', 'Ulus'] },
  { name: 'Batman', lat: 37.8812, lng: 41.1351, districts: ['Merkez', 'Beşiri', 'Kozluk', 'Sason'] },
  { name: 'Bayburt', lat: 40.2552, lng: 40.2249, districts: ['Merkez', 'Aydıntepe', 'Demirözü'] },
  { name: 'Bilecik', lat: 40.1451, lng: 29.9799, districts: ['Merkez', 'Bozüyük', 'Osmaneli', 'Söğüt'] },
  { name: 'Bingöl', lat: 38.8855, lng: 40.4966, districts: ['Merkez', 'Genç', 'Solhan'] },
  { name: 'Bitlis', lat: 38.4004, lng: 42.1095, districts: ['Merkez', 'Ahlat', 'Güroymak', 'Tatvan'] },
  { name: 'Burdur', lat: 37.7203, lng: 30.2908, districts: ['Merkez', 'Bucak', 'Gölhisar'] },
  { name: 'Çankırı', lat: 40.6013, lng: 33.6134, districts: ['Merkez', 'Çerkeş', 'Ilgaz'] },
  { name: 'Çorum', lat: 40.5506, lng: 34.9556, districts: ['Merkez', 'Alaca', 'İskilip', 'Osmancık', 'Sungurlu'] },
  { name: 'Düzce', lat: 40.8438, lng: 31.1565, districts: ['Merkez', 'Akçakoca', 'Kaynaşlı'] },
  { name: 'Elazığ', lat: 38.681, lng: 39.2264, districts: ['Merkez', 'Karakoçan', 'Kovancılar'] },
  { name: 'Erzincan', lat: 39.75, lng: 39.5, districts: ['Merkez', 'Refahiye', 'Tercan', 'Üzümlü'] },
  { name: 'Giresun', lat: 40.9128, lng: 38.3895, districts: ['Merkez', 'Bulancak', 'Espiye', 'Görele', 'Tirebolu'] },
  { name: 'Gümüşhane', lat: 40.4603, lng: 39.4814, districts: ['Merkez', 'Kelkit', 'Şiran'] },
  { name: 'Hakkâri', lat: 37.5833, lng: 43.7333, districts: ['Merkez', 'Şemdinli', 'Yüksekova'] },
  { name: 'Iğdır', lat: 39.9167, lng: 44.0333, districts: ['Merkez', 'Aralık', 'Tuzluca'] },
  { name: 'Isparta', lat: 37.7648, lng: 30.5566, districts: ['Merkez', 'Eğirdir', 'Yalvaç'] },
  { name: 'Karabük', lat: 41.2061, lng: 32.6204, districts: ['Merkez', 'Safranbolu', 'Yenice'] },
  { name: 'Karaman', lat: 37.1759, lng: 33.2287, districts: ['Merkez', 'Ermenek', 'Sarıveliler'] },
  { name: 'Kars', lat: 40.6167, lng: 43.1, districts: ['Merkez', 'Kağızman', 'Sarıkamış'] },
  { name: 'Kastamonu', lat: 41.3887, lng: 33.7827, districts: ['Merkez', 'Cide', 'İnebolu', 'Taşköprü', 'Tosya'] },
  { name: 'Kırıkkale', lat: 39.8468, lng: 33.5153, districts: ['Merkez', 'Keskin', 'Yahşihan'] },
  { name: 'Kırklareli', lat: 41.7333, lng: 27.2167, districts: ['Merkez', 'Babaeski', 'Lüleburgaz', 'Vize'] },
  { name: 'Kırşehir', lat: 39.1425, lng: 34.1709, districts: ['Merkez', 'Kaman', 'Mucur'] },
  { name: 'Kilis', lat: 36.7184, lng: 37.1212, districts: ['Merkez', 'Elbeyli', 'Musabeyli'] },
  { name: 'Kütahya', lat: 39.4167, lng: 29.9833, districts: ['Merkez', 'Gediz', 'Simav', 'Tavşanlı'] },
  { name: 'Mardin', lat: 37.3212, lng: 40.7245, districts: ['Artuklu', 'Kızıltepe', 'Midyat', 'Nusaybin'] },
  { name: 'Muş', lat: 38.7432, lng: 41.5064, districts: ['Merkez', 'Bulanık', 'Malazgirt'] },
  { name: 'Nevşehir', lat: 38.6244, lng: 34.7239, districts: ['Merkez', 'Avanos', 'Göreme', 'Ürgüp'] },
  { name: 'Niğde', lat: 37.9667, lng: 34.6833, districts: ['Merkez', 'Bor', 'Ulukışla'] },
  { name: 'Ordu', lat: 40.9839, lng: 37.8764, districts: ['Altınordu', 'Fatsa', 'Perşembe', 'Ünye'] },
  { name: 'Osmaniye', lat: 37.0742, lng: 36.2478, districts: ['Merkez', 'Düziçi', 'Kadirli'] },
  { name: 'Rize', lat: 41.0201, lng: 40.5234, districts: ['Merkez', 'Ardeşen', 'Çayeli', 'Pazar'] },
  { name: 'Siirt', lat: 37.9333, lng: 41.95, districts: ['Merkez', 'Kurtalan', 'Pervari'] },
  { name: 'Sinop', lat: 42.0231, lng: 35.1531, districts: ['Merkez', 'Boyabat', 'Gerze'] },
  { name: 'Şırnak', lat: 37.5164, lng: 42.4611, districts: ['Merkez', 'Cizre', 'İdil', 'Silopi'] },
  { name: 'Tokat', lat: 40.3167, lng: 36.55, districts: ['Merkez', 'Erbaa', 'Niksar', 'Turhal', 'Zile'] },
  { name: 'Tunceli', lat: 39.1079, lng: 39.5401, districts: ['Merkez', 'Ovacık', 'Pertek'] },
  { name: 'Uşak', lat: 38.6823, lng: 29.4082, districts: ['Merkez', 'Banaz', 'Eşme'] },
  { name: 'Yozgat', lat: 39.8181, lng: 34.8147, districts: ['Merkez', 'Boğazlıyan', 'Sorgun', 'Yerköy'] },
  { name: 'Zonguldak', lat: 41.4564, lng: 31.7987, districts: ['Merkez', 'Alaplı', 'Çaycuma', 'Devrek', 'Karadeniz Ereğli'] },
]

export function getCitySpec(cityName: string): TurkeyCitySpec | undefined {
  const norm = cityName.trim().toLocaleLowerCase('tr')
  return TURKEY_CITIES.find((c) => c.name.toLocaleLowerCase('tr') === norm)
}

export function getDistrictsForCity(cityName: string): string[] {
  return getCitySpec(cityName)?.districts ?? ['Merkez']
}

export function getCityCenter(cityName: string): { lat: number; lng: number } {
  const spec = getCitySpec(cityName)
  return spec ? { lat: spec.lat, lng: spec.lng } : { lat: 39.9208, lng: 32.8541 }
}
