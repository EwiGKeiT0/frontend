import { promises as fs } from 'fs';
import path from 'path';

const ROOT_DIR = path.resolve(process.cwd(), 'public', 'kernel');
const OUTPUT_FILE = path.resolve(process.cwd(), 'public', 'kernel_tree.json');
const IGNORED_NAMES = new Set(['.git', '.gitignore', '.DS_Store']);

/**
 * Convert Windows backslashes to POSIX style for consistent URLs.
 */
const toPosixPath = (inputPath) => inputPath.replace(/\\/g, '/');

const buildTree = async (dir, relativeBase = '') => {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const children = [];

  for (const entry of entries) {
    if (IGNORED_NAMES.has(entry.name)) {
      continue;
    }

    const entryAbsolutePath = path.join(dir, entry.name);
    const relativePath = relativeBase ? `${relativeBase}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      const subtree = await buildTree(entryAbsolutePath, relativePath);
      children.push({
        name: entry.name,
        type: 'directory',
        path: toPosixPath(relativePath),
        children: subtree,
      });
    } else if (entry.isFile()) {
      children.push({
        name: entry.name,
        type: 'file',
        path: toPosixPath(relativePath),
      });
    }
  }

  children.sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === 'directory' ? -1 : 1;
    }
    return a.name.localeCompare(b.name, 'en');
  });

  return children;
};

const main = async () => {
  try {
    await fs.access(ROOT_DIR);
  } catch (error) {
    console.error(`Kernel directory not found at: ${ROOT_DIR}`);
    process.exit(1);
  }

  console.time('Kernel tree generated in');
  const tree = await buildTree(ROOT_DIR);
  await fs.writeFile(OUTPUT_FILE, JSON.stringify({ root: 'kernel', children: tree }, null, 2), 'utf-8');
  console.timeEnd('Kernel tree generated in');
  console.log(`Tree saved to ${OUTPUT_FILE}`);
};

main().catch((error) => {
  console.error('Failed to generate kernel tree:', error);
  process.exit(1);
});
