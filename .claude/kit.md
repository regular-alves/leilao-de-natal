# Project rules for the kit's agents

## Stack rules
- Next.js with TypeScript, managed with npm.
- Code, identifiers and file names in English; every text the user sees in pt-BR.
- `package.json` must provide the `test`, `lint`, `build` and `dev` scripts. `npm test` runs once and exits (no watch
  mode).
- Hosted on Vercel, at the root of the domain. The page at `/` is static and must stay prerendered (`○` in the build
  output).
- Only `/v2` may need a server at run time, and only for its dynamic pages and the route that issues Ably tokens. The
  Ably key stays on the server, in `ABLY_API_KEY`.
- In the rest of the app: no Server Actions, middleware/proxy, cookies or headers, ISR, or route handlers that depend on
  the request. Dynamic routes need `generateStaticParams`; `next/image` needs `unoptimized: true` or a custom loader.
- At `/`, the auction is run on a single device: one person records the bids. All data stays in that browser; no
  backend, external data service or sync between devices. Under `/v2`, guests bid from their phones through Ably, and no
  auction data is stored on a server.
- Visual reference: `docs/design/Main.dc.html` holds both screens (auction and settings); `Configuracoes.dc.html` only
  opens it on settings. Match its layout, colors, fonts (Fraunces, Inter), garland and pt-BR texts. It is a prototype
  in another format: rebuild it as React components, do not import it or copy its script. Where its behavior differs
  from the spec, the spec wins.

## Review checklist
- No user-facing text in English, and no identifiers in Portuguese.
- No database, ORM or migration is introduced: the project has none by the owner's decision.
- `/` does not depend on a server at run time, stays static in the build and does not load Ably.
- Screens match the reference in `docs/design/`, including focus outlines, `aria-*` and reduced motion.
- No secret in the code or in environment variables used by the build: everything published is public.

## QA
- The app runs at http://localhost:3000. There is no login; `app.loginPath` is just the home page.
- Check that every screen, message and error is in pt-BR.
- At `/`, one operator on one device: do not test simultaneous users or sync between browsers. Under `/v2`, test a host
  and several guests in separate browser contexts.
- Business rules and screen widths are not defined yet: follow the story's spec.

## Migrations
None: the project has no database. If a story seems to need one, stop and ask the owner.

## Client docs
User-facing documentation is in pt-BR. There is none yet, and its location is not defined.
