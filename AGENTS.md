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
