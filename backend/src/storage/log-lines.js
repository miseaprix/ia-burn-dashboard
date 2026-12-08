import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream';
import { createZstdDecompress } from 'node:zlib';

// Lines of a JSONL log. Codex compresses its older sessions to .jsonl.zst.
// Splits on \n only: readline also breaks on U+2028, which JSON strings may contain.
export async function* logLines(file) {
  const source = createReadStream(file);
  // Errors reach the reader through the destroyed output stream.
  const stream = file.endsWith('.zst') ? pipeline(source, createZstdDecompress(), () => {}) : source;
  stream.setEncoding('utf8');
  let tail = '';
  for await (const chunk of stream) {
    if (!chunk.includes('\n')) { tail += chunk; continue; }
    const lines = (tail + chunk).split('\n');
    tail = lines.pop();
    yield* lines;
  }
  if (tail) yield tail;
}
