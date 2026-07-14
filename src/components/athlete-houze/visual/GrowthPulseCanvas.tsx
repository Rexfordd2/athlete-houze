"use client";

import { Canvas } from "@react-three/fiber";
import { GrowthPulseScene } from "./GrowthPulseScene";

export function GrowthPulseCanvas() {
  return (
    <Canvas
      className="h-full w-full"
      camera={{ position: [0, 0.5, 5.5], fov: 42 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true }}
    >
      <GrowthPulseScene />
    </Canvas>
  );
}
