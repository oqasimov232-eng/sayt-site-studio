import { createFileRoute, Link } from "@tanstack/react-router";
import { WapShell } from "@/components/wap";

export const Route = createFileRoute("/agreement")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Razılıq — CLAN.AZ" },
      { name: "description", content: "CLAN.AZ — Qanlı Əfsanə oyununun istifadə şərtləri, davranış qaydaları və məlumatların istifadəsi." },
      { property: "og:title", content: "Razılıq — CLAN.AZ" },
      { property: "og:description", content: "Qanlı Əfsanə oyununun istifadə şərtləri və davranış qaydaları." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AgreementPage,
});

function AgreementPage() {
  return <WapShell>
    <main className="agreement-content">
      <h1>Razılıq</h1>
      <p>CLAN.AZ — «Qanlı Əfsanə» insanların asudə vaxtını əyləncəli keçirməsi üçün hazırlanmış onlayn rol oyunudur. Bu səhifə oyundan istifadə şərtlərini açıqlayır. Oyundan istifadə etməzdən əvvəl şərtlərlə tanış olun.</p>
      <p>Son yenilənmə: 21 dekabr 2026.</p>

      <h2>1. Ümumi şərtlər</h2>
      <p>Oyun mövcud vəziyyətində təqdim olunur və inkişaf etdirilir. Bölmələr, tədbirlər və oyun mexanikaları yenilənə bilər. Əhəmiyyətli dəyişikliklər bu səhifədə və ya oyun elanlarında bildirilir.</p>
      <p>Fasiləsiz və səhvsiz xidmətə zəmanət verilmir. Texniki nasazlıq, təmir, hostinq və ya internet bağlantısı səbəbindən müvəqqəti fasilə yarana bilər. Mobil internet və rabitə xərclərini istifadəçi öz operatoruna ödəyir.</p>
      <p>Bu şərtlər qanunvericiliklə qorunan hüquqları ləğv etmir və administrasiyanı qanunla müəyyən edilmiş məsuliyyətdən azad etmir.</p>

      <h2>2. Hesab və təhlükəsizlik</h2>
      <p>Parolunuzu gizli saxlayın və başqa şəxslə paylaşmayın. Hesabınızdan edilən hərəkətlərə diqqət yetirmək sizin məsuliyyətinizdir. İcazəsiz girişdən şübhələndikdə parolu dəyişin və oyun daxilində administrasiyaya məlumat verin.</p>
      <p>Başqasının hesabına icazəsiz daxil olmaq, parolunu əldə etməyə çalışmaq və özünü administrasiya və ya başqa oyunçu kimi təqdim etməklə aldatmaq qadağandır.</p>

      <h2>3. Davranış qaydaları</h2>
      <ul>
        <li>Oyunçuları təhqir etmək, hədələmək, ayrı-seçkilik və nifrət məzmunu yaymaq olmaz.</li>
        <li>Spam, aldadıcı reklam və digər şəxslərin şəxsi məlumatlarını icazəsiz paylaşmaq olmaz.</li>
        <li>Bot, avtokliker, skript və oyunu avtomatik idarə edən kənar vasitələrlə üstünlük qazanmaq olmaz.</li>
        <li>Texniki səhvlərdən istifadə edərək valyuta, əşya və ya döyüş üstünlüyü əldə etmək olmaz. Aşkarlanan nasazlığı administrasiyaya bildirin.</li>
        <li>Saytın normal işini pozmaq, təhlükəsizlik məhdudiyyətlərini keçməyə çalışmaq və başqa oyunçuları aldatmaq olmaz.</li>
      </ul>

      <h2>4. Oyun valyutası və xidmətlər</h2>
      <p>Qızıl, Brilliant, əşyalar və digər oyun göstəriciləri oyun daxilində istifadə üçündür; real pul qazancı və ya investisiya vədi deyil.</p>
      <p>Ödənişdən əvvəl Brilliant səhifəsindəki təlimat və qiymətlərlə, alışdan əvvəl isə seçilən xidmətin müddəti və şərtləri ilə tanış olun. Ödənişlə bağlı uyğunsuzluğu təsdiq sənədi ilə administrasiyaya bildirin. Qanunvericilikdən irəli gələn istehlakçı hüquqları saxlanılır.</p>

      <h2>5. Moderasiya və müraciətlər</h2>
      <p>Administrasiya və səlahiyyətli Otaq Nəzarətçiləri öz səlahiyyətləri daxilində qayda pozan yazıları silə, yazışma məhdudiyyəti tətbiq edə və pozuntuları araşdıra bilər. Hesaba giriş məhdudiyyətləri administrasiyanın səlahiyyətinə aiddir.</p>
      <p>Oyunçuların yerləşdirdiyi məzmun onların öz fikridir. Pozuntu və ya qərarla bağlı etirazınızı oyun daxilində administrasiyaya göndərin; hadisəni, niki və vaxtı qeyd edin.</p>

      <h2>6. Məlumatların istifadəsi</h2>
      <p>Hesab məlumatları, oyun irəliləyişi, alışlar və yazışmalar oyunun işləməsi üçün Lovable Cloud-da saxlanılır. Nik, profilin görünən hissələri, geyinilmiş əşyalar, reytinqlər və açıq çat yazıları digər oyunçulara görünə bilər. Şəxsi yazışmaları səlahiyyətli əməkdaşlar moderasiya məqsədilə öz icazələri daxilində yoxlaya bilər.</p>
      <p>Girişin təhlükəsizliyi və sui-istifadənin qarşısının alınması üçün IP ünvanı, brauzer və cihaz barədə texniki məlumatlar işlənir. Brauzerdə giriş sessiyası, təhlükəsizlik açarları və bəzi görünüş seçimləri saxlanılır. Bunlar ziyarət statistikasından ayrıdır.</p>
      <p>Lovable ziyarət statistikasını bizim üçün toplayır. Bu statistika kukilərdən istifadə etmir, cihazınızda məlumat saxlamır, IP ünvanlarını saxlamır və sizi müəyyənləşdirmir. <a href="https://lovable.dev/privacy" target="_blank" rel="noopener noreferrer">Lovable məxfilik siyasəti</a> məlumatların necə işlənməsini açıqlayır.</p>
      <p>Statistikaya baxılan səhifələr, gəldiyiniz mənbə, ölkə, brauzer, əməliyyat sistemi, cihaz növü, səhifədə qalma müddəti, açılma sürəti, xətalar və kliklər daxildir. Ətraflı məlumatlar 90 gün, günlük yekunlar bir il saxlanılır.</p>
      <p>Brauzeriniz Global Privacy Control siqnalı göndərmirsə, ziyarətçilərin klikləri və digər hərəkətləri qeydə alınır. Əsas ziyarət statistikası — baxılan səhifələr, qalma müddəti, səhifə sürəti və xətalar — hər ziyarətçi üçün sayılır; bunun üçün kuki istifadə edilmir və şəxsiyyətiniz müəyyənləşdirilmir.</p>
      <p>Hostinq təminatçımız yüklədiyiniz səhifələrin saytın eyni versiyasından gəlməsini təmin edən bir zəruri kuki yerləşdirir. Bu kuki sizin haqqınızda məlumat daşımır və ən gec 7 gün ərzində bitir.</p>

      <h2>7. Şərtlərin yenilənməsi</h2>
      <p>Razılığın cari versiyası bu səhifədə yerləşdirilir. Yeni şərtləri qəbul etmirsinizsə, oyundan istifadəni dayandıraraq administrasiyaya müraciət edə bilərsiniz. Bu səhifənin açılması ayrıca qəbul təsdiqi kimi qeydə alınmır.</p>
      <p><Link to="/">CLAN.AZ — Ana səhifə</Link></p>
    </main>
  </WapShell>;
}