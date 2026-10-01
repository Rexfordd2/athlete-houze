"use client";

import { Float, Html, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { buildings, type Building } from "@/lib/buildings";

function BuildingMesh({
  building,
  onSelect,
}: {
  building: Building;
  onSelect: (b: Building) => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);
  const color = building.accentColor;

  useFrame(() => {
    if (meshRef.current && hovered) {
      meshRef.current.scale.lerp(new THREE.Vector3(1.08, 1.08, 1.08), 0.1);
    } else if (meshRef.current) {
      meshRef.current.scale.lerp(new THREE.Vector3(1, 1, 1), 0.1);
    }
  });

  const isPlaza = building.id === "central-plaza";

  return (
    <Float speed={1.5} rotationIntensity={0.1} floatIntensity={0.3}>
      <mesh
        ref={meshRef}
        position={[building.mapPosition.x, building.height / 2, building.mapPosition.z]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(building);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "auto";
        }}
      >
        {isPlaza ? (
          <cylinderGeometry args={[1.2, 1.4, building.height, 8]} />
        ) : (
          <boxGeometry args={[1.4, building.height, 1.4]} />
        )}
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={hovered ? 0.8 : 0.35}
          metalness={0.6}
          roughness={0.3}
        />
        {hovered && (
          <Html distanceFactor={12} position={[0, building.height / 2 + 0.5, 0]} center>
            <div className="glass-hud whitespace-nowrap px-2 py-1 font-hud text-[10px] tracking-wide text-white">
              {building.name}
            </div>
          </Html>
        )}
      </mesh>
    </Float>
  );
}

function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
      <planeGeometry args={[30, 30]} />
      <meshStandardMaterial color="#0a0a0c" metalness={0.9} roughness={0.2} />
    </mesh>
  );
}

function GridHelper() {
  return <gridHelper args={[24, 24, "#1a1a2e", "#12121a"]} position={[0, 0.01, 0]} />;
}

function SceneContent({ onSelect }: { onSelect: (b: Building) => void }) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const reducedMotion = useReducedMotion();

  camera.position.set(12, 10, 12);
  camera.lookAt(0, 0, 0);

  useEffect(() => {
    const onVisibility = () => {
      if (controlsRef.current) {
        controlsRef.current.autoRotate = document.visibilityState === "visible" && !reducedMotion;
      }
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [reducedMotion]);

  return (
    <>
      <ambientLight intensity={0.3} />
      <directionalLight position={[10, 15, 5]} intensity={1.2} color="#ffffff" />
      <pointLight position={[-5, 8, -5]} intensity={0.6} color="#00b4ff" />
      <pointLight position={[5, 6, 5]} intensity={0.5} color="#c9a962" />
      <Ground />
      <GridHelper />
      {buildings.map((building) => (
        <BuildingMesh key={building.id} building={building} onSelect={onSelect} />
      ))}
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minPolarAngle={Math.PI / 6}
        maxPolarAngle={Math.PI / 2.5}
        minDistance={8}
        maxDistance={20}
        autoRotate={!reducedMotion}
        autoRotateSpeed={0.3}
      />
    </>
  );
}

interface CampusSceneProps {
  onSelect: (building: Building) => void;
}

export function CampusScene({ onSelect }: CampusSceneProps) {
  const reducedMotion = useReducedMotion();

  return (
    <Canvas
      shadows={!reducedMotion}
      dpr={[1, 1.5]}
      camera={{ fov: 45, near: 0.1, far: 100 }}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      }}
      style={{ background: "transparent" }}
    >
      <SceneContent onSelect={onSelect} />
    </Canvas>
  );
}
