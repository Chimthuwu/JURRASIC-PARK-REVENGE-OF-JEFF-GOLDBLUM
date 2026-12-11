// Rapier holds the static world: Jeff's movement, camera pull-in and bullet blocking.
import RAPIER from 'rapier';
import { colliders } from './world.js';
import { gatePush } from './fences.js';
import { T } from './tuning.js';

export async function createPhysics() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  for (const c of colliders) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(c.hx, c.h / 2, c.hz).setTranslation(c.x, c.h / 2, c.z));
  }
  const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(0.55, T.jeff.radius).setTranslation(T.jeff.start.x, 0.92, T.jeff.start.z));
  const controller = world.createCharacterController(0.02);
  world.step();
  return {
    place(x, z) { capsule.setTranslation({ x, y: 0.92, z }); world.step(); },
    move(from, dx, dz) {
      capsule.setTranslation({ x: from.x, y: 0.92, z: from.z });
      controller.computeColliderMovement(capsule, { x: dx, y: 0, z: dz });
      const m = controller.computedMovement();
      const to = { x: from.x + m.x, z: from.z + m.z };
      capsule.setTranslation({ x: to.x, y: 0.92, z: to.z });
      world.step();
      return to;
    },
    ray(from, direction, length) {
      const hit = world.castRay(new RAPIER.Ray(from, direction), length, true, undefined, undefined, capsule);
      return hit ? hit.timeOfImpact : null;
    },
    // Paddock grids stop bodies, not bullets; solid park structures still block shots.
    rayShot(from, direction, length) {
      let nearest = Infinity;
      const o=[from.x,from.y,from.z], d=[direction.x,direction.y,direction.z];
      for (const c of colliders) {
        if (c.kind === 'fence') continue;
        const lo=[c.x-c.hx,0,c.z-c.hz], hi=[c.x+c.hx,c.h,c.z+c.hz];
        let near=0, far=length;
        for (let i=0;i<3;i++) {
          if (Math.abs(d[i])<1e-8) { if(o[i]<lo[i]||o[i]>hi[i]) {far=-1;break;} continue; }
          let a=(lo[i]-o[i])/d[i], b=(hi[i]-o[i])/d[i];
          if(a>b) [a,b]=[b,a]; near=Math.max(near,a); far=Math.min(far,b);
          if(near>far) break;
        }
        if(far>=near && near>=0 && near<nearest) nearest=near;
      }
      return Number.isFinite(nearest) ? nearest : null;
    },
  };
}

// Circle-against-boxes push-out, for the dinosaurs and anything else that
// moves outside Rapier. Closed paddock gates are part of the same sweep.
export function pushOut(p, radius) {
  for (const c of colliders) {
    const dx = p.x - c.x, dz = p.z - c.z;
    const ox = c.hx + radius - Math.abs(dx), oz = c.hz + radius - Math.abs(dz);
    if (ox <= 0 || oz <= 0) continue;
    if (ox < oz) p.x += dx < 0 ? -ox : ox;
    else p.z += dz < 0 ? -oz : oz;
  }
  gatePush(p, radius);
}
