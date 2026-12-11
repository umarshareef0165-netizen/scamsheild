// ScamShield — dataset loading (server-side only).
// Reads the hand-written seed dataset and held-out test set from data/.

import dataset from "../data/scam-dataset.json";
import testSet from "../data/test-set.json";

export interface DatasetMessage {
  id: string;
  label: "scam" | "legit";
  language: string;
  category: string;
  text: string;
}

export function loadDataset(): DatasetMessage[] {
  return (dataset as { messages: DatasetMessage[] }).messages;
}

export function loadTestSet(): DatasetMessage[] {
  return (testSet as { messages: DatasetMessage[] }).messages;
}

export function datasetCounts(): { scam: number; legit: number; total: number } {
  const msgs = loadDataset();
  const scam = msgs.filter((m) => m.label === "scam").length;
  return { scam, legit: msgs.length - scam, total: msgs.length };
}
