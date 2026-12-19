import { decodeText, type TextEncodingName } from "@energy-analyzer/core";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";

export interface PickedTextFile {
  name: string;
  text: string;
  encoding: TextEncodingName;
}

/** Wybór pliku CSV z telefonu. Zwraca null, gdy użytkownik anulował. */
export async function pickTextFile(): Promise<PickedTextFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["text/*", "application/csv", "application/vnd.ms-excel", "application/octet-stream"],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0]!;
  const buffer = await new File(asset.uri).arrayBuffer();
  return { name: asset.name, ...decodeText(new Uint8Array(buffer)) };
}
