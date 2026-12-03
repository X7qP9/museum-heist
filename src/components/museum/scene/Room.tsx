import { useMemo } from 'react';
import * as THREE from 'three';
import { ROOM } from './layout';

const TILE = 1.55;
const COLUMNS = Math.round(ROOM.width / TILE);
const ROWS = Math.round(ROOM.depth / TILE);

function Floor() {
  const tiles = useMemo(() => {
    const result: Array<{ x: number; z: number; light: boolean }> = [];
    for (let col = 0; col < COLUMNS; col += 1) {
      for (let row = 0; row < ROWS; row += 1) {
        const x = -ROOM.width / 2 + TILE / 2 + col * TILE;
        const z = -ROOM.depth / 2 + TILE / 2 + row * TILE;
        result.push({ x, z, light: (col + row) % 2 === 0 });
      }
    }
    return result;
  }, []);

  return (
    <group>
      <mesh receiveShadow position={[0, -0.12, 0]}>
        <boxGeometry args={[ROOM.width + 1.6, 0.24, ROOM.depth + 1.6]} />
        <meshStandardMaterial color="#141A33" roughness={0.9} />
      </mesh>
      {tiles.map((tile) => (
        <mesh key={`${tile.x}:${tile.z}`} receiveShadow position={[tile.x, 0, tile.z]}>
          <boxGeometry args={[TILE - 0.04, 0.06, TILE - 0.04]} />
          <meshStandardMaterial color={tile.light ? '#EBD8B8' : '#D9BE97'} roughness={0.72} />
        </mesh>
      ))}
      {/* Runner rug under the display rows */}
      <mesh receiveShadow position={[0, 0.035, -0.3]}>
        <boxGeometry args={[ROOM.width - 1.4, 0.02, 6.1]} />
        <meshStandardMaterial color="#8E2F5C" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.045, -0.3]}>
        <boxGeometry args={[ROOM.width - 1.5, 0.005, 5.6]} />
        <meshStandardMaterial color="#C2437B" roughness={0.8} />
      </mesh>
    </group>
  );
}

interface WallProps {
  position: [number, number, number];
  rotation: [number, number, number];
  length: number;
}

function Wall({ position, rotation, length }: WallProps) {
  return (
    <group position={position} rotation={rotation}>
      <mesh receiveShadow castShadow position={[0, ROOM.wallHeight / 2, 0]}>
        <boxGeometry args={[length, ROOM.wallHeight, 0.36]} />
        <meshStandardMaterial color="#2C2A5C" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.42, 0.2]}>
        <boxGeometry args={[length, 0.1, 0.06]} />
        <meshStandardMaterial color="#F2AE2E" metalness={0.75} roughness={0.3} />
      </mesh>
      <mesh position={[0, ROOM.wallHeight - 0.32, 0.2]}>
        <boxGeometry args={[length, 0.14, 0.08]} />
        <meshStandardMaterial color="#F2AE2E" metalness={0.75} roughness={0.3} />
      </mesh>
      <mesh position={[0, ROOM.wallHeight * 0.62, 0.19]}>
        <boxGeometry args={[length, 0.55, 0.04]} />
        <meshStandardMaterial color="#3A3878" roughness={0.8} />
      </mesh>
    </group>
  );
}

function Doorway() {
  const z = -ROOM.depth / 2 - 0.02;
  return (
    <group position={[0, 0, z]}>
      <mesh position={[0, 1.7, 0.1]}>
        <boxGeometry args={[2.6, 3.4, 0.12]} />
        <meshStandardMaterial color="#12142B" roughness={0.9} />
      </mesh>
      {[-1.44, 1.44].map((x) => (
        <mesh key={x} position={[x, 1.85, 0.16]}>
          <boxGeometry args={[0.24, 3.7, 0.26]} />
          <meshStandardMaterial color="#F2E4CC" roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 3.78, 0.16]}>
        <boxGeometry args={[3.12, 0.3, 0.28]} />
        <meshStandardMaterial color="#F2E4CC" roughness={0.5} />
      </mesh>
      <mesh position={[0, 3.62, 0.3]}>
        <boxGeometry args={[2.7, 0.12, 0.1]} />
        <meshStandardMaterial color="#F2AE2E" metalness={0.8} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.05, 1.1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.2, 0.9]} />
        <meshStandardMaterial color="#C2437B" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Column({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.15, 0]}>
        <boxGeometry args={[0.86, 0.3, 0.86]} />
        <meshStandardMaterial color="#F2E4CC" roughness={0.6} />
      </mesh>
      <mesh castShadow position={[0, 2.2, 0]}>
        <cylinderGeometry args={[0.3, 0.36, 4, 8]} />
        <meshStandardMaterial color="#EDE0C7" roughness={0.6} />
      </mesh>
      <mesh position={[0, 4.28, 0]}>
        <boxGeometry args={[0.8, 0.24, 0.8]} />
        <meshStandardMaterial color="#F2AE2E" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

function Plant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.26, 0.2, 0.56, 7]} />
        <meshStandardMaterial color="#C2437B" roughness={0.7} />
      </mesh>
      <mesh castShadow position={[0, 0.82, 0]}>
        <icosahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial color="#34DFAC" roughness={0.7} flatShading />
      </mesh>
      <mesh castShadow position={[0.16, 1.15, 0.1]}>
        <icosahedronGeometry args={[0.24, 0]} />
        <meshStandardMaterial color="#18C08F" roughness={0.7} flatShading />
      </mesh>
    </group>
  );
}

function Dust() {
  const geometry = useMemo(() => {
    const positions = new Float32Array(120 * 3);
    for (let index = 0; index < 120; index += 1) {
      positions[index * 3] = (Math.random() - 0.5) * ROOM.width;
      positions[index * 3 + 1] = Math.random() * 4.6 + 0.4;
      positions[index * 3 + 2] = (Math.random() - 0.5) * ROOM.depth;
    }
    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return buffer;
  }, []);

  return (
    <points geometry={geometry}>
      <pointsMaterial
        color="#FFE9B5"
        size={0.05}
        sizeAttenuation
        transparent
        opacity={0.5}
        depthWrite={false}
      />
    </points>
  );
}

export function Room() {
  return (
    <group>
      <Floor />

      <Wall position={[0, 0, -ROOM.depth / 2 - 0.18]} rotation={[0, 0, 0]} length={ROOM.width + 0.4} />
      <Wall
        position={[-ROOM.width / 2 - 0.18, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
        length={ROOM.depth + 0.4}
      />
      <Doorway />

      <Column position={[-ROOM.width / 2 + 0.7, 0, -ROOM.depth / 2 + 0.8]} />
      <Column position={[ROOM.width / 2 - 0.7, 0, -ROOM.depth / 2 + 0.8]} />
      <Column position={[-ROOM.width / 2 + 0.7, 0, ROOM.depth / 2 - 1]} />
      <Column position={[ROOM.width / 2 - 0.7, 0, ROOM.depth / 2 - 1]} />

      <Plant position={[-ROOM.width / 2 + 1.55, 0, -ROOM.depth / 2 + 1.5]} />
      <Plant position={[ROOM.width / 2 - 1.55, 0, -ROOM.depth / 2 + 1.5]} />
      <Plant position={[-ROOM.width / 2 + 1.35, 0, ROOM.depth / 2 - 1.2]} />
      <Plant position={[ROOM.width / 2 - 1.35, 0, ROOM.depth / 2 - 1.2]} />

      <Bench position={[-2.4, 0, ROOM.depth / 2 - 1.35]} />
      <Bench position={[2.4, 0, ROOM.depth / 2 - 1.35]} />

      <Dust />
    </group>
  );
}

function Bench({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.44, 0]}>
        <boxGeometry args={[1.9, 0.14, 0.66]} />
        <meshStandardMaterial color="#C2437B" roughness={0.75} />
      </mesh>
      {[-0.74, 0.74].map((x) => (
        <mesh key={x} castShadow position={[x, 0.21, 0]}>
          <boxGeometry args={[0.14, 0.42, 0.54]} />
          <meshStandardMaterial color="#F2AE2E" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}
