import { Canvas, useFrame } from "@react-three/fiber";
import { Edges, Float, MeshDistortMaterial, RoundedBox } from "@react-three/drei";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { RiskLevel } from "../../types";

function useReducedMotion(): boolean {
  return useMemo(
    () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    [],
  );
}

function FloatingPanel({
  position,
  rotation,
  color,
  size = [1.7, 1.05, 0.06],
  speed = 0.12,
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  color: string;
  size?: [number, number, number];
  speed?: number;
}) {
  const ref = useRef<THREE.Group>(null);
  const reduced = useReducedMotion();
  useFrame((state, delta) => {
    if (!ref.current || reduced) return;
    ref.current.rotation.y += delta * speed;
    ref.current.position.y = position[1] + Math.sin(state.clock.elapsedTime * 0.6 + position[0]) * 0.12;
  });
  return (
    <group ref={ref} position={position} rotation={rotation}>
      <RoundedBox args={size} radius={0.08} smoothness={3}>
        <meshStandardMaterial
          color={color}
          transparent
          opacity={0.28}
          metalness={0.7}
          roughness={0.2}
          emissive={color}
          emissiveIntensity={0.35}
        />
        <Edges color={color} threshold={15} />
      </RoundedBox>
      <mesh position={[0, 0, size[2] / 2 + 0.001]}>
        <planeGeometry args={[size[0] * 0.7, size[1] * 0.08]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.5} />
      </mesh>
      <mesh position={[-size[0] * 0.18, -size[1] * 0.2, size[2] / 2 + 0.001]}>
        <planeGeometry args={[size[0] * 0.3, size[1] * 0.06]} />
        <meshBasicMaterial color="#2e7dff" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

function OrbitRing({ radius, tilt, color, speed }: { radius: number; tilt: number; color: string; speed: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const reduced = useReducedMotion();
  useFrame((_, delta) => {
    if (ref.current && !reduced) ref.current.rotation.z += delta * speed;
  });
  return (
    <mesh ref={ref} rotation={[tilt, 0.2, 0]}>
      <torusGeometry args={[radius, 0.008, 8, 96]} />
      <meshBasicMaterial color={color} transparent opacity={0.5} />
    </mesh>
  );
}

function Coin({ position, color }: { position: [number, number, number]; color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  const reduced = useReducedMotion();
  useFrame((_, delta) => {
    if (ref.current && !reduced) ref.current.rotation.x += delta * 0.5;
  });
  return (
    <mesh ref={ref} position={position} rotation={[0.4, 0.2, 0]}>
      <cylinderGeometry args={[0.24, 0.24, 0.05, 32]} />
      <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} emissive={color} emissiveIntensity={0.18} />
    </mesh>
  );
}

function ParallaxGroup({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const reduced = useReducedMotion();
  useFrame((state) => {
    if (!ref.current || reduced) return;
    ref.current.rotation.y = THREE.MathUtils.lerp(ref.current.rotation.y, state.pointer.x * 0.18, 0.04);
    ref.current.rotation.x = THREE.MathUtils.lerp(ref.current.rotation.x, -state.pointer.y * 0.12, 0.04);
  });
  return <group ref={ref}>{children}</group>;
}

export function AmbientScene() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden>
      <div className="absolute inset-0 bg-navy-950" />
      <div className="absolute inset-0 bg-grid-fade" />
      <Canvas dpr={[1, 1.5]} gl={{ antialias: true, alpha: true }} camera={{ position: [0, 0, 7], fov: 45 }}>
        <ambientLight intensity={0.7} />
        <pointLight position={[4, 3, 6]} intensity={40} color="#2e7dff" />
        <pointLight position={[-5, -2, 4]} intensity={25} color="#22d3ee" />
        <ParallaxGroup>
          <Float speed={1.2} rotationIntensity={0.2} floatIntensity={0.6}>
            <FloatingPanel position={[-2.4, 1.1, -1]} rotation={[0.15, 0.5, 0.05]} color="#2e7dff" />
          </Float>
          <Float speed={0.9} rotationIntensity={0.15} floatIntensity={0.5}>
            <FloatingPanel position={[2.6, -0.6, -2]} rotation={[-0.1, -0.6, -0.06]} color="#22d3ee" size={[1.4, 0.9, 0.05]} speed={0.08} />
          </Float>
          <Coin position={[1.9, 1.6, -1.5]} color="#4d93ff" />
          <Coin position={[-1.6, -1.7, -1]} color="#22d3ee" />
          <OrbitRing radius={2.9} tilt={1.2} color="#2e7dff" speed={0.05} />
          <OrbitRing radius={3.4} tilt={1.45} color="#22d3ee" speed={-0.035} />
        </ParallaxGroup>
      </Canvas>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_20%,rgba(4,8,20,0.75)_75%)]" />
    </div>
  );
}

export function HeroVisual() {
  return (
    <div className="relative h-[320px] w-full" aria-hidden>
      <Canvas dpr={[1, 1.5]} gl={{ antialias: true, alpha: true }} camera={{ position: [0, 0.2, 6.4], fov: 42 }}>
        <ambientLight intensity={0.8} />
        <pointLight position={[3, 4, 6]} intensity={45} color="#2e7dff" />
        <pointLight position={[-4, -1, 3]} intensity={30} color="#22d3ee" />
        <ParallaxGroup>
          <Float speed={1.4} rotationIntensity={0.3} floatIntensity={0.9}>
            <FloatingPanel position={[0, 0.1, 0]} rotation={[0.06, -0.32, 0]} color="#2e7dff" size={[2.6, 1.6, 0.08]} speed={0.1} />
          </Float>
          <Float speed={1.1} rotationIntensity={0.2} floatIntensity={0.7}>
            <mesh position={[1.55, 1.15, 1]}>
              <icosahedronGeometry args={[0.42, 1]} />
              <MeshDistortMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.35} distort={0.22} speed={1.4} metalness={0.6} roughness={0.2} />
            </mesh>
          </Float>
          <Coin position={[-1.9, 1.1, 0.6]} color="#4d93ff" />
          <Coin position={[1.9, -1.2, 0.4]} color="#22d3ee" />
          <OrbitRing radius={2.4} tilt={1.3} color="#2e7dff" speed={0.06} />
          <OrbitRing radius={2.9} tilt={1.5} color="#22d3ee" speed={-0.04} />
        </ParallaxGroup>
      </Canvas>
    </div>
  );
}

const riskColors: Record<string, string> = {
  low: "#34d399",
  medium: "#fbbf24",
  high: "#fb7185",
};

function RiskCore({ color, score, reduced }: { color: string; score: number; reduced: boolean | null }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (ref.current && !reduced) ref.current.rotation.y += delta * 0.25;
  });
  return (
    <mesh ref={ref}>
      <icosahedronGeometry args={[1, 3]} />
      <MeshDistortMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.28}
        distort={0.18 + (score / 100) * 0.25}
        speed={1.3}
        metalness={0.55}
        roughness={0.22}
        transparent
        opacity={0.9}
      />
    </mesh>
  );
}

export function RiskOrb({ level = "low", score = 0, size = 220 }: { level?: RiskLevel | null; score?: number; size?: number }) {
  const color = riskColors[level ?? "low"] ?? riskColors.low;
  const reduced = useReducedMotion();
  return (
    <div style={{ width: size, height: size }} className="relative" aria-hidden>
      <Canvas dpr={[1, 1.5]} gl={{ antialias: true, alpha: true }} camera={{ position: [0, 0, 3.2], fov: 45 }}>
        <ambientLight intensity={0.9} />
        <pointLight position={[2, 2, 3]} intensity={22} color={color} />
        <RiskCore color={color} score={score} reduced={reduced} />
        <mesh rotation={[1.2, 0.3, 0]}>
          <torusGeometry args={[1.45, 0.012, 8, 90]} />
          <meshBasicMaterial color={color} transparent opacity={0.55} />
        </mesh>
        <mesh rotation={[0.4, 1.2, 0.4]}>
          <torusGeometry args={[1.62, 0.008, 8, 90]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.4} />
        </mesh>
      </Canvas>
    </div>
  );
}
