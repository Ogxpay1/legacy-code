---
name: review-backend-changes
description: "Review OGXPay backend changes for bugs, security risks, API regressions, and missing tests"
disable-model-invocation: true
argument-hint: "Select the changed backend files or paste a diff to review"
---
Review the selected backend changes or provided diff in the OGXPay workspace.

Use the repository's existing conventions:
- Backend code is an ES-module Node.js/Express service under `backend/`.
- Authentication uses JWT middleware and bcrypt-based password or PIN hashes.
- JSON persistence is handled under `backend/src/db/` and data is stored in `backend/data/`.
- Existing smoke tests are shell scripts under `backend/tests/`.

Prioritize actionable findings over general commentary. Inspect nearby route registration, middleware, database helpers, and tests when needed to verify behavior. Check especially for:
- Authentication and authorization bypasses, token or credential leakage, unsafe user-controlled data, and missing validation.
- Incorrect status codes, response shapes, route paths, HTTP methods, ports, or frontend/backend contract mismatches.
- Data isolation errors where one user's records can be read or changed by another user.
- Persistence, concurrency, error-handling, numeric validation, and state-transition bugs.
- Regressions in existing behavior and important untested edge cases.

Return the review in this format:

## Findings

List findings first, ordered by severity: critical, high, medium, then low. For each finding include:
- Severity
- File and line reference
- The concrete problem and why it matters
- A concise remediation direction

Do not report stylistic preferences or speculative issues without a plausible failure path. If there are no findings, say so explicitly and state the main residual test gaps or risks.

## Open Questions

List only questions that block confidence in the review. Omit this section when there are none.

## Change Summary

Briefly summarize what the change does and the focused tests or checks that were reviewed.
