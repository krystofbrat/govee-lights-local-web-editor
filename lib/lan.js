// Govee LAN API — https://app-h5.govee.com/user-manual/wlan-guide
// Devices must have "LAN Control" switched on in the Govee Home app.
import dgram from 'node:dgram';
import os from 'node:os';
import { EventEmitter } from 'node:events';

const MULTICAST = '239.255.255.250';
const SCAN_PORT = 4001;   // devices listen for scans here
const LISTEN_PORT = 4002; // devices answer here
const CMD_PORT = 4003;    // devices accept commands here

export class Lan extends EventEmitter {
  /** scanAlso(): light addresses to ask directly as well, for lights the scan doesn't reach (Settings → Lights) */
  constructor({ scanAlso = () => [] } = {}) {
    super();
    this.scanAlso = scanAlso;
    this.ready = false;
    this.error = null;
    this.byIp = new Map(); // ip -> deviceId, devStatus replies only carry the sender address
  }

  start() {
    return new Promise((resolve) => {
      const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      this.sock = sock;
      sock.on('message', (buf, rinfo) => this.onMessage(buf, rinfo));
      sock.on('error', (err) => {
        this.error = err.code === 'EADDRINUSE'
          ? `UDP port ${LISTEN_PORT} is busy (another Govee app/Homebridge running?)`
          : err.message;
        this.ready = false;
        resolve(false);
      });
      sock.bind(LISTEN_PORT, () => {
        try { sock.addMembership(MULTICAST); } catch {}
        try { sock.setBroadcast(true); } catch {}
        this.ready = true;
        this.error = null;
        resolve(true);
      });
    });
  }

  onMessage(buf, rinfo) {
    let msg;
    try { msg = JSON.parse(buf.toString()).msg; } catch { return; }
    if (!msg?.cmd) return;
    this.emit('traffic', { dir: 'in', ip: rinfo.address, cmd: msg.cmd, data: msg.data });
    // Anything on the network can send these, so only accept well-formed values
    if (msg.cmd === 'scan' && msg.data?.device) {
      const d = msg.data;
      const id = String(d.device).toUpperCase();
      if (!/^[0-9A-F:]{8,40}$/.test(id)) return;
      const ip = /^\d{1,3}(\.\d{1,3}){3}$/.test(d.ip) ? d.ip : rinfo.address;
      this.byIp.set(ip, id);
      this.emit('device', { id, ip, sku: /^[\w-]{1,20}$/.test(d.sku) ? d.sku : '' });
    } else if (msg.cmd === 'devStatus' && msg.data) {
      const id = this.byIp.get(rinfo.address);
      if (!id) return;
      const s = msg.data;
      const kelvin = Math.round(+s.colorTemInKelvin) || 0;
      const brightness = Math.round(+s.brightness);
      this.emit('status', id, {
        power: s.onOff === 1 || s.onOff === true,
        brightness: Number.isFinite(brightness) ? brightness : null,
        color: s.color && !kelvin ? hex(s.color) : null,
        kelvin: kelvin > 0 ? kelvin : null,
      });
    }
  }

  async scan() {
    if (!this.ready) return;
    const payload = Buffer.from(JSON.stringify({ msg: { cmd: 'scan', data: { account_topic: 'reserve' } } }));
    const { interfaces, broadcast, direct } = scanTargets(os.networkInterfaces(), this.scanAlso());
    this.emit('traffic', { dir: 'out', ip: MULTICAST, cmd: 'scan', data: { interfaces, broadcast, direct } });
    const send = (ip) => new Promise((r) => this.sock.send(payload, SCAN_PORT, ip, () => r()));
    // Multicast on every interface so it works with Ethernet + Wi-Fi or a VPN active
    for (const addr of interfaces.length ? interfaces : [null]) {
      try {
        if (addr) this.sock.setMulticastInterface(addr);
        await send(MULTICAST);
      } catch {}
    }
    // Many routers drop multicast, especially over Wi-Fi, so ask every device on each network too, and the
    // addresses given by hand. A light that hears more than one just answers more than once.
    for (const ip of [...broadcast, ...direct]) {
      try { await send(ip); } catch {}
    }
  }

  send(ip, cmd, data) {
    if (!this.ready) throw new Error(this.error || 'LAN not ready');
    this.emit('traffic', { dir: 'out', ip, cmd, data });
    const payload = Buffer.from(JSON.stringify({ msg: { cmd, data } }));
    return new Promise((resolve, reject) => {
      this.sock.send(payload, CMD_PORT, ip, (err) => (err ? reject(err) : resolve()));
    });
  }

  turn(ip, on) { return this.send(ip, 'turn', { value: on ? 1 : 0 }); }
  brightness(ip, value) { return this.send(ip, 'brightness', { value }); }
  color(ip, { r, g, b }, kelvin = 0) { return this.send(ip, 'colorwc', { color: { r, g, b }, colorTemInKelvin: kelvin }); }
  status(ip) { return this.send(ip, 'devStatus', {}).catch(() => {}); }
}

/**
 * Where a scan goes, from os.networkInterfaces(): multicast out of each IPv4 interface, the broadcast address of
 * each of their networks, and the light addresses given by hand.
 */
export function scanTargets(nets, direct = []) {
  const v4 = Object.values(nets).flat().filter((i) => i && i.family === 'IPv4' && !i.internal);
  return {
    interfaces: v4.map((i) => i.address),
    broadcast: [...new Set(v4.map((i) => broadcastAddress(i.address, i.netmask)).filter(Boolean))],
    direct: [...new Set(direct)],
  };
}

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const ipToInt = (s) => { const m = IPV4.exec(s ?? ''); return m && m.slice(1).every((x) => +x <= 255) ? m.slice(1).reduce((a, x) => a * 256 + +x, 0) : null; };

/** "192.168.0.23" on "255.255.255.0" → "192.168.0.255"; null on a network of one or two addresses (like a VPN's) */
export function broadcastAddress(address, netmask) {
  const ip = ipToInt(address), mask = ipToInt(netmask);
  if (ip == null || mask == null || mask >= 0xfffffffe) return null;
  const b = (ip | ~mask) >>> 0;
  return [24, 16, 8, 0].map((s) => (b >>> s) & 255).join('.');
}

/**
 * Light addresses typed by hand: "192.168.0.23, 192.168.0.24" or an array → { ips, bad }. ips are unique, in
 * order; bad are the entries that aren't an address a light could have (not loopback, 0.x or multicast).
 */
export function parseIpList(input) {
  const parts = (Array.isArray(input) ? input : String(input ?? '').split(/[\s,;]+/)).map((s) => String(s).trim()).filter(Boolean);
  const ips = [], bad = [];
  for (const p of parts) {
    const n = ipToInt(p), first = n == null ? 0 : n >>> 24;
    if (n == null || first === 0 || first === 127 || first >= 224) bad.push(p);
    else {
      const ip = [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.');
      if (!ips.includes(ip)) ips.push(ip);
    }
  }
  return { ips, bad };
}

const hex = ({ r, g, b }) => '#' + [r, g, b].map((v) => Math.min(255, Math.max(0, Math.round(+v) || 0)).toString(16).padStart(2, '0')).join('');
