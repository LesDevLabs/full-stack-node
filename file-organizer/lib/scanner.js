import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';

export const DAY = 24 * 60 * 60 * 1000;

export async function listFiles(dir) {
  const entries = await fs.readdir(dir, { recursive: true, withFileTypes: true });
  return entries.filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
}
// data, end, error, close, open, ready, pause, resume, readable.
// 'file-error' - збій одного файлу, задача йде далі; не 'error', бо 'error' без слухача валить процес.
// 'error' - фатальний збій, задача зупинена. Метод не reject-ить: результат і помилка приходять лише подіями.
export class Scanner extends EventEmitter {
  async scan(dir) {
    let files;
    try {
      files = await listFiles(dir);
    } catch (error) {
      // Без слухача emit кине error сюди ж -> unhandledRejection -> exit code 1.
      this.emit('error', error);
      return;
    }
    this.emit('scan-start', { dir });

    const stats = { count: 0, size: 0, byType: new Map(), last7: 0, last30: 0, older90: 0 };
    const found = [];

    for (const [i, file] of files.entries()) {
      let stat;
      try {
        stat = await fs.stat(file);
      } catch (error) {
        this.emit('file-error', { file, error });
        continue;
      }

      const { size, mtime } = stat;
      const days = (Date.now() - mtime.getTime()) / DAY;
      const ext = path.extname(file).toLowerCase() || '(no ext)';
      const type = stats.byType.get(ext) ?? { count: 0, size: 0 };

      stats.byType.set(ext, { count: type.count + 1, size: type.size + size });
      stats.count++;
      stats.size += size;

      if (days <= 7) stats.last7++;
      if (days <= 30) stats.last30++;
      if (days > 90) stats.older90++;

      found.push({ file, size, days });
      // emit синхронний і throw слухача вилетить звідси, тому він поза try.
      this.emit('file-found', { file, size, current: i + 1, total: files.length });
    }

    stats.largest = found.toSorted((a, b) => b.size - a.size).slice(0, 3);
    stats.oldest = found.toSorted((a, b) => b.days - a.days)[0];

    this.emit('scan-complete', stats);
  }
}
