// Matches UNC / network share prefixes, including Windows mixed separators like /\host or \/host.
// A WSL distro's share is this machine's own, and where a project opened on Windows may live.
export function isNetworkSharePath(path: string): boolean {
  return /^[\\/]{2}/.test(path) && !/^[\\/]{2}(?:wsl\$|wsl\.localhost)(?:[\\/]|$)/i.test(path)
}
