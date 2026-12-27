# SongReview on AWS Amplify Gen 3

Branch `amplify` (AI-built, deployed to Amplify). `main` is built by the owner and is never modified from here.
Full plan, authoritative for every phase: `odd/amplify-plan.md`. One phase at a time; stop after each for owner review.

## Specs

- S1: "en el main lo quiero construir yo y en la otra rama quedará desplegado para amplify y lo construirá y modificará siempre la IA"
- S2: "Usa **Amplify Gen 3** (`aws amplifygen3`, `amplify.jsonc`), NO Gen 2 [...] ni Gen 1."
- S3: "Pídeme permiso antes de crear recursos en AWS, desplegar (preview o production) o gastar dinero."
- S4: "No pidas ni escribas secretos en el chat, el código o el repositorio"
- S5: "Conserva el diseño actual."
- S6: Phase 1. "Listo cuando: la app actual compila y se ve igual en local."
- S7: Phase 2. "Listo cuando: hay pruebas con dos usuarios que muestran que ninguno modifica datos del otro y que anon no escribe."
- S8: Phase 3. "Listo cuando: entro y salgo con Google en local."
- S9: Phase 4. "Listo cuando: busco una obra real y queda guardada sin duplicados."
- S10: Phase 5. "Listo cuando: `pnpm run check` y `pnpm run build` pasan."
- S11: Phase 6, deployment (ask permission first).

## Tasks

- [x] T1: Phase 1, base (S1-S6) | inline | commit: e90b42c
- [x] T2: Phase 2, database (S7) | commit: 37854f7
- [ ] T3: Phase 3, Google sign-in (S8) | commit: pending
- [ ] T4: Phase 4, catalog (S9) | commit: pending
- [ ] T5: Phase 5, connect the frontend (S5, S10) | commit: pending
- [ ] T6: Phase 6, deployment (S3, S11) | commit: pending

## Log

- L1 (owner request, verbatim): "Create una rama especifica para desarrolar esto. mi idea sería tener el mismo proyecto en el repositorio solo que en el main lo quiero construir yo y en la otra rama quedará desplegado para amplify y lo construirá y modificará siempre la IA. Me preguntas cualquier cosa que surja" (attached: the plan)
- L2: Pricing checked before phase 1 (aws.amazon.com/amplify/pricing): Basic is $0 and never bills Amplify; 5 vCPU-hours including builds, 100 BCU-hours and 1 GB per backend, 2 environments per app, 1 concurrent deployment; exhausted allowances pause.
- L3 (phase 1 evidence): `check` 0 errors; `build` writes `.amplify`; the built server answers 200 on pages and 404 on unknown routes; `local run` healthy and trusts the dev server. Screenshots of 8 pages match the previous build pixel for pixel, except that the active tab is now highlighted (trailing slashes and an empty home link prevented it before).
- L4 (decisions): static prerendering, the 404 fallback, `BASE_PATH` and `trailingSlash` were removed because pages are now server-rendered. Links to home use `{base}/`, since `base` is empty.
- L5 (open): plan step 6.5 turns off GitHub Pages, which conflicts with S1 (`main` stays the owner's). Ask before phase 6.
- L6 (independent verification of T1): no blockers. Follow-up for T5: unknown items such as `/songs/99999` show the "not found" message but answer 200; make them answer 404 when the pages get server `load` functions.
- L7: native review of phase 1 did not run; the tool stopped with `managed_assets_outdated` and needs a sync outside the project (owner's decision).
- L8 (owner, verbatim): "sí avanza" (authorizes phase 2; pushing, GitHub Pages and the review sync stay undecided).
- L9 (phase 2 evidence): `pnpm run test:db` failed 11/11 before the migration and passes 11/11 after it. With the update and delete policies of `reviews` opened on purpose, the matching tests failed; the policies were then restored and compared equal. `db lint` reports nothing; `check` and `build` pass.
- L10 (choices beyond the plan): review text 1 to 2000 characters, display name 1 to 50; users' rows are deleted with their account; a trigger sets `updated_at`, so clients cannot forge it; `slug` is not unique, so two works can share one and phase 5 must resolve that in `/albums/[slug]`.
- L11 (independent verification of T2): S7 met, no defects; its attack probes (upserts, unfiltered writes, embedded reads) are now permanent tests. For T3: create the `profiles` row at sign-in, since a user without one cannot post a review. For T5: edit reviews with PATCH, not upsert, which is refused by design.
- L12 (owner, verbatim): "antes de implementar los logins, no veo que me busque las canciones ni me traiga las portadas correctas ¿el buscador con la api de dezeer esta en el plan?" Proposed doing search and real covers before T3; waiting for the owner's answer.
