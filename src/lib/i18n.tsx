import { useSyncExternalStore } from "react";

export type Lang = "az" | "ru" | "en";
export const langs: { code: Lang; label: string }[] = [{ code: "az", label: "AZ" }, { code: "ru", label: "RU" }, { code: "en", label: "EN" }];
const KEY = "clan-lang";
const listeners = new Set<() => void>();
const read = (): Lang => { const v = window.localStorage.getItem(KEY); return v === "ru" || v === "en" ? v : "az"; };
export function setLang(lang: Lang) { window.localStorage.setItem(KEY, lang); listeners.forEach(l => l()); }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function useLang(): Lang { return useSyncExternalStore(subscribe, read, () => "az"); }

const dict: Record<string, [string, string]> = {
  "Login:": ["Логин:", "Login:"], "Parol:": ["Пароль:", "Password:"],
  "Oyuna Daxil Ol": ["Войти в игру", "Enter the game"], "Gözləyin...": ["Подождите...", "Please wait..."],
  "Yeni Qeydiyyat": ["Регистрация", "New registration"], "Forum Muzakire": ["Форум", "Forum"],
  "Top Reyting": ["Топ рейтинг", "Top ranking"], "Şifrenin Berpası": ["Восстановить пароль", "Recover password"],
  "Loqin və ya parol yanlışdır": ["Неверный логин или пароль", "Wrong login or password"],
  "Tezliklə əlavə olunacaq": ["Скоро будет добавлено", "Coming soon"],
  "[Menu]": ["[Меню]", "[Menu]"], "[Axtarış]": ["[Поиск]", "[Search]"], "[Forum]": ["[Форум]", "[Forum]"], "[Qurğular]": ["[Настройки]", "[Settings]"],
  "Çıxış": ["Выход", "Exit"], "Dil": ["Язык", "Language"],
  "Günün liderləri": ["Лидеры дня", "Leaders of the day"], "Hal-hazırda Online": ["Сейчас онлайн", "Online now"],
  "Arena": ["Арена", "Arena"], "Qrup Döyüşləri": ["Групповые бои", "Group battles"], "Klan Döyüşləri": ["Клановые бои", "Clan battles"],
  "Çat Söhbət": ["Чат", "Chat"], "Forum Müzakire": ["Форум", "Forum"], "Günün Tapşırıqları": ["Задания дня", "Daily tasks"],
  "Qorxulu Qalalar": ["Страшные замки", "Scary castles"], "Vəhşi Moblar": ["Дикие мобы", "Wild mobs"],
  "Brilliant Hesabını artır": ["Пополнить бриллианты", "Top up Brilliant"], "Menim Döyüşçüm": ["Мой воин", "My warrior"],
  "Eşya Çantası": ["Сумка", "Item bag"], "Demirçixana": ["Кузница", "Blacksmith"], "Güc Bonusları": ["Бонусы силы", "Power bonuses"],
  "Şexsi Ayarlar": ["Личные настройки", "Personal settings"], "Menim Şeherim": ["Мой город", "My city"],
  "Vip istifadəçi ol": ["Стать VIP", "Become VIP"], "Merkezi Dükan": ["Центральный магазин", "Central shop"],
  "Auksion": ["Аукцион", "Auction"], "Bank Xidmetleri": ["Банк", "Bank services"], "Klanlar": ["Кланы", "Clans"],
  "İdare heyeti": ["Администрация", "Staff"], "Melumat ve Qaydalar": ["Информация и правила", "Info and rules"],
  "Admin panel": ["Админ панель", "Admin panel"], "Bu bölmə hələ hazır deyil": ["Этот раздел ещё не готов", "This section is not ready yet"],
};
export function tr(lang: Lang, az: string) { const row = dict[az]; return lang === "az" || !row ? az : row[lang === "ru" ? 0 : 1]; }
export function useT() { const lang = useLang(); return (az: string) => tr(lang, az); }

export function LanguageSwitch({ className }: { className?: string }) {
  const lang = useLang();
  return <div className={className}>{tr(lang, "Dil")}: {langs.map((l, i) => <span key={l.code}>{i > 0 && " | "}<button type="button" onClick={() => setLang(l.code)} style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", fontWeight: lang === l.code ? 700 : 400 }}>{l.label}</button></span>)}</div>;
}
