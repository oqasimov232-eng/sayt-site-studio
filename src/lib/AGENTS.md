- Image-bearing catalog queries (avatars, emblems, clan badges, smileys, visual products) use long staleTime and no polling because their rows hold data-URL images and polling them saturated the small database instance.
- Shared logo/footer destinations derive from existing PvP/group guard contexts through gameHome (active PvP first, waiting group second); this keeps profile returns immediate without new reads or weakening duel confinement.
- All authenticated browser PostgREST reads/RPCs and JSON server-function calls share the bounded, token-isolated streaming game-batch transport; auth, uploads and table writes bypass it, local function dispatch retains middleware, and transport never retries committed operations.
- Shared list helpers page chat at the database boundary and date-sort combined inventory before paging, so stones never trail an unbounded equipment list.
- Intent preloading stays disabled and progress follows actual router navigation, so scrolling over links never starts speculative requests.
- Combat invitations use caller-scoped SQL with persistent pending/accepted/declined status and shared single-flight controls, so only refusal permits re-inviting.
- System notifications are classified and filtered at insertion and read; combat invitations use separate consent notices and moderation retains its audit tables, so suppressing notifications cannot bypass enforcement.
- VIP leaderboard contributions derive from one-time expedition claim records on the Baku claim day, so display totals never re-award wins or manufacture battles.
- Server functions pass an in-memory per-token/IP flood brake in src/start.ts so direct bot calls get 429 without database cost.
- Menu bag counts use image-free HEAD queries under inventory invalidation prefixes so purchases, sales and equipment changes invalidate both counts and lists.
- Registration quota is recorded atomically by the profile-creation trigger using a server-verified, single-use permit independent of the refreshable code; failed signup transactions never spend quota.
- PageQueryClient overrides interval, focus, reconnect and cached-mount refresh globally; navigation loaders and explicit actions retain reads, while presence/access recording has no network timers, eliminating idle polling without weakening server permissions.
- Route reads await expired or invalidated data and reuse fresh entries; character queries share inventory/avatar invalidation prefixes but fetch only the target's worn rows and avatar, avoiding whole bags, global images, and auction settlement on profile/map entry.
- Owned items show numeric-only IDs from player_items.item_no; rolled tactical percents live in stats.pct (written by roll_item_stats) and are summed for display by equippedPct in src/lib/items-data.ts; mob display size comes from game_mobs.image_scale set by admin panel controls.
- Scope special icon-background filters by catalog-source identity, not shared rarity; this preserves other levels and avoids additional catalog reads.
- Shared roll_item_stats reduces damage_min below a positive damage_max when needed; never raise the maximum or alter other loot rules to repair the range.

- Heal potions use potion_stat=heal and use_battle_potion only, reusing bag/auction paths; shared matchesPotionShop/timedPotionStats keep them out of timed categories.
- Item sale rates are assigned once by database trigger and preserved through ownership changes; bag quotes and caller-locked sale SQL use the same saved percentage to prevent rerolls and mismatched credits.
- Battle SQL tests evaluate migrated live-function fixtures in isolated PGlite, verifying rules without changing real players.
- Room moderators are a `room_moderator` row in user_roles granted only by admin SQL; shared `is_chat_staff` gates message delete, communication bans and mail review, and non-admin staff can neither ban staff nor read admin mail, so the delegated role cannot escalate.
- Protected-account mail exclusions are enforced by stable account ID inside admin_review_mail for both target and counterpart paths; administrators and ordinary participant RLS retain access, preventing nickname changes or reverse review from bypassing privacy.

- Admin password changes call admin_revoke_sessions (service-role only); assert_game_access rejects tokens issued before password_resets.reset_at, so old sessions die at the database, not only in the UI.
- Staff revoke communication bans through one SQL function that records revoked_by; non-admin staff cannot lift admin-issued bans, and the admin audit tab reads issuer/revoker from the same rows, so there is no second log to drift.
- System notice kinds are decided by system_notice_kind at insertion and mirrored once in SYSTEM_NOTICE_KINDS; add a kind in both, since unlisted bodies are dropped by the insert trigger.

- pvp_read exposes other members only a boolean `struck`, never their zones; room teammates derive turn notices from it without extra reads or polling.
- Royal Castle arena replays a deterministic pure simulation from server-ordered card rows; energy is validated in caller-scoped SQL, and results are written only by settleArenaMatch (server replay → service-role arena_settle), never by a browser.
- Arena visuals (walk, lunge, shots, damage numbers, deaths) come from the simulation's presentation-only `fx` list and CSS keyframes; gameplay code never reads `fx`, so both players stay in sync.
- Arena card drops carry field x/y; `dropSpot` mirrors the `arena_deploy` zone check (fighters on own half, fireball anywhere) so the server stays the authority, and own fighters render back-view sprites via `arenaBacks`.
\n- Arena tournaments advance lazily inside arena_tour_read/arena_settle under a non-waiting try-lock (no cron, no blocking); abandoned battles are replayed by whichever reader sees them stale, and champion boxes are unique per tournament/box.\n- System chat notices post through SECURITY DEFINER SQL that sets chat_messages.system_link; a trigger nulls it for ordinary writers, so players cannot forge system lines or links.

- Seasonal ornament events keep counts and points in a read-only table changed only by a mob-battle trigger and caller-locked hand-in SQL; a one-time pg_cron settle writes unique winner rows, so prizes cannot be forged or paid twice.

- Admin announcements keep one active row written only by role-checked admin_announcement_set; players read the unread one through announcement_current and "Oxudum" is a per-player server row, so it stays hidden on every device without polling.
- Experience potions use potion_stat=exp; only mob_battle_hit applies them and stores the granted amount in mob_battles.drop_exp, so the result view never recomputes EXP.
- Dragon shots return only confirmed own-room combat values in one RPC and merge them into cached data; stable joined_at/user_id ordering puts the creator last without re-reading chat, rewards or other rooms.
- Smiley reads are split: smileysQuery carries codes only and smileyImageQuery(id) loads a data-URL image only when it is rendered, cached for the session, with same-tick ids merged into one request by createBatcher so a page of smileys never fans out; only the admin editor reads the full catalog, so chat/mail/PvP pages never download or hold the whole image set.
- Forest Labyrinth walking is browser-only over the seeded map; chests, fights, the boss and the exit are settled by caller-locked labyrinth_action against labyrinth_maps distances, so changing generateLabyrinth requires reseeding that table (the SQL test compares them). Labyrinth creatures snapshot the caller's stats into mob_battles.lab_stats and reuse mob_battle_hit, so rewards and energy stay standard.

- Labyrinth walking time is player_labyrinth.used_secs, added inside labyrinth_action only between walk-page reports under 30 seconds apart (the page sends `tick` every 15 seconds while visible), so time away never counts and skipping reports only blocks chests; the countdown displays the server's `left`. Chest stones are capped by `stones` per walk. Chest rewards stay in pending JSON and are credited only by a successful exit; leaving or timing out burns them. One exit/leave/timeout summary is appended to service-only labyrinth_log in the same transaction, read through role-checked admin_labyrinth_log.

- Bot protection is judged in SQL, never from browser values: mob_battles, dragon_members and pvp_members triggers call bot_tick, which times the caller's own actions and, on a metronome rhythm, reuses the mob digit check (image-only digit, nine choices, lockout after three misses) to block all three; admin-only bot_suspicions keeps the notes apart from moderation_events so discipline medals are unaffected.

- Dragon room and shot reads share dragon_own_json's caller-only written instruction; keep numeric direction column grants restricted and legacy SVG compatibility so presentation changes do not alter combat or other players' reads.
- Dragon special equipment claims use dragon_rewards.strong_item under a profile lock and indexed Baku-day lookup; ordinary drops never spend the special allowance, and selling or transferring cannot reset it.
- report_script_click raises the digit check itself but returns early while one is pending, so a client call can never clear a lockout; answer_mob_confirmation restarts flagged accounts' win counter near the threshold instead of adding a second threshold, keeping every `wins>=50` guard valid.
- Dragon box penalties read today's bot_suspicions through dragon_radar_flagged inside dragon_action (boxes 4 and 5 only) and append a 'Draqon cəzası' note; those notes never count as flags, so a penalty cannot re-trigger itself.

- Forge steps compound the live stat in enhanced_stat (SQL) and enhancedStat (TS) with no result clamp; only the summed percent is limited, so change both together to keep displays and battles equal.
- PageQueryClient opens recently cached pages instantly and refreshes them in the background; invalidated, staleTime-0 or old data is awaited, and tap feedback lives in NavProgress so taps never re-render the page tree or start version checks.
