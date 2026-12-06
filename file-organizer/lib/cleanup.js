import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import { DAY, listFiles } from './scanner.js';

export class Cleanup extends EventEmitter {
  // Результат через promise, тож фатальний збій - reject, а не 'error'.
  async find(dir, days) {
    const files = await listFiles(dir);
    const old = [];

    for (const file of files) {
      let stat;
      try {
        stat = await fs.stat(file);
      } catch (error) {
        this.emit('file-error', { file, error });
        continue;
      }

      const { size, mtime } = stat;
      const daysOld = (Date.now() - mtime.getTime()) / DAY;
      if (daysOld > days) {
        old.push({ file, size, mtime, daysOld });
        this.emit('file-found', old.at(-1));
      }
    }

    return old.sort((a, b) => b.daysOld - a.daysOld);
  }

  async remove(files, { signal } = {}) {
    let deleted = 0;
    let freed = 0;

    for (const [i, { file, size }] of files.entries()) {
      // unlink атомарний - зупинка між файлами безпечна.
      if (signal?.aborted) break;

      try {
        await fs.unlink(file);
      } catch (error) {
        this.emit('file-error', { file, error });
        continue;
      }

      deleted++;
      freed += size;
      this.emit('file-deleted', { file, current: i + 1, total: files.length });
    }

    this.emit('cleanup-complete', { deleted, freed, total: files.length, aborted: signal?.aborted ?? false });
  }
}
