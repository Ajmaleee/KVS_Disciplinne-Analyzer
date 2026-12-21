export interface RecordDoc {
  recordId: string;
  studentId: string | null;
  studentName: string | null;
  class: string | null;
  section: string | null;
  reason: string | null;
  originalReason: string | null;
  caughtDate: string; // YYYY-MM-DD, school timezone
  createdAt: string;
  batchId: string;
  confidence: number;
  duplicateStatus: 'none' | 'possible_duplicate';
  uncertain: boolean;
}
export interface StudentDoc {
  studentId: string; name: string; normalisedName: string; class: string; section: string | null;
  firstRecordedAt: string; lastRecordedAt: string; totalRecordedIncidents: number;
}
export interface BatchDoc {
  batchId: string; uploadedAt: string; caughtDate: string; imageCount: number; extractedCount: number;
  uncertainCount: number; duplicateCount: number; failedImages: number; aiModel?: string | null;
  processingStatus: 'pending' | 'processing' | 'completed' | 'partial' | 'failed'; error: string | null;
}
export interface Settings {
  schoolName: string; principalEmail: string; timezone: string;
  autoReportEnabled: boolean; reportWeekday: number; reportHour: number; reportMinute: number;
  includeStudentNames: boolean; attachPdf: boolean; showDefaulterOfWeek: boolean;
}
export const DEFAULT_SETTINGS: Settings = {
  schoolName: 'Kendriya Vidyalaya', principalEmail: '', timezone: 'Asia/Kolkata',
  autoReportEnabled: true, reportWeekday: 1, reportHour: 7, reportMinute: 30,
  includeStudentNames: true, attachPdf: true, showDefaulterOfWeek: true,
};
export interface ReportLogDoc {
  id: string; kind: 'scheduled' | 'manual' | 'test'; from: string; to: string; recipient: string;
  status: 'sending' | 'sent' | 'failed'; messageId: string | null; error: string | null;
  generatedAt: string; attempts: number;
}
