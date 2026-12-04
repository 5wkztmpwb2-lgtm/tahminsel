import type { BsdArchiveCoverageReport } from "./bsd-archive-coverage-report.js";

export interface BsdArchiveDataIntegritySummary {
  archivedRecordCount: number;
  finishedRecordCount: number;
  recordKeyMismatchCount: number;
  sourceIdentityMismatchCount: number;
  sourceEventIdMismatchCount: number;
  coverageShapeMismatchCount: number;
  coverageIdentityMismatchCount: number;
  sectionsShapeMismatchCount: number;
  sectionStatusShapeMismatchCount: number;
  presentSectionsShapeMismatchCount: number;
  eventsWithFailedSections: number;
  failedSectionCount: number;
  integrityIssueCount: number;
}

export interface BsdArchiveDatabaseReport {
  coverage: BsdArchiveCoverageReport;
  integrity: BsdArchiveDataIntegritySummary;
}
