import * as THREE from 'three';
// @ts-expect-error Native offline validation requires an explicit extension.
import { resolveThreeDModelMaterialTarget } from './model-material-inventory-core.ts';
import type { ThreeDModelMaterialChannel, ThreeDModelMaterialOverrideAssignment } from './model-material-override-core';
// @ts-expect-error Native offline validation requires an explicit extension.
import { THREED_MODEL_MATERIAL_TEXTURE_PROPERTIES as THREED_MODEL_TEXTURE_PROPERTIES } from './model-material-override-core.ts';

type TextureProperty = (typeof THREED_MODEL_TEXTURE_PROPERTIES)[ThreeDModelMaterialChannel];
type TexturedMaterial = THREE.Material & Partial<Record<TextureProperty, THREE.Texture | null>>;

/** Share decoded pixels, but keep UV/sampler/color-space state local to each binding. */
export function bindThreeDModelMaterialTexture(
  material: THREE.Material, image: THREE.Texture, channel: ThreeDModelMaterialChannel, modelType: string,
): THREE.Texture {
  const property = THREED_MODEL_TEXTURE_PROPERTIES[channel];
  if (!(property in material)) throw new Error(`This material does not support ${channel} textures`);
  const target = material as TexturedMaterial;
  const template = target[property] ?? target.map;
  const texture = image.clone();
  if (template instanceof THREE.Texture) {
    texture.flipY = template.flipY;
    texture.channel = template.channel;
    texture.wrapS = template.wrapS;
    texture.wrapT = template.wrapT;
    texture.magFilter = template.magFilter;
    texture.minFilter = template.minFilter;
    texture.anisotropy = template.anisotropy;
    texture.offset.copy(template.offset);
    texture.repeat.copy(template.repeat);
    texture.center.copy(template.center);
    texture.rotation = template.rotation;
    texture.matrixAutoUpdate = template.matrixAutoUpdate;
    texture.matrix.copy(template.matrix);
  } else if (['glb', 'gltf'].includes(modelType.toLowerCase())) {
    texture.flipY = false;
  }
  texture.colorSpace = channel === 'baseColor' || channel === 'emissive' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
  target[property] = texture;
  // Authored tint/factors, normal strength, AO strength and alpha remain intact.
  material.needsUpdate = true;
  return texture;
}

function applyFbxPaletteColors(root: THREE.Object3D) {
  // Farm buildings, vehicles and Characters use a diffuse palette atlas.
  const originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const copies = new Map<THREE.MeshLambertMaterial, THREE.MeshLambertMaterial>();
  const plantCopies = new Map<THREE.MeshLambertMaterial, THREE.MeshStandardMaterial>();
  function paletteMaterial(material: THREE.Material, plantMask: boolean): THREE.Material {
    // These foliage exports store masks in red and blue. Multiplying the atlas
    // by those attributes removes the entire green channel.
    if (plantMask && material instanceof THREE.MeshLambertMaterial && material.map && material.vertexColors) {
      let plant = plantCopies.get(material);
      if (!plant) {
        // Standard lighting also picks up the Scene environment with the Sun off.
        plant = new THREE.MeshStandardMaterial({
          name: material.name,
          color: material.color.getHex() === 0xcccccc ? 0xffffff : material.color,
          emissive: material.emissive,
          emissiveMap: material.emissiveMap,
          emissiveIntensity: material.emissiveIntensity,
          normalMap: material.normalMap,
          normalScale: material.normalScale,
          aoMap: material.aoMap,
          aoMapIntensity: material.aoMapIntensity,
          map: material.map,
          alphaMap: material.alphaMap,
          alphaTest: material.alphaTest,
          transparent: material.transparent,
          opacity: material.opacity,
          side: material.side,
          depthWrite: material.depthWrite,
          roughness: .85,
        });
        plantCopies.set(material, plant);
      }
      return plant;
    }
    if (!(material instanceof THREE.MeshLambertMaterial) || !/^(?:lambert[12]|Farm(?:_Mat|\d*)?)$/i.test(material.name)
      || material.transparent || !material.map || material.color.getHex() !== 0xcccccc) return material;
    let copy = copies.get(material);
    if (!copy) {
      copy = material.clone();
      copy.color.setHex(0xffffff);
      copies.set(material, copy);
    }
    return copy;
  }
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    let plantMask = false;
    if (/^SM_Plant_(?:Bush(?:_Leaves)?|Grass)_\d+$/i.test(object.name)) {
      const colors = object.geometry.getAttribute('color');
      if (colors?.count && colors.itemSize === 3) {
        let red = false;
        let blue = false;
        for (let i = 0; i < colors.count; i++) {
          if (colors.getY(i) !== 0) {
            red = false;
            break;
          }
          red ||= colors.getX(i) > 0;
          blue ||= colors.getZ(i) > 0;
        }
        plantMask = red && blue;
      }
    }
    const original = object.material;
    if (Array.isArray(original)) {
      const mapped = original.map(material => paletteMaterial(material, plantMask));
      if (mapped.every((material, index) => material === original[index])) return;
      object.material = mapped;
    } else {
      const mapped = paletteMaterial(original, plantMask);
      if (mapped === original) return;
      object.material = mapped;
    }
    originals.set(object, original);
  });
  return () => {
    for (const [mesh, original] of originals) mesh.material = original;
    for (const material of copies.values()) material.dispose();
    for (const material of plantCopies.values()) material.dispose();
  };
}

/** Apply to an instance clone only; cached/imported materials and image sources stay untouched. */
export async function applyThreeDModelMaterialAssignments(
  root: THREE.Object3D,
  modelType: string,
  assignments: readonly ThreeDModelMaterialOverrideAssignment[],
  loadTexture: (reference: string) => Promise<THREE.Texture | null>,
): Promise<() => void> {
  const originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const materials = new Map<string, THREE.Material>();
  const images = new Map<string, THREE.Texture | null>();
  const views: THREE.Texture[] = [];
  const dispose = () => {
    for (const [mesh, original] of originals) mesh.material = original;
    for (const material of materials.values()) material.dispose();
    for (const view of views) view.dispose();
    for (const image of images.values()) image?.dispose();
    originals.clear(); materials.clear(); views.length = 0; images.clear();
  };
  try {
    for (const assignment of assignments) {
      const target = resolveThreeDModelMaterialTarget(root, assignment.targetKey);
      if (!target) continue;
      const original = Array.isArray(target.mesh.material) ? target.mesh.material[target.slotIndex]
        : target.slotIndex === 0 ? target.mesh.material : undefined;
      if (!(original instanceof THREE.Material) || !(THREED_MODEL_TEXTURE_PROPERTIES[assignment.channel] in original)) continue;
      if (!images.has(assignment.textureRelativePath)) images.set(assignment.textureRelativePath, await loadTexture(assignment.textureRelativePath));
      const image = images.get(assignment.textureRelativePath);
      if (!image) continue;
      let material = materials.get(assignment.targetKey);
      if (!material) {
        material = original.clone();
        materials.set(assignment.targetKey, material);
        if (!originals.has(target.mesh)) originals.set(target.mesh, target.mesh.material);
        if (Array.isArray(target.mesh.material)) {
          target.mesh.material = [...target.mesh.material];
          target.mesh.material[target.slotIndex] = material;
        } else target.mesh.material = material;
      }
      views.push(bindThreeDModelMaterialTexture(material, image, assignment.channel, modelType));
    }
    if (modelType.toLowerCase() !== 'fbx') return dispose;
    const releasePalette = applyFbxPaletteColors(root);
    return () => {
      releasePalette();
      dispose();
    };
  } catch (error) { dispose(); throw error; }
}
