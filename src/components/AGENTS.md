- Keep activity tracking above game access guards and report elapsed real-input time through caller-scoped presence SQL; pause idle heartbeats without clearing auth or navigating, and resume them on genuine input so remembered sessions survive inactivity without altering battle/castle membership.
- Menu welcome guidance is presentation-only and uses the existing profile level without extra queries; inventory counts remain independent and nonblocking.
- GameShell does not invalidate profile/counts on mounting; route reads and confirmed actions own freshness, and secondary warrior sections suspend independently so gifts/history cannot delay real core stats.
- GameShell warms route code only, sequentially after entry and on pointer-down/focus; never preload loaders or bypass guards, skip bulk warming on constrained connections and in locked/Dragon screens to avoid speculative database traffic.
- Dragon rooms pause mail/system count and nickname-status timers, retaining cached display and initial reads so unrelated traffic does not compete with shots.
- Stalled remembered entry offers a reload without clearing authentication or bypassing access guards, so temporary failures do not discard accounts.
- Confirmed Zombie Castle attack responses synchronously add the exact battle to the caller's access cache before navigating with ignoreBlocker; this avoids stale departure prompts while keeping outside-page confirmation intact.
- Duels reuse PvP combat but persist caller-scoped expiring requests; the global PvP guard confines both players to their own strike and history pages via duelAllowsPath, excluding room/chat and help pages so duelists stay in the round flow.
- Post-hit waiting renders inside the existing strike route from confirmed attack state; manual refresh reads the battle and opens a ready round, preserving duel confinement without polling or extra routes.
- Dragon views refresh on actions/manual refresh, not timers, mounts, focus or reconnect; unrelated combat guards pause polling inside Dragon rooms but keep initial and navigation checks so reduced traffic never bypasses confinement.
- Dragon shots return caller-scoped confirmed snapshots in the same server response; cancel older polls before cache updates and retain single-flight/version guards so network savings never fabricate damage or replay shots.
- Group battles: escrowed waiting rooms start lazily at deadline as is_group PvP; trigger pays fund; no help invites.
- Waiting-group combat exclusion uses profile-locked insert guards on PvP battles/members, duel requests and mob battles; only genuine is_group battles bypass it so all entry paths are protected without extra polling.
- Group waiting rooms are guarded at the root via lock-free group_my_state; members may only open their own room or pvp pages, and invites are persisted pending rows answered by group_invite_answer which reuses the join action.
- Mixed group teams alternate automatically (first joiner goes to the rival side); pending invites render as disabled "Çağırılıb"; self leave/cancel sets the groupLeft flag to skip the exit prompt; mail pages stay allowed during battles; pvp_read exposes last_finished so the guard re-opens the finished group result once per login.
- Item transfers lock items via on_auction and move them only through caller-scoped item_transfer_action.
- Chat item references batch visible message IDs and read live details on click through an authenticated narrow RPC; explicit bracket codes require current sender ownership or verified transfer/auction provenance, never whole private bags.
- Combat log sentences render through the shared BattleLine parser in every battle view, so damage, zone and evade styling stay identical and unknown lines stay plain.
- Forest labyrinth art uses bounded CDN textures and one rotated directional-button image; keep scenery cached and animate only lightweight overlays to preserve movement speed.

- PvP log lines receive the battle members so BattleLine draws nicknames through PlayerName; names match only at sentence start or after ", " to avoid colouring ordinary words.
- Unread mail/system badges refresh on navigation and throttled real taps, never timers; a rising count invalidates its list so new letters open complete without idle polling.
- Groups list shows joinable ordinary attacks through pvpAttackBattles over the shared arena read; the assist page lists both teams and joins via pvp_assist_join, so help rules stay in SQL.
- Arena audio observes recent presentation snapshots through a bounded cursor and gesture-unlocked synthesizer; mute, hidden tabs and unmount silence it without networking or changing combat.

- Earned boxes open through the shared ChestOpener (three taps from chest-rules); DragonChestGate in GameShell reads pending boxes once per visit and again only when a dead dragon is seen, so forced opening adds no timers or shot traffic.

- Labyrinth radar keeps walked cells separate from raycast visibility; its run-and-seed-scoped session cache is presentation-only, preserving return navigation without extra game queries or changing rewards.
- CharacterFigure idle motion is CSS transform only (breathing on .game-figure, sway on weapon layers) and disabled under .game-admin-zoom, so calibration stays pixel-exact and no item asset is split.
