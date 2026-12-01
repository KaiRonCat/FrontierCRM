
import { db } from '../src/firebase.js';

function getFieldType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';

  if (
    typeof value === 'object' &&
    value !== null &&
    value.constructor?.name === 'Timestamp'
  ) {
    return 'timestamp';
  }

  if (typeof value === 'object' && value !== null) {
    return value.constructor?.name ?? 'object';
  }

  return typeof value;
}

async function main(): Promise<void> {
  const usersSnapshot = await db.collection('users').get();

  console.log('===== users =====');
  console.log(`ドキュメント数: ${usersSnapshot.size}`);

  for (const doc of usersSnapshot.docs) {
    const data = doc.data();

    console.log('\n------------------------------');
    console.log(`Document ID: ${doc.id}`);

    for (const [field, value] of Object.entries(data)) {
      console.log(`  ${field}: ${getFieldType(value)}`);
    }
  }
}

main().catch((error) => {
  console.error('確認処理に失敗しました:', error);
  process.exitCode = 1;
});
