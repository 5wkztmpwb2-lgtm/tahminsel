# Maçkolik Data Access: Permission and Compliance Gate

Status: **blocked pending written authorization or a clearly applicable licensed access route**.

This document is an engineering control, not a legal opinion. It records the current decision for Tahminsel: do not build or run an automated Maçkolik collector unless the permitted access method, scope, retention, and downstream use have been confirmed in writing or by counsel.

## Why this gate exists

The publicly available Maçkolik user agreement restricts unauthorized access and copying of platform content, disproportionate load, and interference with platform systems. It also reserves the right to restrict access or terminate membership in stated circumstances.

Turkish law may create additional exposure depending on the facts:
- FSEK Additional Article 8 protects a database maker's substantial investment against extraction or reuse of all or a substantial part of a database, subject to statutory exceptions.
- TCK Articles 243-244 may become relevant where conduct amounts to unlawful system access, continued access, interference, or data alteration. A normal public page request is not automatically the same as the statutory offence; the method and facts matter.
- TTK unfair-competition provisions may be relevant in qualifying commercial circumstances.
- If identifiable player or other natural-person data is processed, KVKK duties and a lawful processing condition must be assessed. Public availability alone is not a blanket permission.

## Hard engineering rules

1. No login/session reuse, credential sharing, hidden/private endpoint probing, reverse engineering of access controls, CAPTCHA solving, proxy rotation, IP-ban evasion, rate-limit evasion, or collection after an access-denied/cease-and-desist signal.
2. No automated collection from Maçkolik while this gate is blocked.
3. Do not copy or mirror Maçkolik match pages, commentary, editorial text, images, or a substantial part of its historical database.
4. Do not treat a paid consumer subscription or an ordinary website account as an API/data-reuse licence.
5. Keep Maçkolik as a disabled provider option until permission evidence is recorded and reviewed.
6. Never use BSD API quota as a fallback. Existing project restriction remains in force.
7. The analysis engine must continue to work with independently licensed/open/official sources and must mark unavailable metrics as unavailable rather than infer them.

## Evidence required to open the gate

Record and review:
- The contracting/licensing entity and written permission or licence reference.
- Explicit permission for automated access and the exact API/feed or access method.
- Permitted fields (fixtures, results, event stats, half-time splits, historical depth).
- Rate limits, concurrency, caching, retention, and deletion rules.
- Whether derived statistics, internal model training, and personal single-user display are permitted.
- Whether redistribution, public display, or commercial use is prohibited (default: do not redistribute).
- Data provenance and schema/version documentation for every metric.
- KVKK role, lawful processing condition, privacy notice, retention, and security assessment if personal data is involved.

## Safe implementation path while blocked

- Keep the existing provider-neutral stat normalization contract.
- Add and validate independently licensed or official sources one at a time.
- Prefer a provider's documented API, licensed feed, or official match reports with terms that permit the intended use.
- Preserve source, fetched-at time, definition ID, period, completeness, and verification evidence for each observation.
- Reject unverified field mappings and inconsistent totals. Do not fabricate first-half values from full-time totals.
- Keep the app's user-facing analysis honest: show source and coverage; suppress a market/metric when evidence is insufficient.

## Current decision

Maçkolik automated ingestion: **OFF**.
Maçkolik manual review of publicly viewable information: only within applicable terms and without bulk copying.
Provider-neutral adapter and alternative-source work: **PROCEED**.
BSD quota: **DO NOT USE**.

This gate can be changed only after the permission evidence above is reviewed.