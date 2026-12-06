import { EventEmitter } from 'node:events';
import { createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { listFiles } from './scanner.js';

const LARGE_FILE = 10 * 1024 * 1024;

const categories = {
  Documents: ['.pdf', '.docx', '.doc', '.txt', '.md', '.xlsx', '.pptx'],
  Images: ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.bmp'],
  Archives: ['.zip', '.rar', '.tar', '.gz', '.7z'],
  Code: ['.js', '.py', '.java', '.cpp', '.html', '.css', '.json'],
  Videos: ['.mp4', '.avi', '.mkv', '.mov', '.webm'],
  Other: [],
};

function getCategory(file) {
  const ext = path.extname(file).toLowerCase();
  return Object.keys(categories).find((c) => categories[c].includes(ext)) ?? 'Other';
}

async function uniquePath(dir, fileName) {
  const { name, ext } = path.parse(fileName);

  for (let i = 0; ; i++) {
    const candidate = path.join(dir, i ? `${name}(${i})${ext}` : fileName);

    try {
      await fs.access(candidate);
    } catch {
      return candidate;
    }
  }
}

// pipeline при збої чи abort робить destroy() усім стрімам; .pipe() лишив би write відкритим.
async function copyLarge(from, to, signal) {
  try {
    // Кожен pipeline додає слухача 'abort' на signal; 11+ паралельних -> MaxListenersExceededWarning.
    await pipeline(createReadStream(from), createWriteStream(to), { signal });
  } catch (error) {
    // Прибираємо обрізану копію; force - файл міг ще не створитися.
    await fs.rm(to, { force: true });
    throw error;
  }
}

export class Organizer extends EventEmitter {
  async organize(source, target, { signal } = {}) {
    let files;
    try {
      files = await listFiles(source);
      for (const category of Object.keys(categories)) {
        await fs.mkdir(path.join(target, category), { recursive: true });
      }
    } catch (error) {
      this.emit('error', error);
      return;
    }

    this.emit('organize-start', { source, target });
    for (const category of Object.keys(categories)) this.emit('folder-created', { category });

    const summary = Object.fromEntries(Object.keys(categories).map((c) => [c, 0]));
    let copied = 0;
    let totalSize = 0;

    for (const [i, file] of files.entries()) {
      // Поточний файл або докопіюється, або буде видалений.
      if (signal?.aborted) break;

      const category = getCategory(file);
      this.emit('copy-start', { file, category });

      let size;
      let targetPath;
      try {
        ({ size } = await fs.stat(file));
        targetPath = await uniquePath(path.join(target, category), path.basename(file));

        if (size >= LARGE_FILE) {
          await copyLarge(file, targetPath, signal);
        } else {
          await fs.copyFile(file, targetPath);
        }
      } catch (error) {
        if (error.name === 'AbortError') break;
        this.emit('copy-error', { file, error });
        continue;
      }

      summary[category]++;
      copied++;
      totalSize += size;
      this.emit('copy-complete', { file, targetPath, current: i + 1, total: files.length });
    }

    this.emit('organize-complete', {
      target,
      summary,
      copied,
      totalSize,
      total: files.length,
      aborted: signal?.aborted ?? false,
    });
  }
}
