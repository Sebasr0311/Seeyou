import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export class ExportUnavailableError extends Error {}

export async function shareDataExport(data: Record<string, unknown>, title: string): Promise<void> {
  const json = JSON.stringify(data, null, 2);
  const filename = `seeyou-export-${Date.now()}.json`;
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }
  if (!(await Sharing.isAvailableAsync())) throw new ExportUnavailableError();
  const file = new File(Paths.cache, filename);
  try {
    file.create();
    file.write(json);
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: title });
  } finally {
    // Exports contain sensitive data and should not remain in our cache.
    if (file.exists) file.delete();
  }
}
