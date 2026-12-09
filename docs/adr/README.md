# Arbor Architecture Decision Records

Architecture Decision Records explain durable technical choices for Arbor. Write an ADR when a decision changes platform direction, data boundaries, model routing, security posture, deployment shape, or knowledge-source ownership.

Each ADR should stay short and use this structure:

- Status
- Context
- Decision
- Consequences
- Alternatives

## Index

| ADR | Decision |
|---|---|
| [0001](0001-vertex-ai-on-gcp.md) | Vertex AI on GCP |
| [0002](0002-firestore-app-data.md) | Firestore app data |
| [0003](0003-ai-wiki-knowledge-base.md) | Git-backed AI Wiki |
| [0004](0004-model-routing-claude-primary.md) | Claude-primary model routing |
| [0005](0005-caregiver-identity-model.md) | Caregiver identity model (AR-CAP-04) — proposed, gated on GD-9 |
| [0006](0006-child-voice-clip-coach.md) | Child voice for the clip coach only (Guy, 2 Dec 2026) |
| [0007](0007-household-scope-migration.md) | Household scope: the lazy carry from per-child rows, and its clock window (A2-03) |
| [0008](0008-on-device-note-ocr.md) | On-device note OCR: school-note photos read on the phone, self-hosted tesseract.js (H05, Guy, 8 Dec 2026) |

These ADRs anchor issue #6 / F-07 and should be read before executing F-01, F-08, T010, and the M1 knowledge retrieval work.
