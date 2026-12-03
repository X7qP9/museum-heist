import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import { useLayoutEffect } from 'react';
import type * as THREE from 'three';
import { DisplayCase } from './DisplayCase';
import { Room } from './Room';
import { PLACED_EXHIBITS } from './layout';
import { RARITIES } from '@/data/rarities';
import { useGame } from '@/state/GameProvider';

/** Keeps the fixed isometric camera framed on any aspect ratio. */
function IsoCamera() {
  const { camera, size } = useThree();

  useLayoutEffect(() => {
    const ortho = camera as THREE.OrthographicCamera;
    const zoom = Math.min(size.width / 16.4, size.height / 12.2);
    ortho.zoom = Math.max(18, Math.min(72, zoom));
    ortho.position.set(13, 12.4, 13);
    ortho.lookAt(0, 1.5, -0.4);
    ortho.updateProjectionMatrix();
  }, [camera, size]);

  return null;
}

function CeilingSpot({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh>
        <cylinderGeometry args={[0.16, 0.26, 0.3, 8]} />
        <meshStandardMaterial color="#F2AE2E" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, -0.18, 0]}>
        <coneGeometry args={[0.24, 0.26, 8, 1, true]} />
        <meshStandardMaterial color="#FFE9B5" emissive="#FFC85B" emissiveIntensity={1.4} side={2} />
      </mesh>
    </group>
  );
}

export function MuseumScene() {
  const { state, selectExhibit } = useGame();

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      orthographic
      camera={{ position: [13, 12.4, 13], zoom: 42, near: 0.1, far: 120 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => selectExhibit(null)}
      className="touch-none"
    >
      <IsoCamera />
      <color attach="background" args={['#0B1020']} />
      <fog attach="fog" args={['#0B1020', 22, 42]} />

      <ambientLight intensity={0.75} />
      <hemisphereLight args={['#9C8BFF', '#2A1F3D', 1.1]} />
      <directionalLight
        position={[8, 15, 7]}
        intensity={2.1}
        color="#FFF2D2"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-bias={-0.0008}
        shadow-radius={4}
      />
      <pointLight position={[-6.5, 4.2, 5]} intensity={26} distance={16} color="#FF7BB0" />
      <pointLight position={[6.5, 4.2, -2.5]} intensity={22} distance={15} color="#64E3FF" />

      <CeilingSpot position={[-3, 4.9, 1.6]} />
      <CeilingSpot position={[3, 4.9, 1.6]} />
      <CeilingSpot position={[-3, 4.9, -2.3]} />
      <CeilingSpot position={[3, 4.9, -2.3]} />

      <group position={[0, 0, 0.35]}>
        <Room />
        {PLACED_EXHIBITS.map(({ exhibit, position }) => {
          const progress = state.exhibits[exhibit.id];
          if (!progress) return null;
          return (
            <group key={exhibit.id} position={[position[0], 0, position[1]]}>
              <DisplayCase
                exhibit={exhibit}
                level={progress.level}
                accent={RARITIES[exhibit.rarity].color}
                selected={state.selectedExhibitId === exhibit.id}
                onSelect={selectExhibit}
              />
            </group>
          );
        })}
      </group>

      <ContactShadows
        position={[0, 0.03, 0.35]}
        scale={19}
        far={5}
        blur={2.6}
        opacity={0.42}
        resolution={512}
        color="#0A0A1E"
      />
    </Canvas>
  );
}
