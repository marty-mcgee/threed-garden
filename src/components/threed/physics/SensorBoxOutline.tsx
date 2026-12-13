import { useEffect, useMemo } from 'react';
import type { ThreeElements } from '@react-three/fiber';
import { BoxGeometry, EdgesGeometry, GreaterDepth } from 'three';

type SensorBoxOutlineProps = Pick<ThreeElements['lineSegments'], 'name' | 'position' | 'rotation' | 'scale'> & {
  color?: string;
};

const ignoreRaycast = () => null;

export function SensorBoxOutline({ name, color = '#22d3ee', ...transform }: SensorBoxOutlineProps) {
  const edges = useMemo(() => {
    const box = new BoxGeometry(1, 1, 1);
    const geometry = new EdgesGeometry(box);
    box.dispose();
    return geometry;
  }, []);
  useEffect(() => () => edges.dispose(), [edges]);

  return <>
    <lineSegments {...transform} name={name} geometry={edges} renderOrder={1000} raycast={ignoreRaycast}>
      <lineBasicMaterial color={color} depthTest depthWrite={false} toneMapped={false} />
    </lineSegments>
    {/* Draw the portions behind Scene geometry without changing the visible edges. */}
    <lineSegments {...transform} name={name && `${name}:occluded`} geometry={edges} renderOrder={1001} raycast={ignoreRaycast}>
      <lineBasicMaterial color={color} depthTest depthFunc={GreaterDepth} depthWrite={false} toneMapped={false} transparent opacity={0.7} />
    </lineSegments>
  </>;
}
