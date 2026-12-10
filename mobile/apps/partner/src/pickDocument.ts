// The document picker for partner onboarding: a PDF or a photo (certificate of incorporation, GST certificate).
import * as DocumentPicker from 'expo-document-picker';
import type { UploadFile } from '@fonzkart/api';

const MAX_BYTES = 5 * 1024 * 1024;

export async function pickDocument(): Promise<UploadFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0]!;
  if (asset.size && asset.size > MAX_BYTES) throw new Error('This file is over 5 MB. Choose a smaller PDF or photo.');
  return { uri: asset.uri, name: asset.name || 'document', type: asset.mimeType || 'application/octet-stream' };
}
