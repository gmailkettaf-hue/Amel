// Test-only ULID implementation. Production builds resolve the real "ulid" package.
const ENCODING = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
type PRNG = () => number;

export function ulid(seedTime = Date.now(), prng: PRNG = Math.random): string {
  let timestamp = Math.max(0, Math.floor(seedTime));
  if (timestamp > 281474976710655) {
    throw new Error("ULID timestamp exceeds the 48-bit range.");
  }

  let timePart = "";
  for (let index = 0; index < 10; index += 1) {
    timePart = ENCODING[timestamp % 32] + timePart;
    timestamp = Math.floor(timestamp / 32);
  }

  let randomPart = "";
  for (let index = 0; index < 16; index += 1) {
    const value = Math.min(31, Math.max(0, Math.floor(prng() * 32)));
    randomPart += ENCODING[value];
  }

  return timePart + randomPart;
}
