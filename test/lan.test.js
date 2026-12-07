import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lan, broadcastAddress, scanTargets, parseIpList } from '../lib/lan.js';

test('the broadcast address of a network', () => {
  assert.equal(broadcastAddress('192.168.0.23', '255.255.255.0'), '192.168.0.255');
  assert.equal(broadcastAddress('10.1.2.3', '255.255.0.0'), '10.1.255.255');
  assert.equal(broadcastAddress('172.16.5.9', '255.255.252.0'), '172.16.7.255');
  // A network of one or two addresses (a VPN's) has none worth sending to
  assert.equal(broadcastAddress('100.101.102.103', '255.255.255.255'), null);
  assert.equal(broadcastAddress('10.0.0.1', '255.255.255.254'), null);
  assert.equal(broadcastAddress('nonsense', '255.255.255.0'), null);
  assert.equal(broadcastAddress('192.168.0.300', '255.255.255.0'), null);
});

test('a scan goes out of every network, to its broadcast address, and to the addresses given by hand', () => {
  const nets = {
    lo0: [{ family: 'IPv4', address: '127.0.0.1', netmask: '255.0.0.0', internal: true }],
    en0: [
      { family: 'IPv6', address: 'fe80::1', netmask: 'ffff:ffff:ffff:ffff::', internal: false },
      { family: 'IPv4', address: '192.168.0.10', netmask: '255.255.255.0', internal: false },
    ],
    en1: [{ family: 'IPv4', address: '192.168.0.11', netmask: '255.255.255.0', internal: false }], // same network
    utun4: [{ family: 'IPv4', address: '100.64.0.5', netmask: '255.255.255.255', internal: false }],
  };
  assert.deepEqual(scanTargets(nets, ['192.168.0.23', '192.168.0.23']), {
    interfaces: ['192.168.0.10', '192.168.0.11', '100.64.0.5'],
    broadcast: ['192.168.0.255'],
    direct: ['192.168.0.23'],
  });
  assert.deepEqual(scanTargets({}), { interfaces: [], broadcast: [], direct: [] });
});

test('light addresses typed by hand', () => {
  assert.deepEqual(parseIpList('192.168.0.23, 192.168.0.24 192.168.0.23'), { ips: ['192.168.0.23', '192.168.0.24'], bad: [] });
  assert.deepEqual(parseIpList(['10.0.0.5']), { ips: ['10.0.0.5'], bad: [] });
  assert.deepEqual(parseIpList('192.168.000.023'), { ips: ['192.168.0.23'], bad: [] });
  assert.deepEqual(parseIpList(''), { ips: [], bad: [] });
  assert.deepEqual(parseIpList([]), { ips: [], bad: [] });
  // Not an address, this computer itself, "nowhere", multicast/broadcast: no light has those
  for (const s of ['lamp', '192.168.0', '192.168.0.256', '127.0.0.1', '0.0.0.0', '239.255.255.250', '255.255.255.255']) {
    assert.deepEqual(parseIpList(s).bad, [s], s);
  }
});

test('a scan asks the broadcast addresses and the saved addresses as well as the multicast group', async () => {
  let saved = ['192.168.77.23'];
  const lan = new Lan({ scanAlso: () => saved });
  const sent = [];
  lan.sock = { send: (buf, port, ip, cb) => { sent.push(`${ip}:${port}`); cb(); }, setMulticastInterface() {} };
  lan.ready = true;
  const traffic = [];
  lan.on('traffic', (m) => traffic.push(m));
  await lan.scan();
  assert.ok(sent.includes('239.255.255.250:4001'), sent.join(' '));
  assert.ok(sent.includes('192.168.77.23:4001'), sent.join(' '));
  assert.deepEqual(traffic[0].data.direct, ['192.168.77.23']);
  // Removed from Settings: the next scan doesn't ask it any more
  saved = [];
  sent.length = 0;
  await lan.scan();
  assert.ok(!sent.includes('192.168.77.23:4001'));
  // A send that throws (the network just went away) doesn't stop the rest
  lan.sock.send = (buf, port, ip, cb) => { if (ip === '239.255.255.250') throw new Error('EHOSTUNREACH'); sent.push(ip); cb(); };
  saved = ['192.168.77.24'];
  await lan.scan();
  assert.ok(sent.includes('192.168.77.24'));
});
