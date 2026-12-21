import type { Env } from '../_lib/env';
import { json } from '../_lib/http';
import { audit, commit, getDoc, isConflict, queryDocs, setDoc, wCreate, wUpsert, type Write } from '../_lib/firestore';
import { buildChain, extractRecords, loadAiConfig } from '../_lib/vision';
import { isUncertain, makeStudentId, normaliseName, type Extracted } from '../../shared/validate';
import { resolveCategory, SEED_CATEGORIES } from '../../shared/categories';
import { isDate, todayIST } from '../../shared/periods';
import type { RecordDoc } from '../../shared/types';

const MAX_FILES = 10, MAX_BYTES = 8 * 1024 * 1024;
const MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Photos are processed in memory only. They are never written anywhere; only the extracted JSON is saved. */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let form: FormData;
  try { form = await request.formData(); } catch { return json({ error: 'The upload could not be read. Try again.' }, 400); }
  const files = form.getAll('images').filter((f): f is File => typeof f !== 'string');
  const caughtDate = String(form.get('caughtDate') ?? '');
  const uploadKey = String(form.get('uploadKey') ?? '');

  if (!/^[0-9a-f-]{36}$/i.test(uploadKey)) return json({ error: 'Invalid upload. Reload the page and try again.' }, 400);
  if (!isDate(caughtDate) || caughtDate > todayIST()) return json({ error: 'Choose a valid date that is not in the future.' }, 400);
  if (files.length < 1 || files.length > MAX_FILES) return json({ error: `Add between 1 and ${MAX_FILES} photos.` }, 400);
  for (const f of files) {
    if (!MIMES.has(f.type)) return json({ error: `"${f.name}" is not a supported image. Use JPG, PNG or HEIC.` }, 415);
    if (f.size > MAX_BYTES) return json({ error: `"${f.name}" is larger than 8 MB.` }, 413);
  }

  const batchId = uploadKey, uploadedAt = new Date().toISOString();
  try {
    // Claiming the batch id first makes a double-tap or retry harmless: the second request gets 409 and no AI call is made.
    await commit(env, [wCreate(env, `uploadBatches/${batchId}`, {
      batchId, uploadedAt, caughtDate, imageCount: files.length, extractedCount: 0, uncertainCount: 0, duplicateCount: 0, failedImages: 0, processingStatus: 'processing', error: null,
    })]);
  } catch (e) {
    if (isConflict(e)) return json({ error: 'This upload was already submitted.' }, 409);
    return json({ error: 'The database is unavailable. Nothing was processed. Try again.' }, 503);
  }

  const failMsgs: string[] = [];
  const extracted: { img: number; e: Extracted }[] = [];
  try {
    const stored = ((JSON.parse(String((await getDoc(env, 'system/reasons'))?.list ?? '[]')) as string[]) ?? []);
    const known = [...new Set([...SEED_CATEGORIES, ...stored])]; // the four standard categories always exist
    const newCategories = new Set<string>();
    const cfg = await loadAiConfig(env), chain = await buildChain(env, cfg), usedModels = new Set<string>();
    const buffers = await Promise.all(files.map(async (f) => ({ mime: f.type, base64: toBase64(await f.arrayBuffer()) })));
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(3, files.length) }, async () => {
      while (next < files.length) {
        const i = next++;
        try { const out = await extractRecords(env, buffers[i], known, chain, cfg.privacyStrict); usedModels.add(out.usedModel); out.records.forEach((e) => extracted.push({ img: i, e })); }
        catch (err) { failMsgs.push(`Photo ${i + 1}: ${err instanceof Error ? err.message : 'could not be read.'}`); }
      }
    }));

    // Build records, then flag same-student same-day repeats (against the database and within this upload).
    const existing = new Set((await queryDocs(env, 'records', { filters: [{ field: 'caughtDate', op: 'EQUAL', value: caughtDate }], select: ['studentId', 'reason'] })).map((r) => `${r.studentId}|${r.reason ?? ''}`));
    const seen = new Set<string>(), records: RecordDoc[] = [];
    for (const { e } of extracted) {
      const identified = !!e.studentName && !!e.class;
      const studentId = identified ? await makeStudentId(e.studentName!, e.class!, e.section) : null;
      const cat = resolveCategory(e.reason, e.originalReason, known);
      if (cat.isNew && cat.category) { newCategories.add(cat.category); known.push(cat.category); } // later rows in this upload reuse it
      // Duplicate = same student, same day, same category. Two different violations on one day are both kept unflagged.
      const dupKey = `${studentId}|${cat.category ?? ''}`;
      const dup = !!studentId && (existing.has(dupKey) || seen.has(dupKey));
      if (studentId) seen.add(dupKey);
      records.push({
        recordId: crypto.randomUUID(), studentId, studentName: e.studentName, class: e.class, section: e.section,
        reason: cat.category, originalReason: e.originalReason, caughtDate, createdAt: uploadedAt, batchId,
        confidence: e.confidence, duplicateStatus: dup ? 'possible_duplicate' : 'none', uncertain: isUncertain(e) || !identified,
      });
    }

    const writes: Write[] = records.map((r) => wCreate(env, `records/${r.recordId}`, r as unknown as Record<string, string | number | boolean | null>));
    const perStudent = new Map<string, { r: RecordDoc; n: number }>();
    for (const r of records) if (r.studentId) perStudent.set(r.studentId, { r: perStudent.get(r.studentId)?.r ?? r, n: (perStudent.get(r.studentId)?.n ?? 0) + 1 }); // keep the first spelling seen
    for (const [id, { r, n }] of perStudent) {
      const cur = await getDoc(env, `students/${id}`);
      const first = cur ? String(cur.firstRecordedAt) : caughtDate, last = cur && String(cur.lastRecordedAt) > caughtDate ? String(cur.lastRecordedAt) : caughtDate;
      writes.push(wUpsert(env, `students/${id}`, {
        studentId: id, name: String(cur?.name ?? r.studentName), normalisedName: normaliseName(r.studentName!), class: r.class!, section: r.section,
        firstRecordedAt: first < caughtDate ? first : caughtDate, lastRecordedAt: last,
      }, { totalRecordedIncidents: n }));
    }
    const newReasons = [...new Set([...known, ...records.map((r) => r.reason).filter((x): x is string => !!x)])].filter((x) => !SEED_CATEGORIES.includes(x)).slice(0, 200);
    writes.push(wUpsert(env, 'system/reasons', { list: JSON.stringify(newReasons) }));

    const status = failMsgs.length === files.length ? 'failed' : failMsgs.length ? 'partial' : 'completed';
    const summary = { extractedCount: records.length, uncertainCount: records.filter((r) => r.uncertain).length, duplicateCount: records.filter((r) => r.duplicateStatus === 'possible_duplicate').length, failedImages: failMsgs.length };
    writes.push(wUpsert(env, `uploadBatches/${batchId}`, { ...summary, processingStatus: status, aiModel: [...usedModels].join(', ').slice(0, 200) || null, error: failMsgs.join(' | ').slice(0, 900) || null }));
    await commit(env, writes);
    await audit(env, 'upload', `${batchId} ${status} ${records.length} records`);
    return json({ batchId, status, ...summary, errors: failMsgs, records, newCategories: [...newCategories] });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Saving failed.';
    try { await setDoc(env, `uploadBatches/${batchId}`, { processingStatus: 'failed', error: message.slice(0, 300) }); } catch { /* best effort */ }
    // Return what was read so nothing is lost; the user can retake the photo and upload again.
    return json({ error: 'The records could not be saved. Upload the photo again.', detail: message, unsaved: extracted.map((x) => x.e) }, 502);
  }
};
