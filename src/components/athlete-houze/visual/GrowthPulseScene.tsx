"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const NODE_COUNT = 28;

function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function PulseNodes() {
  const reduced = useReducedMotion();
  const groupRef = useRef<THREE.Group>(null);
  const linesRef = useRef<THREE.LineSegments>(null);

  const { positions, connections } = useMemo(() => {
    const pos = new Float32Array(NODE_COUNT * 3);
    const pairs: number[] = [];

    for (let i = 0; i < NODE_COUNT; i++) {
      const theta = seededUnit(i * 3 + 1) * Math.PI * 2;
      const phi = Math.acos(2 * seededUnit(i * 3 + 2) - 1);
      const r = 2.2 + seededUnit(i * 3 + 3) * 1.4;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = (r * Math.sin(phi) * Math.sin(theta)) * 0.55;
      pos[i * 3 + 2] = r * Math.cos(phi) - 1.5;
    }

    for (let i = 0; i < NODE_COUNT; i++) {
      for (let j = i + 1; j < NODE_COUNT; j++) {
        const dx = pos[i * 3] - pos[j * 3];
        const dy = pos[i * 3 + 1] - pos[j * 3 + 1];
        const dz = pos[i * 3 + 2] - pos[j * 3 + 2];
        if (dx * dx + dy * dy + dz * dz < 2.8) {
          pairs.push(i, j);
        }
      }
    }

    return { positions: pos, connections: new Uint16Array(pairs) };
  }, []);

  const linePositions = useMemo(() => {
    const arr = new Float32Array(connections.length * 3);
    for (let i = 0; i < connections.length; i++) {
      const node = connections[i];
      arr[i * 3] = positions[node * 3];
      arr[i * 3 + 1] = positions[node * 3 + 1];
      arr[i * 3 + 2] = positions[node * 3 + 2];
    }
    return arr;
  }, [connections, positions]);

  useFrame((state) => {
    if (!groupRef.current || reduced) return;
    const t = state.clock.elapsedTime;
    groupRef.current.rotation.y = t * 0.06;
    groupRef.current.rotation.x = Math.sin(t * 0.12) * 0.08;

    if (linesRef.current) {
      const mat = linesRef.current.material as THREE.LineBasicMaterial;
      mat.opacity = 0.12 + Math.sin(t * 1.2) * 0.06;
    }
  });

  return (
    <group ref={groupRef} position={[0, 0.2, 0]}>
      <lineSegments ref={linesRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[linePositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#00b4ff" transparent opacity={0.16} />
      </lineSegments>

      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={0.045}
          color="#c9a962"
          transparent
          opacity={0.75}
          sizeAttenuation
          depthWrite={false}
        />
      </points>
    </group>
  );
}

export function GrowthPulseScene() {
  return (
    <>
      <color attach="background" args={["#08090c"]} />
      <fog attach="fog" args={["#08090c", 4, 12]} />
      <ambientLight intensity={0.35} />
      <pointLight position={[4, 3, 2]} intensity={0.6} color="#c9a962" />
      <pointLight position={[-3, -1, 4]} intensity={0.35} color="#00b4ff" />
      <PulseNodes />
    </>
  );
}
