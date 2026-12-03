import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ExhibitShape } from '@/types/game';

interface ExhibitMeshProps {
  shape: ExhibitShape;
  accent: string;
  level: number;
  selected: boolean;
}

const BASE_Y = 0.98;

/**
 * Original low-poly exhibit primitives. Everything is built from R3F
 * primitives so the prototype stays asset-free.
 */
export function ExhibitMesh({ shape, accent, level, selected }: ExhibitMeshProps) {
  const group = useRef<THREE.Group>(null);
  const scale = 1 + Math.min(level, 30) * 0.012;

  const vaseProfile = useMemo(
    () => [
      new THREE.Vector2(0.16, 0),
      new THREE.Vector2(0.3, 0.08),
      new THREE.Vector2(0.34, 0.28),
      new THREE.Vector2(0.24, 0.48),
      new THREE.Vector2(0.15, 0.6),
      new THREE.Vector2(0.19, 0.7),
    ],
    [],
  );

  useFrame((clock, delta) => {
    const mesh = group.current;
    if (!mesh) return;
    mesh.rotation.y += delta * (selected ? 0.75 : 0.32);
    mesh.position.y = BASE_Y + Math.sin(clock.clock.elapsedTime * 1.6 + level) * 0.035;
  });

  const material = (
    <meshStandardMaterial
      color={accent}
      emissive={accent}
      emissiveIntensity={selected ? 0.5 : 0.26}
      roughness={0.32}
      metalness={0.22}
      flatShading
    />
  );

  return (
    <group ref={group} position={[0, BASE_Y, 0]} scale={scale}>
      {shape === 'diamond' && (
        <mesh castShadow>
          <octahedronGeometry args={[0.34, 0]} />
          {material}
        </mesh>
      )}

      {shape === 'bust' && (
        <group>
          <mesh castShadow position={[0, -0.16, 0]}>
            <cylinderGeometry args={[0.28, 0.34, 0.16, 6]} />
            {material}
          </mesh>
          <mesh castShadow position={[0, 0.12, 0]}>
            <sphereGeometry args={[0.22, 8, 6]} />
            {material}
          </mesh>
          <mesh castShadow position={[0, 0.32, 0]}>
            <cylinderGeometry args={[0.09, 0.16, 0.16, 6]} />
            {material}
          </mesh>
        </group>
      )}

      {shape === 'vase' && (
        <mesh castShadow position={[0, -0.3, 0]}>
          <latheGeometry args={[vaseProfile, 12]} />
          {material}
        </mesh>
      )}

      {shape === 'crown' && (
        <group position={[0, -0.12, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.28, 0.3, 0.16, 6]} />
            {material}
          </mesh>
          {[0, 1, 2, 3, 4].map((index) => {
            const angle = (index / 5) * Math.PI * 2;
            return (
              <mesh
                key={angle}
                castShadow
                position={[Math.cos(angle) * 0.2, 0.2, Math.sin(angle) * 0.2]}
              >
                <coneGeometry args={[0.075, 0.3, 4]} />
                {material}
              </mesh>
            );
          })}
        </group>
      )}

      {shape === 'totem' && (
        <group position={[0, -0.18, 0]}>
          {[0, 1, 2].map((index) => (
            <mesh key={index} castShadow position={[0, index * 0.26, 0]}>
              <boxGeometry args={[0.36 - index * 0.06, 0.22, 0.3 - index * 0.04]} />
              {material}
            </mesh>
          ))}
        </group>
      )}

      {shape === 'orb' && (
        <group>
          <mesh castShadow>
            <sphereGeometry args={[0.27, 14, 12]} />
            {material}
          </mesh>
          <mesh rotation={[Math.PI / 2.4, 0.2, 0]}>
            <torusGeometry args={[0.36, 0.03, 6, 22]} />
            {material}
          </mesh>
        </group>
      )}

      {shape === 'scroll' && (
        <group rotation={[0, 0, Math.PI / 2]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.14, 0.14, 0.62, 8]} />
            {material}
          </mesh>
          <mesh position={[0, 0.36, 0]}>
            <cylinderGeometry args={[0.18, 0.18, 0.06, 8]} />
            {material}
          </mesh>
          <mesh position={[0, -0.36, 0]}>
            <cylinderGeometry args={[0.18, 0.18, 0.06, 8]} />
            {material}
          </mesh>
        </group>
      )}

      {shape === 'meteor' && (
        <group>
          <mesh castShadow rotation={[0.4, 0.6, 0.2]}>
            <dodecahedronGeometry args={[0.34, 0]} />
            {material}
          </mesh>
          <mesh position={[0.34, 0.3, -0.1]} rotation={[0.4, 0.3, -0.9]}>
            <coneGeometry args={[0.08, 0.32, 5]} />
            <meshStandardMaterial color="#FFDD94" emissive="#FFC85B" emissiveIntensity={0.85} flatShading />
          </mesh>
        </group>
      )}
    </group>
  );
}
