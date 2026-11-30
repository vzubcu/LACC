// Exclusive writes with exact POSIX permission bits, independent of umask.
import fs from 'node:fs';

export function writeWithMode(file, bytes, mode) {
  if (!Number.isInteger(mode) || mode < 0 || mode > 0o777)
    throw Error('invalid file permission bits');
  const fd = fs.openSync(file, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, bytes);
      if (process.platform !== 'win32') fs.fchmodSync(fd, mode);
    } finally {
      fs.closeSync(fd);
    }
  } catch (error) {
    fs.unlinkSync(file);
    throw error;
  }
}
