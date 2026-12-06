export type BackupStorageOption = 'DOWNLOAD' | 'HOSTINGER';
export type RestoreModeOption = 'FULL' | 'DATABASE_ONLY' | 'FILES_ONLY';

export interface BackupRecordDTO {
  id: string;
  filename: string;
  file_size_bytes: number;
  storage_type: string;
  storage_path: string;
  status: string;
  checksum_sha256: string;
  created_at: string;
}

/**
 * Normalizes a backup_records database row into a strict BackupRecordDTO.
 */
export function normalizeBackupRecord(raw: Record<string, any>): BackupRecordDTO {
  return {
    id: String(raw.id),
    filename: String(raw.filename ?? ''),
    file_size_bytes: Number(raw.file_size_bytes ?? 0),
    storage_type: String(raw.storage_type ?? 'HOSTINGER'),
    storage_path: String(raw.storage_path ?? ''),
    status: String(raw.status ?? ''),
    checksum_sha256: String(raw.checksum_sha256 ?? ''),
    created_at: String(raw.created_at ?? ''),
  };
}
