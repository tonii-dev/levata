/** Quel che un cliente può mettere sul banco, in centesimi: la cifra tonda più vicina, poi le banconote. */
export function tagli(t: number): number[] {
  const tondo = (x: number) => Math.ceil(t / x) * x;
  const v = [...new Set([tondo(500), tondo(1000), 2000, 5000, 10000, tondo(5000), tondo(10000)])].filter((x) => x > t).sort((a, b) => a - b).slice(0, 3);
  return v.length ? v : [t + 5000, t + 10000];
}
