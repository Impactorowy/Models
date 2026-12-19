import { decodeText } from "@energy-analyzer/core";
import * as DocumentPicker from "expo-document-picker";
import type { PickedTextFile } from "./pickTextFile";

export type { PickedTextFile } from "./pickTextFile";

/** Wersja przeglądarkowa: plik przychodzi jako obiekt File z przeglądarki. */
export async function pickTextFile(): Promise<PickedTextFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: [".csv", "text/*"], multiple: false });
  if (result.canceled) return null;
  const asset = result.assets[0]!;
  const buffer = asset.file ? await asset.file.arrayBuffer() : await (await fetch(asset.uri)).arrayBuffer();
  return { name: asset.name, ...decodeText(new Uint8Array(buffer)) };
}
