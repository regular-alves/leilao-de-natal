# Leilão de Natal Constitution

## Core Principles

### I. Static and Single-Device
- The app MUST be a static site hosted on Vercel, with no server code at run time: no functions,
  middleware or other Vercel service that runs or stores data on a server.
- One operator runs the auction on one device. Auction data MUST stay in that browser.
- The project MUST NOT add a backend, a database, user accounts, an external data service or sync
  between devices without an amendment to this constitution.
- The rules above apply to the version at `/`. The version under `/v2` MAY sync devices through Ably
  and MAY use one server route, which only issues Ably tokens. It MUST NOT store auction data on a
  server. The Ably key MUST stay on the server. The page at `/` MUST stay prerendered and keep
  working offline once loaded.
- Everything published is public: code and build variables MUST NOT contain secrets.

Rationale: these are the owner's hosting and usage decisions, and they keep the project free to run
and simple to maintain.

### II. Test-First (NON-NEGOTIABLE)
- Every behavior change MUST start with an automated test that fails for the expected reason,
  followed by the minimum code that makes it pass, and then refactoring.
- Every bug fix MUST include a test that reproduces the bug.
- Tests MUST NOT be skipped, weakened or deleted to make a check pass.
- Pure configuration and purely visual styling are exempt; QA verifies them in the browser.

Rationale: the auction happens live, with no second chance to fix an error in front of the audience.

### III. Trustworthy Bids and Timer
- Rules for bids, timer and auction state MUST live in plain TypeScript modules, independent of
  React and the DOM, and MUST be covered by unit tests.
- Remaining time MUST be computed from the clock, never by counting interval ticks.
- Tests of the timer MUST control time and MUST NOT depend on real waiting.
- A bid MUST NOT be accepted after the auction has ended.
- The interface MUST NOT discard the current bid without the operator's explicit action, and any
  action that discards it MUST say so.

Rationale: the displayed bid and time decide who wins, so everyone in the room must be able to trust
them.

### IV. Faithful and Accessible Interface
- Screens MUST follow the visual reference in `docs/design/`. An approved spec prevails where the two
  differ.
- Every text shown to the user MUST be in pt-BR, with money and numbers in Brazilian format.
- Every action MUST work by keyboard with visible focus, and every control MUST have an accessible
  name.
- Text MUST have a contrast of at least 4.5:1, or 3:1 for large text.
- Animations MUST respect the reduced-motion preference.

Rationale: the audience reads the screen from a distance and the operator works under time pressure.

### V. Simplicity
- Code MUST implement only what the approved spec requires.
- A new runtime dependency MUST be justified in the plan, including why the platform, React or
  Next.js does not suffice.
- An abstraction MUST have a present use; hypothetical future needs do not justify one.

Rationale: this is a small app for one event, and each extra part is one more thing that can fail.

## Technical Constraints

- The stack is Next.js with TypeScript in strict mode, managed with npm. The page at `/` is
  static; only what `/v2` needs MAY run on the server.
- Code, identifiers and file names MUST be in English.
- Once loaded, the auction at `/` MUST keep working without an internet connection until the page is
  closed or reloaded.
- Stack-specific instructions for the agents live in `.claude/kit.md`, which MUST NOT contradict this
  constitution.

## Development Workflow

- Work follows spec, plan, tasks and implementation, with one branch per spec.
- Tests, lint and build MUST pass before review. Review MUST approve before browser QA, for every
  story that changes a screen.
- Changes reach `main` only through a pull request that the owner merges. Agents MUST NOT push to
  `main` or merge.
- Product, architecture and stack decisions belong to the owner. An agent facing an open one MUST
  stop and ask.

## Governance

- This constitution prevails over every other project practice or document.
- Amendments are made by changing this file, with the reason stated in the commit or pull request,
  and take effect only with the owner's approval.
- Versions follow semantic versioning: MAJOR for removing or redefining a principle incompatibly,
  MINOR for a new principle or materially expanded guidance, PATCH for clarifications.
- Every plan MUST pass the Constitution Check, and every review MUST verify compliance. A violation
  blocks approval unless the plan justifies it and the owner accepts it.

**Version**: 2.0.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-24
