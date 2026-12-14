<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Game state (gold, stats) lives in public.profiles with read-only RLS for players; future changes to it must go through server functions or SECURITY DEFINER SQL, so players cannot edit their own currency.
- Keep WAP reference layouts in the shared WapShell and semantic global CSS; use CDN asset pointers for reference image crops so homepage and registration stay visually consistent.
- Registration and login must share loginEmail normalization; validate registration limits in the browser without changing read-only player state permissions.
- Authenticated player pages share GameShell and game-data queries; menu, warrior, chat and online remain separate protected routes so navigation and account values stay consistent.
- Chat ownership is enforced by RLS and authenticated server functions; presence timestamps and equipment toggles use caller-scoped SQL functions, never player-editable currency columns.
- Community and personal-account pages use shared authenticated community queries and validated server actions; owner RLS protects mail, links and preferences, while profile edits, paid renames and consensual side swaps use narrow caller-scoped SQL functions to preserve read-only currency.
- Nickname authentication resolves the current profile login to an immutable signup alias before applying the shared loginEmail normalization, so paid renames do not modify managed auth records.
- Help, information and contact are separate protected pages using GameShell and profileQuery; informational copy must distinguish implemented systems from unavailable ones and never infer an administrator from a player's nickname.
- Items: catalog in game_items (admin-only writes via has_role), ownership in player_items; buy/sell/equip/unequip only through caller-scoped SECURITY DEFINER RPCs; item images stored as data URLs because public buckets are blocked; CharacterFigure renders base + calibrated layers identically in admin and warrior pages.
- Inventory SELECT policies expose only the caller's rows, equipped items, or auction-listed items; protect private bags at the database boundary, not only in page filters.
- Bank link feedback uses pointer-down/up/cancel handling scoped to BankShell; navigation remains immediate so touch feedback does not delay opening views.
- Brilliant payment information has one protected page shared by menu and shop links; payment instructions do not credit currency or imply an integrated payment processor.
- EXP remains cumulative; level changes are calculated in protected SQL and display targets share src/lib/level.ts so player state and progress indicators stay consistent.
- Finished mob battles use a shared BattleResult view and pure battle-result helpers; reward disclosure is presentation-only and never awards currency or rerolls drops.
- Owned and dropped item icons share RarityIcon's browser-side, bounded PNG cache and edge-connected parchment recoloring; preserve original shop icons and body layers so rarity changes never alter catalog assets or character equipment graphics.
- Persist original drop finder on player_items at insertion and link battle rewards by owned-item ID, so finder and rolled stats remain specific to the actual item rather than its catalog template.
- Consumables use caller-scoped RPCs and separate ownership; currency is read-only, stones count in bags, potions expire without changing base stats.
- Enhancements preserve rolled stats and tactical bonuses; forge_with_item locks caller and both items, validates before charging/consuming, and changes only enhancement metadata atomically.
- Auction: lots live in auction_lots; listed items stay in player_items/player_consumables with on_auction=true, locked by a trigger that only auction SECURITY DEFINER functions bypass (app.auction setting); bids escrow gold and expired lots settle lazily via auction_settle_expired, so trades never touch player-editable columns.
- Leaderboards use authenticated narrow player_leaderboard RPC reads; numeric profiles.rank_points is shared with warrior Rank and kept separate from textual rank, while daily mob and enemy counts use battle completion timestamps in Asia/Baku to avoid cross-midnight creation-time errors.
- Smileys use an authenticated catalog with admin-only RLS writes, validated raster data URLs, and a shared literal-code renderer for chat and private mail; never interpret message HTML or expose privileged clients.
- Energy, gifts and avatars use caller-scoped currency RPCs that lock the buyer profile; visual catalogs allow only admin writes, retired entries retain received gifts and active avatars, and avatars replace only the central figure so equipment stats stay unchanged.
- Castle position and encounters use read-only player_castles with caller-locked RPC actions; reuse start_mob_battle and persist battle origin so rewards stay standard and castle return survives refreshes.
- PlayerName and a shared VIP-status query style nicknames across game pages; chat/mail colors use a fixed enum checked in authenticated actions and database triggers so direct writes cannot bypass active VIP requirements.
- Clan membership and currency mutations use caller-scoped SQL with clan/profile locks; leader checks protect administration, admin-only raster emblem catalogs retain retired images, and shared PlayerName badges render membership consistently.
- Big Castle keeps chest/key state and per-tile search times in read-only player_big_castle; caller-locked castle_big_action prevents forged rewards and repeat searches, while wait views show static server snapshots.
- Big Castle's reusable map renders original terrain assets and the shared equipped CharacterFigure; object clicks invoke existing movement/search actions so presentation never mutates protected state.
- Big Castle loot icons use CDN-backed numbered pairs and a presentation-only SQL snapshot, so matching keys remain identifiable after a chest opens without changing reward logic.
- Zombie Castle uses read-only group tables and caller-locked SQL actions; standard mob battle triggers enforce hit deadlines and award points once, while shared views reuse original raster references across room pages.
- Zombie departure uses fresh caller-scoped membership and exact own-room/battle paths plus /energy, allowing energy purchases without leaving while guarding other exits.
- Presence displays use server time and distinct boolean-mail/detail query keys; force the Baku h23 clock to avoid device-clock and cache-shape errors.
- Admin position changes use a caller-only role-checked SQL function; neutral transitions require an admin caller and target, while shared PlayerName styling gives neutral precedence over VIP coloring.
- VIP Castle uses caller-locked persistent expeditions and atomic one-time reward claims; run-scoped item provenance permits only verified castle rewards to overflow bag capacity, and countdowns advance from server time.
- Chat moderation runs in database insert triggers across all chat channels; rejected inserts return null so one-hour bans and admin alerts persist, while role-checked RPCs isolate mail audits and forum approval from ordinary owner reads.

- Communication bans keep their admin audit records while the authenticated profile-history server function filters early revocations; admin-only RPCs and profile-locked insert guards protect chat/mail sends, including auto-replies.
- Daily quests: daily_quests_read SECURITY DEFINER awards once per Baku day via unique completions; start coordinate stored per day so distance can't be forged; castle_light_action pays coordinate quests on arrival through the same unique rows (daily_quest_coord_award).
- Dragon uses read-only groups, caller-only shot locks and versions, atomic HP and confirmed snapshots without fixed cooldowns; guards pause room polling but retain navigation checks; boxes/chat remain server-enforced.
- Dragon Castle boxes open once each only after the group's dragon reaches 0 HP, without spending damage points; DragonAccessGuard confines active members to their own group pages.

- Restored Dragon reads omit cross-group boxes; retain applied reward SQL for migration history.
- Restored sending blocks new stone sends; retain settlement SQL and ownership to avoid data loss.
- ListPager adapts zero-based pages to GamePagination to share controls.
- Duel navigation uses the shared duelAllowsPath guard to exclude room/chat, while shared PvP views hide room links and message controls; ordinary attack/group rooms remain unchanged.
- Profile combat actions share a synchronous component-local single-flight gate with action-specific visual feedback, preventing overlapping attack/duel requests without dimming both controls.
- VersionGuard checks fresh HTML on mobile return and throttles navigation; cache-busted reloads and no-store HTML prevent stale builds without blocking clicks or asset caching.
- Image touch protection uses root-delegated contextmenu/dragstart cancellation plus global image CSS; never intercept click or touchstart, so navigation and scrolling remain immediate.
- PvP timeout snapshots persist on members until genuine presence passes the timeout; shared shield reads and attack/duel SQL enforce return protection, while battle-locked Go clears both fighters' choices and preserves duel exclusion and switch cooldown.
- Browser-entry warnings use a random per-browser key with server-derived IP/browser name in a client-unreadable table; the root guard checks on clicks, navigation and tab return without timers, only a browser that clicked within the short live window blocks the other, and exits sign out locally so the other browser stays signed in.

- Own password changes run in a caller-targeted server function that needs only the new password, then revoke every session and browser-entry row, so no browser keeps a saved sign-in.
- Enemy honors reuse the caller/day-scoped enemy leaderboard, refresh only on navigation with a short cache, and decorate shared names/profile figures without changing combat or equipment.
- PvP Go: pvpCanSwitch mirrors pvp_action, only the attacker/defender swaps; rival-changed notice is presentation only; pvpRoomOrder lists that principal last.
- Show sales before refetch to avoid waiting.

- Forest labyrinth prototype is admin-only and presentation-only: seeded pure generator in src/lib/labyrinth.ts, canvas raycaster in LabyrinthView renders only while animating, so it adds no server load and awards nothing until protected SQL exists.
