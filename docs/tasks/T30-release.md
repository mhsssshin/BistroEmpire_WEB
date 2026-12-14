# T30 Release build and handoff

- **Milestone:** M6
- **Depends on:** T29
- **Status:** done

## Goal
Ship the upload-ready zip and tell the user exactly what to do in the developer portal.

## Read first
- README.md
- QA_CHECKLIST (portal section)

## Deliverables
- release/bistro-empire-web-v1.0.0.zip, README update (build size, how to run, portal steps), version 1.0.0 tag

## Acceptance criteria
- [x] zip limits pass (3 files, 76.9 KB); README portal steps include: HTML5 upload, orientation landscape, mobile yes, Progress save = Data module, listing/covers/videos, Preview/QA tool checks

## Tests to add or update
- npm run release

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
