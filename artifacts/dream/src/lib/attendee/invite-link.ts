/** Extract only the invite token; never navigate to a pasted external URL. */
export function invitePath(input: string): string | null {
  const value = input.trim();
  if (!value || value.length > 2048) return null;
  let token = value;
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    try {
      if (!/^https?:\/\//i.test(value) && !value.startsWith('/')) return null;
      if (value.startsWith('//')) return null;
      const url = new URL(value, 'https://invite.invalid');
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
      const match = url.pathname.match(/(?:^|\/)i\/([^/]+)\/?$/);
      if (!match) return null;
      token = decodeURIComponent(match[1]);
    } catch {
      return null;
    }
  }
  return /^[A-Za-z0-9_-]{1,512}$/.test(token) ? `/i/${encodeURIComponent(token)}` : null;
}
