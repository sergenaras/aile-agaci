import type { TreeData } from '../types';

export const SAMPLE_TREE: TreeData = {
  version: 1,
  people: [
    // 1. Kuşak
    { id: 'p-hasan', isim: 'Hasan', soyisim: 'Yılmaz', anne: '', baba: '', dogumTarihi: '1922', vefatTarihi: '2004', cinsiyet: 'e' },
    { id: 'p-fatma', isim: 'Fatma', soyisim: 'Yılmaz', kizlikSoyisim: 'Öztürk', anne: '', baba: '', dogumTarihi: '1926', vefatTarihi: '2010', cinsiyet: 'k' },

    // 2. Kuşak
    { id: 'p-sevim', isim: 'Sevim', soyisim: 'Çelik', kizlikSoyisim: 'Yılmaz', anne: 'Fatma', baba: 'Hasan', dogumTarihi: '1953', cinsiyet: 'k' },
    { id: 'p-kemal', isim: 'Kemal', soyisim: 'Yılmaz', anne: 'Fatma', baba: 'Hasan', dogumTarihi: '1950', cinsiyet: 'e' },
    { id: 'p-ayse', isim: 'Ayşe', soyisim: 'Yılmaz', anne: 'Zeynep', baba: 'Osman', dogumTarihi: '1954', cinsiyet: 'k' },
    { id: 'p-ahmet-can', isim: 'Ahmet Can', soyisim: 'Kaya', anne: 'Zeynep', baba: 'Osman', dogumTarihi: '1957', cinsiyet: 'e' },
    { id: 'p-emine', isim: 'Emine', soyisim: 'Şahin', anne: 'Zeynep', baba: 'Osman', dogumTarihi: '1960', cinsiyet: 'k' },

    // 3. Kuşak
    { id: 'p-burak', isim: 'Burak', soyisim: 'Yılmaz', anne: 'Ayşe', baba: 'Kemal', dogumTarihi: '1984', cinsiyet: 'e' },
    { id: 'p-elif', isim: 'Elif', soyisim: 'Demir', kizlikSoyisim: 'Yılmaz', anne: 'Ayşe', baba: 'Kemal', dogumTarihi: '1981', cinsiyet: 'k' },
    { id: 'p-tolga', isim: 'Tolga', soyisim: 'Demir', anne: '', baba: '', dogumTarihi: '1980', cinsiyet: 'e' },
    { id: 'p-murat', isim: 'Murat', soyisim: 'Yılmaz', anne: 'Ayşe', baba: 'Kemal', dogumTarihi: '14.05.1978', cinsiyet: 'e' },
    { id: 'p-deniz', isim: 'Deniz', soyisim: 'Yılmaz', kizlikSoyisim: 'Aydın', anne: 'Selma', baba: 'Orhan', dogumTarihi: '20.08.1980', cinsiyet: 'k' },
    { id: 'p-kerem', isim: 'Kerem', soyisim: 'Aydın', anne: 'Selma', baba: 'Orhan', dogumTarihi: '1983', cinsiyet: 'e' },

    // 4. Kuşak
    { id: 'p-mert', isim: 'Mert', soyisim: 'Demir', anne: 'Elif', baba: 'Tolga', dogumTarihi: '15.06.2009', cinsiyet: 'e' },
    { id: 'p-ece', isim: 'Ece', soyisim: 'Yılmaz', anne: 'Deniz', baba: 'Murat', dogumTarihi: '10.03.2007', cinsiyet: 'k' },
    { id: 'p-kaan', isim: 'Kaan', soyisim: 'Yılmaz', anne: 'Deniz', baba: 'Murat', dogumTarihi: '22.09.2010', cinsiyet: 'e' },
  ],
};
