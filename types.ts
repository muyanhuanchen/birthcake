declare global {
  namespace JSX {
    interface IntrinsicElements {
      ambientLight: any;
      color: any;
      fog: any;
      group: any;
      instancedMesh: any;
      mesh: any;
      meshBasicMaterial: any;
      meshStandardMaterial: any;
      octahedronGeometry: any;
      planeGeometry: any;
      pointLight: any;
      ringGeometry: any;
      sphereGeometry: any;
      boxGeometry: any;
      cylinderGeometry: any;
      coneGeometry: any;
      torusGeometry: any;
      [elemName: string]: any;
    }
  }
}

export enum AppMode {
  CAKE = 'CAKE',
  FLOAT = 'FLOAT'
}

export enum Gesture {
  IDLE = 'IDLE',
  HOVER = 'HOVER',
  PINCH = 'PINCH',
  OPEN = 'OPEN',
  VICTORY = 'VICTORY'
}

export interface HandData {
  x: number; // Normalized 0-1
  y: number; // Normalized 0-1
  gesture: Gesture;
  isPresent: boolean;
}

export interface PhotoData {
  id: string;
  url: string;
  position: [number, number, number];
  rotation: [number, number, number];
}

export interface GalleryPhoto {
  id: string;
  url: string;
  caption?: string;
}

export interface AudioData {
  averageFrequency: number; // 0-255
  frequencyData: Uint8Array;
}

export interface SceneConfig {
  particleCount: number;
  berryCount: number;
  pearlCount: number;
  particleColor1: string;
  particleColor2: string;
  berryColor1: string;
  berryColor2: string;
  pearlColor: string;
}
