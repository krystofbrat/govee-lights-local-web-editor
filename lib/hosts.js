// Which names the server answers to, and whether a request comes from this computer. A website can point its
// own domain at this computer's address (DNS rebinding), but the browser still sends that domain in the Host
// header, so checking it blocks the trick.

/** The name in a Host header, lowercased, without port or trailing dot ("[::1]:8420" → "::1"); null if malformed */
export function hostname(host) {
  const m = String(host ?? '').trim().toLowerCase().match(/^(?:\[([0-9a-f:.]+)\]|([^:[\]\s]+))(?::\d+)?$/);
  return m ? (m[1] ?? m[2]).replace(/\.$/, '') : null;
}

/** LIGHTS_ALLOWED_HOSTS: "lights.example.com, mac.lan:8420" → ['lights.example.com', 'mac.lan'] */
export function parseHostList(list = '') {
  return String(list).split(',').map(hostname).filter(Boolean);
}

/**
 * me: this computer's name (os.hostname()). extra: exact names from LIGHTS_ALLOWED_HOSTS.
 * Raw IPs are fine: a rebinding site can't make the browser send an IP as the Host.
 */
export function hostAllowed(host, { me = '', extra = [] } = {}) {
  const name = hostname(host);
  if (!name) return false;
  const self = hostname(me)?.replace(/\.local$/, '');
  return name === 'localhost' || name.endsWith('.local') || name === self ||
    // Tailscale MagicDNS. Tailscale controls ts.net, so other sites can't point those names at this computer
    name.endsWith('.ts.net') ||
    /^[\d.]+$/.test(name) || name.includes(':') || extra.includes(name);
}

// ---------- where the `lights` command finds the server ----------

/**
 * LIGHTS_SERVER, for a server on another computer (like a Raspberry Pi at home): "lights.local",
 * "192.168.1.20:8420" or "http://lights.tail1234.ts.net:8420" → its base URL, on port 8420 unless it says
 * another. null when it's empty (the server is on this computer); throws if it isn't an address.
 */
export function serverUrl(value, port = 8420) {
  const s = String(value ?? '').trim();
  if (!s) return null;
  const m = s.match(/^(https?:\/\/)?(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::(\d{1,5}))?\/?$/i);
  const p = m?.[3] ? +m[3] : null;
  if (!m || p === 0 || p > 65535) throw new Error(`LIGHTS_SERVER must be the server's address, like lights.local or 192.168.1.20:8420 (not "${s}")`);
  const scheme = (m[1] || 'http://').toLowerCase();
  // https without a port is a proxy in front of the server (like `tailscale serve`), on 443
  const withPort = p ?? (scheme === 'https://' ? null : port);
  return `${scheme}${m[2].toLowerCase()}${withPort ? `:${withPort}` : ''}`;
}

// ---------- where a request comes from ----------

export const isLoopback = (addr = '') => addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';

/**
 * Made on this computer itself. A proxy running here (like `tailscale serve`) also connects from 127.0.0.1,
 * but adds a forwarding header, and what it passes on may come from anywhere.
 */
export function fromThisComputer(req) {
  const h = req.headers || {};
  return isLoopback(req.socket?.remoteAddress) && !h['x-forwarded-for'] && !h.forwarded && !h['x-real-ip'];
}
