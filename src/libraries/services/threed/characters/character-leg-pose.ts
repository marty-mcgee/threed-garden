import { Bone, Matrix4, Quaternion, Vector3 } from 'three';

function legJointName(bone: Bone) {
  return bone.name.split(/[:|]/).at(-1)!.replace(/^mixamorig\d*/i, '').replace(/[^a-z]/gi, '').toLowerCase();
}

function hasRigidJointScale(bone: Bone) {
  const { x, y, z } = bone.scale;
  return x > 0 && Math.abs(x - y) < x * 1e-5 && Math.abs(x - z) < x * 1e-5;
}

/** Temporarily plant a posed ankle. Restore before the mixer evaluates the next authored pose. */
export function createCharacterLegPose(ankle: Bone) {
  const kneeJoint = ankle.parent as Bone | null;
  const hipJoint = kneeJoint?.parent as Bone | null;
  const rigParent = hipJoint?.parent;
  if (!kneeJoint?.isBone || !hipJoint?.isBone || !rigParent) return null;
  const knee: Bone = kneeJoint, hip: Bone = hipJoint, parent = rigParent;
  const names = [ankle, knee, hip].map(legJointName);
  if (names.some(name => /twist|roll|target|ctrl|helper|ik|pole/.test(name))
    || !/^(left|right|l|r)?(foot|ankle)(left|right|l|r)?$/.test(names[0])
    || !/^(left|right|l|r)?(calf|shin|leg|lowerleg)(left|right|l|r)?$/.test(names[1])
    || !/^(left|right|l|r)?(thigh|upleg|upperleg)(left|right|l|r)?$/.test(names[2])) return null;
  const toe = ankle.children.find(child => (child as Bone).isBone && /toe|ball/.test(legJointName(child as Bone)));

  const inverseParent = new Matrix4();
  const hipPoint = new Vector3(), kneePoint = new Vector3(), anklePoint = new Vector3();
  const upper = new Vector3(), lower = new Vector3(), oldAxis = new Vector3(), aim = new Vector3();
  const target = new Vector3(), pole = new Vector3(), previousPole = new Vector3(), nextKnee = new Vector3();
  const swing = new Quaternion(), inverseHip = new Quaternion(), shinRotation = new Quaternion();
  const authoredAnkleRotation = new Quaternion();
  const hipPose = new Quaternion(), kneePose = new Quaternion(), anklePose = new Quaternion();
  let planted = false;

  function restore() {
    if (!planted) return;
    hip.quaternion.copy(hipPose);
    knee.quaternion.copy(kneePose);
    ankle.quaternion.copy(anklePose);
    hip.updateWorldMatrix(true, true);
    planted = false;
  }

  function plant(targetWorld: Vector3) {
    restore();
    // A non-uniform upper or lower bone scale shears the rotating chain. An
    // arbitrarily scaled ancestor is fine because it is outside the solve.
    if (!Number.isFinite(targetWorld.lengthSq()) || !hasRigidJointScale(hip) || !hasRigidJointScale(knee)) return false;
    // Solve inside the rig's parent frame. Imported/world scales, rotations and
    // animated translations are already present in the measured joint positions.
    ankle.updateWorldMatrix(true, false);
    if (parent.matrixWorld.determinant() === 0) return false;
    inverseParent.copy(parent.matrixWorld).invert();
    hipPoint.setFromMatrixPosition(hip.matrixWorld).applyMatrix4(inverseParent);
    kneePoint.setFromMatrixPosition(knee.matrixWorld).applyMatrix4(inverseParent);
    anklePoint.setFromMatrixPosition(ankle.matrixWorld).applyMatrix4(inverseParent);
    target.copy(targetWorld).applyMatrix4(inverseParent);
    upper.subVectors(kneePoint, hipPoint);
    lower.subVectors(anklePoint, kneePoint);
    oldAxis.subVectors(anklePoint, hipPoint);
    aim.subVectors(target, hipPoint);
    const thighLength = upper.length(), shinLength = lower.length(), distance = aim.length();
    const tolerance = (thighLength + shinLength) * 1e-6;
    if (!thighLength || !shinLength || distance <= tolerance || oldAxis.length() <= tolerance
      || distance > thighLength + shinLength + tolerance || distance < Math.abs(thighLength - shinLength) - tolerance) return false;
    if (target.distanceToSquared(anklePoint) <= tolerance * tolerance) return true;
    aim.normalize();
    oldAxis.normalize();

    // Carry the animated knee bend plane onto the new hip-to-ankle axis. On a
    // fully straight pose prefer the last known bend or the authored toe direction.
    pole.copy(upper).addScaledVector(oldAxis, -upper.dot(oldAxis));
    if (pole.length() <= tolerance) {
      pole.copy(previousPole);
      if (!pole.lengthSq() && toe) {
        toe.updateWorldMatrix(true, false);
        pole.setFromMatrixPosition(toe.matrixWorld).applyMatrix4(inverseParent).sub(anklePoint);
      }
      pole.addScaledVector(oldAxis, -pole.dot(oldAxis));
      if (pole.lengthSq() < 1e-12) return false;
    }
    previousPole.copy(pole.normalize());
    pole.applyQuaternion(swing.setFromUnitVectors(oldAxis, aim));
    const along = (distance * distance + thighLength * thighLength - shinLength * shinLength) / (2 * distance);
    const bend = Math.sqrt(Math.max(0, thighLength * thighLength - along * along));
    nextKnee.copy(hipPoint).addScaledVector(aim, along).addScaledVector(pole, bend);

    hipPose.copy(hip.quaternion);
    kneePose.copy(knee.quaternion);
    anklePose.copy(ankle.quaternion);
    authoredAnkleRotation.copy(hipPose).multiply(kneePose).multiply(anklePose);
    swing.setFromUnitVectors(upper.normalize(), aim.subVectors(nextKnee, hipPoint).normalize());
    hip.quaternion.premultiply(swing);
    lower.normalize().applyQuaternion(swing);
    shinRotation.copy(hip.quaternion).multiply(kneePose);
    swing.setFromUnitVectors(lower, aim.subVectors(target, nextKnee).normalize());
    shinRotation.premultiply(swing);
    knee.quaternion.copy(inverseHip.copy(hip.quaternion).invert()).multiply(shinRotation);
    ankle.quaternion.copy(shinRotation.invert()).multiply(authoredAnkleRotation);
    hip.updateWorldMatrix(true, true);
    planted = true;
    return true;
  }
  return { plant, restore };
}
