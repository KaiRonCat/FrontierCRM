import { db } from "../src/firebase.js";
import { FieldPath } from "firebase-admin/firestore";

const SAMPLE_SIZE = 20;

type FieldInfo = {
  types: Set<string>;
};

type CollectionInfo = {
  path: string;
  fields: Map<string, FieldInfo>;
};

const results = new Map<string, CollectionInfo>();

function getType(value: unknown): string {
  if (value === null) return "null";

  if (Array.isArray(value)) {
    const types = [...new Set(value.map(getType))];
    return `array<${types.join("|") || "empty"}>`;
  }

  if (typeof value === "object") {
    const name = (value as object).constructor?.name;

    if (name === "Timestamp") return "Timestamp";
    if (name === "DocumentReference") return "DocumentReference";
    if (name === "GeoPoint") return "GeoPoint";
    if (name === "Bytes") return "Bytes";

    return "map";
  }

  return typeof value;
}

function addField(
  fields: Map<string, FieldInfo>,
  path: string,
  value: unknown
): void {
  const type = getType(value);
  const info = fields.get(path) ?? { types: new Set<string>() };

  info.types.add(type);
  fields.set(path, info);

  if (type === "map") {
    for (const [key, child] of Object.entries(
      value as Record<string, unknown>
    )) {
      addField(fields, `${path}.${key}`, child);
    }
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      if (getType(item) === "map") {
        for (const [key, child] of Object.entries(
          item as Record<string, unknown>
        )) {
          addField(fields, `${path}[].${key}`, child);
        }
      }
    }
  }
}

async function inspectCollection(
  collection: FirebaseFirestore.CollectionReference,
  path: string
): Promise<void> {
  if (results.has(path)) return;

  const info: CollectionInfo = {
    path,
    fields: new Map(),
  };

  results.set(path, info);

  console.log(`調査中: ${path}`);

  const snapshot = await collection
    .orderBy(FieldPath.documentId())
    .limit(SAMPLE_SIZE)
    .get();

  for (const document of snapshot.docs) {
    for (const [key, value] of Object.entries(document.data())) {
      addField(info.fields, key, value);
    }

    const subcollections = await document.ref.listCollections();

    for (const subcollection of subcollections) {
      await inspectCollection(
        subcollection,
        `${path}/{documentId}/${subcollection.id}`
      );
    }
  }

  console.log(`確認完了: ${path}`);
}

async function main(): Promise<void> {
  console.log("Firestoreの構成を調査します。");

  const collections = await db.listCollections();

  console.log(`コレクション数: ${collections.length}`);

  for (const collection of collections) {
    await inspectCollection(collection, collection.id);
  }

  const report = [...results.values()]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((collection) => ({
      collection: collection.path,
      fields: [...collection.fields.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, info]) => ({
          name,
          types: [...info.types].sort(),
        })),
    }));

  console.log("\n===== Firestore構成 =====");
  console.log(JSON.stringify(report, null, 2));
  console.log("\n調査完了");
}

main().catch((error) => {
  console.error("Firestore調査エラー:", error);
  process.exitCode = 1;
});