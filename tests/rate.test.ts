import assert from "node:assert/strict";
import { test } from "node:test";
import { allow, clientIp, clientKey, MAX_CLIENTS } from "../src/lib/rate.ts";

const ip = (a: string) => clientIp(new Headers({ "cf-connecting-ip": a }));

test("limits: an IPv6 client counts by its /64, so a /64's addresses share one limit", () => {
  let allowed = 0;
  for (let i = 0; i < 4000; i++) if (allow(`brief-t1:${ip(`2001:db8:1:2:${i.toString(16)}::1`)}`, 12, 600_000)) allowed++;
  assert.equal(allowed, 12);
  assert.ok(allow(`brief-t1:${ip("2001:db8:1:3::1")}`, 12, 600_000), "the next /64 is someone else");
});

test("limits: a refused client stays refused however many other clients come by", () => {
  for (let i = 0; i < 12; i++) allow("victim-t2", 12, 600_000);
  assert.equal(allow("victim-t2", 12, 600_000), false);
  for (let i = 0; i < 1100; i++) allow(`other-t2-${i}`, 12, 600_000);
  assert.equal(allow("victim-t2", 12, 600_000), false, "no reset at 5,000 keys");
  for (let i = 0; i < MAX_CLIENTS + 10; i++) allow(`flood-t2-${i}`, 12, 600_000);
  for (let i = 0; i < 12; i++) allow("victim-t2", 12, 600_000);
  assert.equal(allow("victim-t2", 12, 600_000), false, "a client seen recently is the last to be dropped");
});

test("client keys: IPv4 as it is, IPv6 cut to its /64, anything else kept apart", () => {
  assert.equal(clientKey("203.0.113.9"), "203.0.113.9");
  assert.equal(clientKey("::ffff:203.0.113.9"), "203.0.113.9");
  assert.equal(clientKey("2001:db8:1:2:a:b:c:d"), "2001:db8:1:2::/64");
  assert.equal(clientKey("2001:0db8:0001:0002::1"), "2001:db8:1:2::/64");
  assert.equal(clientKey("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(clientKey("::1"), "0:0:0:0::/64");
  assert.equal(clientKey("[2001:db8:1:2::5]"), "2001:db8:1:2::/64");
  for (const bad of ["", "unknown", "2001:db8:::1", "1:2:3:4:5:6:7:8:9", "g::1"]) assert.equal(clientKey(bad), null, bad);
  assert.equal(ip("2001:db8:1:2:ffff::"), ip("2001:db8:1:2::1"));
  assert.equal(clientIp(new Headers({ "x-forwarded-for": "198.51.100.7, 10.0.0.1" })), "198.51.100.7");
  assert.equal(clientIp(new Headers()), "unknown");
});
