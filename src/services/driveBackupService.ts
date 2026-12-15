import {
  DrawerCounts,
  DriveBackupFile,
  EncryptedBlob,
  INITIAL_COUNTS,
  TransactionEntry,
} from '../types/cash';
import { decryptJson, encryptJson } from './cryptoService';

export interface DriveBackupEnvelope {
  app: 'TakaVault';
  schemaVersion: 1;
  exportedAt: number;
  encrypted: EncryptedBlob;
}

export interface DecryptedBackupData {
  counts: DrawerCounts;
  transactions: TransactionEntry[];
  version: number;
  exportedAt: number;
}

export async function listDriveBackups(accessToken: string): Promise<DriveBackupFile[]> {
  const params = new URLSearchParams({
    q: "trashed = false and name contains 'takavault-backup'",
    fields: 'files(id, name, modifiedTime, size)',
    orderBy: 'modifiedTime desc',
    pageSize: '20',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    throw new Error('DRIVE_UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error(`Drive list failed (${res.status})`);
  }

  const json = (await res.json()) as { files?: DriveBackupFile[] };
  return json.files || [];
}

export async function createDriveBackupEnvelope(
  counts: DrawerCounts,
  transactions: TransactionEntry[],
  version: number,
  keyBase64: string
): Promise<DriveBackupEnvelope> {
  const exportedAt = Date.now();
  const encrypted = await encryptJson(
    {
      counts,
      transactions: transactions.slice(0, 500),
      version,
      exportedAt,
    },
    keyBase64
  );

  return {
    app: 'TakaVault',
    schemaVersion: 1,
    exportedAt,
    encrypted,
  };
}

export async function decryptDriveBackupEnvelope(
  envelope: DriveBackupEnvelope,
  keyBase64: string
): Promise<DecryptedBackupData> {
  const decoded = await decryptJson<DecryptedBackupData>(
    envelope.encrypted.ciphertext,
    envelope.encrypted.iv,
    keyBase64
  );
  return {
    counts: { ...INITIAL_COUNTS, ...decoded.counts },
    transactions: Array.isArray(decoded.transactions) ? decoded.transactions : [],
    version: typeof decoded.version === 'number' ? decoded.version : 1,
    exportedAt: decoded.exportedAt || envelope.exportedAt,
  };
}

export async function uploadEncryptedDriveBackup(
  accessToken: string,
  envelope: DriveBackupEnvelope
): Promise<DriveBackupFile> {
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}-${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const fileName = `takavault-backup-${stamp}.enc.json`;

  const metadata = {
    name: fileName,
    mimeType: 'application/json',
  };

  const boundary = 'takavault_multipart_boundary_9821';
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${JSON.stringify(envelope)}\r\n` +
    `--${boundary}--`;

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  if (res.status === 401) {
    throw new Error('DRIVE_UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error(`Drive upload failed (${res.status})`);
  }

  return (await res.json()) as DriveBackupFile;
}

export async function downloadDriveBackup(
  accessToken: string,
  fileId: string
): Promise<DriveBackupEnvelope> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (res.status === 401) {
    throw new Error('DRIVE_UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error(`Drive download failed (${res.status})`);
  }

  return (await res.json()) as DriveBackupEnvelope;
}

export async function deleteDriveBackup(
  accessToken: string,
  fileId: string
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (res.status === 401) {
    throw new Error('DRIVE_UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error(`Drive delete failed (${res.status})`);
  }
}
