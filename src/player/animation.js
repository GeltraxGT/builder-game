// Procedural player animation. Bob and limb swing only. No IK rig.
// This is stated plainly. The player mesh is a set of boxes. Legs and arms
// swing on a sine of the walk phase. The body bobs on the same phase.
// A punch swings the right arm forward on its own timer.

// Mutable pose written onto the mesh parts each frame. Parts are plain
// objects with rotation and position fields. Works with THREE groups and
// with the stub meshes used in node tests.
export function freshPose() {
  return {
    phase: 0,
    bob: 0,
    punchT: 0,
    punching: false,
  };
}

// Advance the walk phase from horizontal speed. Returns nothing. Mutates pose.
export function stepWalk(pose, speed, dt) {
  pose.phase += dt * speed * 1.6;
  pose.bob = Math.abs(Math.sin(pose.phase)) * 0.06 * Math.min(1, speed / 4);
}

// Start a punch swing. The swing lasts punchSec seconds.
export function startPunch(pose) {
  pose.punching = true;
  pose.punchT = 0;
}

// Advance the punch timer. Returns true while the swing is still running.
export function stepPunch(pose, dt, punchSec) {
  if (!pose.punching) return false;
  pose.punchT += dt;
  if (pose.punchT >= punchSec) {
    pose.punching = false;
    pose.punchT = 0;
    return false;
  }
  return true;
}

// Write the pose onto mesh parts. parts is { body, head, armL, armR, legL,
// legR }. Missing parts are skipped. moving is true while the player walks.
export function applyPose(parts, pose, moving) {
  if (!parts) return;
  const swing = moving ? Math.sin(pose.phase) * 0.55 : 0;
  if (parts.legL) parts.legL.rotation.x = swing;
  if (parts.legR) parts.legR.rotation.x = -swing;
  if (parts.armL) parts.armL.rotation.x = -swing * 0.8;
  if (parts.armR) {
    if (pose.punching) {
      const k = pose.punchT / 0.45;
      parts.armR.rotation.x = -1.9 * Math.sin(Math.min(1, k) * Math.PI);
    } else {
      parts.armR.rotation.x = swing * 0.8;
    }
  }
  if (parts.body) {
    // The bob is added to the built height, never written over it.
    // Writing the bob alone dropped the torso and the head to the
    // ground, which left two floating arms above two legs.
    if (parts.body.__baseY === undefined) parts.body.__baseY = parts.body.position.y;
    parts.body.position.y = parts.body.__baseY + pose.bob;
  }
  if (parts.head) {
    if (parts.head.__baseY === undefined) parts.head.__baseY = parts.head.position.y;
    parts.head.position.y = parts.head.__baseY + pose.bob;
  }
}
