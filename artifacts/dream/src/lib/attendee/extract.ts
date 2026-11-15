// Browser-only resume text extraction. The file never leaves this device; no OCR, no network.
export type ExtractResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'unsupported' | 'empty' | 'error'; message: string };

const MAX_CHARS = 30000;

function tidy(text: string): string {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_CHARS);
}

async function readPdf(file: Blob): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const loading = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await loading.promise;
  const lines: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let line = '';
    for (const it of content.items) {
      if (!('str' in it)) continue;
      if (line && !/\s$/.test(line) && it.str && !/^\s/.test(it.str)) line += ' ';
      line += it.str;
      if (it.hasEOL) {
        lines.push(line);
        line = '';
      }
    }
    if (line) lines.push(line);
    lines.push('');
    page.cleanup();
  }
  await loading.destroy();
  return lines.join('\n');
}

async function readDocx(file: Blob): Promise<string> {
  const mammoth = await import('mammoth');
  const out = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return out.value;
}

export async function extractResumeText(file: Blob, name: string): Promise<ExtractResult> {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const type = file.type;
  if (ext === 'doc' || type === 'application/msword') {
    return { ok: false, reason: 'unsupported', message: 'Older .doc files cannot be read in the browser. Save it as PDF or DOCX, or paste the text below.' };
  }
  try {
    let raw = '';
    if (ext === 'pdf' || type === 'application/pdf') raw = await readPdf(file);
    else if (ext === 'docx' || type.includes('wordprocessingml')) raw = await readDocx(file);
    else return { ok: false, reason: 'unsupported', message: 'Use a PDF or DOCX file, or paste the text below.' };
    const text = tidy(raw);
    if (text.replace(/\s/g, '').length < 40) {
      return { ok: false, reason: 'empty', message: 'We could not find readable text in this file. It may be a scanned image. Paste your resume or LinkedIn text below instead.' };
    }
    return { ok: true, text };
  } catch {
    return { ok: false, reason: 'error', message: 'This file could not be read. It may be protected or damaged. Paste your resume or LinkedIn text below instead.' };
  }
}
