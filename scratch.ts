import { Vec3, norm, scale, len, dot, add, cross } from "./lib/engine/vec";
const VERTS: Vec3[] = [];
for (let i = 0; i < 8; i++) VERTS.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
function rot(v: Vec3, k: Vec3, ang: number): Vec3 {
  const c = Math.cos(ang), s = Math.sin(ang);
  const kv = cross(k, v); const kdv = dot(k, v);
  return add(add(scale(v, c), scale(kv, s)), scale(k, kdv * (1 - c)));
}
function nearest(v: Vec3): number {
  let best = 0, bd = -Infinity;
  for (let i = 0; i < 8; i++) { const d = dot(v, VERTS[i]); if (d > bd) { bd = d; best = i; } }
  return best;
}
const CENTERS = [0, 1, 2, 3];
function movePerm(c: number, dir: 1 | -1): number[] {
  const axis = norm(VERTS[c]); const ang = dir * 2 * Math.PI / 3;
  const opp = c ^ 7;
  const dst = [0,1,2,3,4,5,6,7];
  for (let j = 0; j < 8; j++) {
    if (j === c || j === opp) continue;
    dst[j] = nearest(rot(VERTS[j], axis, ang));
  }
  return dst;
}
const moves: number[][] = [];
for (const c of CENTERS) for (const d of [1,-1] as const) moves.push(movePerm(c, d));
function applyPerm(p:number[], dst:number[]){ const np=new Array(8); for(let i=0;i<8;i++) np[dst[i]]=p[i]; return np; }
const seen=new Set<string>(); const q:number[][]=[[0,1,2,3,4,5,6,7]]; seen.add("01234567");
let iter=0;
while(q.length && iter<100000){ const cur=q.shift()!; iter++; for(const dst of moves){ const np=applyPerm(cur,dst); const key=np.join(""); if(!seen.has(key)){seen.add(key);q.push(np);} } }
console.log("perm group size:", seen.size, "iters", iter);
console.log([...seen].slice(0,20).join(" "));
