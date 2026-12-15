import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { positionLabel, positionClass } from "@/lib/player-position";
import { levelTotalExp } from "@/lib/level";

export const Route = createFileRoute("/_authenticated/information")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Ümumi məlumat və oyun qaydaları", "CLAN.AZ döyüşlər, əşyalar, qalalar, klanlar, VIP və ünsiyyət qaydaları."),
  component: Information,
});

function Information() {
  const { user } = Route.useRouteContext();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  return <GameShell userId={user.id}><div className="game-information">
    <h1 className="wap-title">Ümumi məlumat və qaydalar</h1>
    <p>CLAN.AZ onlayn döyüş oyunudur. Moblarla döyüşərək təcrübə və qızıl qazana, döyüşçünüzü gücləndirə, qalaları araşdıra və klana qoşula bilərsiniz.</p>
    <p><b>Döyüşçünüz:</b> Səviyyəniz [{p.level}], təcrübəniz {p.exp}, növbəti səviyyənin hədəfi {levelTotalExp(p.level + 1)}-dir. Təcrübə toplanır, səviyyə artanda sıfırlanmır. Qızıl: {p.gold}, Brilliant: {p.brilliant}, enerji: {p.energy}. Qələbə: {p.wins}, məğlubiyyət: {p.losses}, heç-heçə: {p.draws}.</p>
    <p><b>Mövqelər:</b> <span className={positionClass("insan")}>İnsan</span> və <span className={positionClass("vampir")}>Vampir</span>. Administrator üçün <span className={positionClass("neytral")}>Neytral</span> mövqeyi də var. Sizin mövqeyiniz: <b className={positionClass(p.side)}>{positionLabel(p.side)}</b>.</p>
    <p><b><Link to="/warrior" search={{}}>Mənim döyüşçüm</Link>:</b> Parametrlərinizi, geyindiyiniz əşyaları, məcun təsirlərini, anketinizi, klanınızı, hədiyyələrinizi və qayda pozuntularınızı görə bilərsiniz. <Link to="/bonus">Güc bonusları</Link> bölməsində qazandığınız bonusları paylaya bilərsiniz.</p>
    <p><b><Link to="/mobs">Vəhşi moblar</Link>:</b> Mob seçib döyüşə başlayın, zərbə və müdafiə istiqamətini seçin. Qələbə zamanı təcrübə, qızıl və şansla əşya qazanılır. Döyüş nəticəsində qazanc və düşən əşya göstərilir. <Link to="/arena">Arena</Link> hazırda moblarla döyüşən oyunçuları göstərir; oyunçulararası duel hələ aktiv deyil.</p>
    <p><b><Link to="/bag">Əşya çantası</Link> və <Link to="/shop">dükan</Link>:</b> Əşya ala, geyinə, çıxara və sata bilərsiniz. Əşyanın tələb etdiyi səviyyə və parametrlərini yoxlayın. Başqa oyunçunun şəxsi çantası gizlidir; yalnız geyindiyi və auksiona çıxardığı əşyalar görünür.</p>
    <p><b><Link to="/consumables" search={{ kind: "potion" }}>Məcunlar</Link> və <Link to="/consumables" search={{ kind: "stone" }}>almazlar</Link>:</b> Dükanın məcun və daş bölmələrində Brilliant ilə alış edə bilərsiniz. Məcunlar 3 saat təsir edir; zərbə məcunu yalnız maksimum zərbəni artırır, minimum zərbəni dəyişmir. Almaz daşları <Link to="/blacksmith">dəmirçixanada</Link> əşya gücləndirmək üçündür. Gücləndirmə haqqı əşyanın dükan qızıl qiyməti qədərdir; uğursuzluqda gücləndirmə sıfırlanır, maksimum hədd 120%-dir.</p>
    <p><b><Link to="/auction">Auksion</Link>:</b> Əşya və daşları satışa çıxara, təklif verə və birbaşa ala bilərsiniz. Komissiya yoxdur. Satışa çıxarılan əşya kilidlənir, lotu geri götürmək olmur. Müddəti bitən satılmamış əşya sahibinə qaytarılır.</p>
    <p><b><Link to="/bank" search={{}}>Bank</Link>:</b> Qızılınızı mövcud əmanət planına yatıra, müddəti tamamlandıqda qazancı ilə götürə bilərsiniz. <Link to="/brilliant">Brilliant</Link> səhifəsi ödəniş məlumatıdır; düyməyə basmaq balansı avtomatik artırmır.</p>
    <p><b><Link to="/clans">Klanlar</Link>:</b> Klanlara müraciət edə və ya 500 Brilliant ilə öz klanınızı yarada bilərsiniz. Klan adı 5–20 simvol olmalıdır. Rəhbər müraciətləri qəbul/rədd edir, üzvləri idarə edir, tutumu artırır və klan işarəsi seçir. Üzvlər klan çatında yazışa və xəzinəyə qızıl yatıra bilər.</p>
    <p><b><Link to="/castles">Qorxulu qalalar</Link>:</b><br />Castle of Light — 1–900 koordinat boyunca irəliləyin və moblarla döyüşün; qalaya qayıdanda qaldığınız yerdən davam edirsiniz.<br />Big Castle — xəritədə hərəkət edin, maneələri axtarın, moblarla döyüşün, sandıq və açar tapın. Ağaclar keçilməzdir; sandıqdan yalnız bir mükafat çıxır: əşya, məcun, Ağ Almaz, yaxud 30, 40, 50 və ya 100 təcrübə; bəzən sandıq boş da çıxır, Brilliant çıxmır.<br />Zombie Castle — qrup yaradın və ya qrupa qoşulun. Gözləmə müddəti 180 saniyədir. Hər qələbə 100 xal verir; xallarla mükafat qutuları açılır. Qrupda olduğunuz müddətdə başqa bölməyə keçmək üçün qrupdan çıxmağı təsdiqləməlisiniz.<br />VIP Castle — yalnız aktiv VIP üçündür. 10 saatlıq avtomatik yürüşə başlayın, müddət bitəndə oyunçunu qaladan çıxarıb mükafatları bir dəfə götürün. Giriş 24 saatda bir dəfədir.<br />Dragon Castle hələ istifadəyə verilməyib.</p>
    <p><b><Link to="/vip">VIP</Link>:</b> Günlük status 150, aylıq status 1200 Brilliantdır. Aktiv VIP rəngli çat və şəxsi mesaj, VIP işarələri, pulsuz avatarlar və VIP qalasına giriş imkanları verir. Status bitəndə VIP imkanları da bitir.</p>
    <p><b><Link to="/energy">Enerji</Link>, <Link to="/gifts">hədiyyələr</Link>, <Link to="/avatars">avatarlar</Link>:</b> Enerji ala, başqa oyunçuya hədiyyə göndərə və avatar seçə bilərsiniz. Enerji 10 həddini aşmır. Avatar yalnız döyüşçünün görünüşünü dəyişir, əşyaların gücünü dəyişmir.</p>
    <p><b><Link to="/chat">Çat</Link> və <Link to="/mail">şəxsi məktublar</Link>:</b> Ümumi və klan çatında söhbət edin, məktubla şəxsi yazışın. Smaylik kodları hər iki yerdə işləyir. Məktub qəbulunu şəxsi seçimlərdə tənzimləyə, oyunçunu dost və ya iqnor siyahısına əlavə edə bilərsiniz.</p>
    <p><b><Link to="/forum" search={{}}>Forum</Link>:</b> Mövzu yaradın, axtarın və təsdiqlənmiş mövzularda fikir yazın. Yeni mövzu administrator təsdiqindən sonra hamıya açılır.</p>
    <p><b><Link to="/ranking">Top reytinq</Link>, <Link to="/online">onlayn oyunçular</Link>, <Link to="/search">axtarış</Link>:</b> Oyunçuların nəticələrini müqayisə edin, oyunda olanları görün və ləqəblə oyunçu tapın. <Link to="/settings" search={{}}>Şəxsi seçimlər</Link> bölməsində hesab və məktub seçimlərinizi idarə edin.</p>
    <h2 className="game-section-title">Ünsiyyət və təhlükəsizlik qaydaları</h2>
    <p>Təhqir, söyüş, reklam, spam və şəxsi məlumatların icazəsiz paylaşılması qadağandır. Çatdakı söyüş və reklam filtri pozuntunu aşkarlayanda mesaj dərc olunmur, 1 saatlıq çat banı verilir və administratora bildiriş gedir. Yazını gizlədərək qaydanı keçməyə çalışmaq da qayda pozuntusudur.</p>
    <p>Administrator çat, şəxsi mesaj və ya hər ikisi üçün 1 saat, 3 saat, 1 gün, 3 gün və 1 həftə ban verə bilər. Banın səbəbi və müddəti döyüşçünün «Qayda pozuntuları» bölməsində göstərilir. Ban zamanı mesaj göndərmək cəhdində səbəb, verilmiş müddət və qalan vaxt yazılır. Müddət bitdikdə yazmaq yenidən açılır.</p>
    <p>Administrator ümumi çatı və ayrı mesajları silə, qayda pozuntusunu araşdırmaq üçün şəxsi yazışmaları yoxlaya bilər. Parolunuzu paylaşmayın; cihazın saatını dəyişmək oyun qazancı və ban müddətini dəyişmir.</p>
    <p><Link to="/contact">Administratorla əlaqə</Link> | <Link to="/help">Məlumat və qaydalar</Link></p>
  </div></GameShell>;
}