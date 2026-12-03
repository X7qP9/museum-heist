import { useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { ExhibitMesh } from './ExhibitMesh';
import type { Exhibit } from '@/types/game';

interface DisplayCaseProps {
  exhibit: Exhibit;
  level: number;
  accent: string;
  selected: boolean;
  onSelect: (exhibitId: string) => void;
}

export function DisplayCase({ exhibit, level, accent, selected, onSelect }: DisplayCaseProps) {
  const group = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const targetScale = hovered || selected ? 1.06 : 1;

  useFrame((clock, delta) => {
    const node = group.current;
    if (!node) return;
    const next = THREE.MathUtils.lerp(node.scale.x, targetScale, delta * 8);
    node.scale.setScalar(next);
    node.position.y = selected ? Math.sin(clock.clock.elapsedTime * 2.4) * 0.012 : 0;
  });

  const handleOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    setHovered(true);
    document.body.style.cursor = 'pointer';
  };

  const handleOut = () => {
    setHovered(false);
    document.body.style.cursor = '';
  };

  return (
    <group
      ref={group}
      onPointerOver={handleOver}
      onPointerOut={handleOut}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(exhibit.id);
      }}
    >
      {/* Floor glow ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.72, 0.86, 28]} />
        <meshBasicMaterial
          color={selected ? '#FFC85B' : accent}
          transparent
          opacity={selected ? 0.95 : hovered ? 0.5 : 0.22}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Base slab */}
      <mesh receiveShadow castShadow position={[0, 0.06, 0]}>
        <boxGeometry args={[1.5, 0.12, 1.3]} />
        <meshStandardMaterial color="#2B2A55" roughness={0.7} />
      </mesh>

      {/* Plinth */}
      <mesh castShadow receiveShadow position={[0, 0.32, 0]}>
        <cylinderGeometry args={[0.6, 0.7, 0.52, 8]} />
        <meshStandardMaterial color="#F2E4CC" roughness={0.55} flatShading />
      </mesh>
      <mesh position={[0, 0.52, 0]}>
        <torusGeometry args={[0.61, 0.035, 8, 24]} />
        <meshStandardMaterial color="#F2AE2E" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Nameplate */}
      <mesh position={[0, 0.3, 0.61]}>
        <boxGeometry args={[0.62, 0.16, 0.04]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.55} roughness={0.4} />
      </mesh>

      {/* Glass case */}
      <mesh position={[0, 1.16, 0]}>
        <boxGeometry args={[1.16, 1.24, 1.16]} />
        <meshPhysicalMaterial
          color="#CFEAFF"
          transparent
          opacity={0.16}
          roughness={0.05}
          metalness={0.1}
          clearcoat={1}
          depthWrite={false}
        />
      </mesh>

      {/* Gold frame */}
      {[
        [-0.56, -0.56],
        [0.56, -0.56],
        [-0.56, 0.56],
        [0.56, 0.56],
      ].map(([x, z]) => (
        <mesh key={`${x}:${z}`} position={[x, 1.16, z]}>
          <boxGeometry args={[0.045, 1.24, 0.045]} />
          <meshStandardMaterial color="#F2AE2E" metalness={0.9} roughness={0.22} />
        </mesh>
      ))}
      <mesh position={[0, 1.8, 0]} castShadow>
        <boxGeometry args={[1.26, 0.07, 1.26]} />
        <meshStandardMaterial color="#F2AE2E" metalness={0.9} roughness={0.24} />
      </mesh>

      <ExhibitMesh shape={exhibit.shape} accent={accent} level={level} selected={selected} />

      {/* Case light */}
      <pointLight position={[0, 1.7, 0]} color={accent} intensity={selected ? 2.4 : 1.1} distance={3.2} />
    </group>
  );
}
