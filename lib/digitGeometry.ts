import * as THREE from 'three';

/**
 * 程序化 3D 立体数字蜡烛几何体（0–9）
 * 采用平滑 CubicBezierCurve3 / LineCurve3 路径生成圆润管状金属数字，
 * 无需加载外部字体文件，支持任意 1~3 位岁数组合。
 */

export interface DigitStroke {
  geometry: THREE.TubeGeometry;
  curve: THREE.Curve<THREE.Vector3>;
  caps: THREE.Vector3[];
}

export interface DigitCandleSpec {
  strokes: DigitStroke[];
  wickPos: THREE.Vector3; // 烛芯所在顶部位置
  pinX: number;           // 底部插针水平坐标
  width: number;          // 占宽，用于多位数字居中排版
}

const TUBE_RADIUS = 0.135;
const RADIAL_SEGS = 14;

function v(x: number, y: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, 0);
}

function makeClosedOval(cx: number, cy: number, rx: number, ry: number, segments = 36): DigitStroke {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return {
    geometry: new THREE.TubeGeometry(curve, segments, TUBE_RADIUS, RADIAL_SEGS, true),
    curve,
    caps: [],
  };
}

function makePathStroke(curves: THREE.Curve<THREE.Vector3>[], tubularSegments = 36): DigitStroke {
  const path = new THREE.CurvePath<THREE.Vector3>();
  curves.forEach((c) => path.add(c));
  const start = path.getPoint(0);
  const end = path.getPoint(1);
  return {
    geometry: new THREE.TubeGeometry(path, tubularSegments, TUBE_RADIUS, RADIAL_SEGS, false),
    curve: path,
    caps: [start, end],
  };
}

function buildDigitCurves(digit: string): DigitCandleSpec {
  switch (digit) {
    case '0':
      return {
        strokes: [makeClosedOval(0, 0.96, 0.39, 0.76, 40)],
        wickPos: v(0, 1.84),
        pinX: 0,
        width: 1.08,
      };

    case '1':
      return {
        strokes: [
          makePathStroke([
            new THREE.LineCurve3(v(-0.26, 1.44), v(0.04, 1.72)),
            new THREE.LineCurve3(v(0.04, 1.72), v(0.04, 0.18)),
          ], 24),
          makePathStroke([new THREE.LineCurve3(v(-0.28, 0.18), v(0.36, 0.18))], 12),
        ],
        wickPos: v(0.04, 1.84),
        pinX: 0.04,
        width: 0.86,
      };

    case '2':
      return {
        strokes: [
          makePathStroke([
            new THREE.CubicBezierCurve3(v(-0.36, 1.38), v(-0.34, 1.82), v(0.40, 1.82), v(0.38, 1.34)),
            new THREE.CubicBezierCurve3(v(0.38, 1.34), v(0.36, 0.94), v(-0.14, 0.56), v(-0.38, 0.18)),
            new THREE.LineCurve3(v(-0.38, 0.18), v(0.42, 0.18)),
          ], 46),
        ],
        wickPos: v(0.02, 1.82),
        pinX: 0.02,
        width: 1.08,
      };

    case '3':
      return {
        strokes: [
          makePathStroke([
            new THREE.CubicBezierCurve3(v(-0.34, 1.50), v(-0.18, 1.84), v(0.42, 1.76), v(0.36, 1.32)),
            new THREE.CubicBezierCurve3(v(0.36, 1.32), v(0.32, 1.04), v(0.12, 0.98), v(-0.08, 0.98)),
            new THREE.CubicBezierCurve3(v(-0.08, 0.98), v(0.24, 0.98), v(0.46, 0.80), v(0.40, 0.48)),
            new THREE.CubicBezierCurve3(v(0.40, 0.48), v(0.34, 0.12), v(-0.20, 0.10), v(-0.38, 0.38)),
          ], 56),
        ],
        wickPos: v(0.04, 1.82),
        pinX: 0.0,
        width: 1.08,
      };

    case '4':
      return {
        strokes: [
          makePathStroke([
            new THREE.LineCurve3(v(0.22, 1.72), v(-0.40, 0.62)),
            new THREE.LineCurve3(v(-0.40, 0.62), v(0.44, 0.62)),
          ], 28),
          makePathStroke([new THREE.LineCurve3(v(0.22, 1.72), v(0.22, 0.18))], 20),
        ],
        wickPos: v(0.22, 1.84),
        pinX: 0.22,
        width: 1.12,
      };

    case '5':
      return {
        strokes: [
          makePathStroke([
            new THREE.LineCurve3(v(0.36, 1.72), v(-0.28, 1.72)),
            new THREE.LineCurve3(v(-0.28, 1.72), v(-0.34, 1.04)),
            new THREE.CubicBezierCurve3(v(-0.34, 1.04), v(-0.04, 1.22), v(0.44, 1.06), v(0.40, 0.58)),
            new THREE.CubicBezierCurve3(v(0.40, 0.58), v(0.36, 0.12), v(-0.18, 0.08), v(-0.38, 0.36)),
          ], 50),
        ],
        wickPos: v(0.04, 1.84),
        pinX: 0.02,
        width: 1.08,
      };

    case '6':
      return {
        strokes: [
          makePathStroke([
            new THREE.CubicBezierCurve3(v(0.22, 1.72), v(-0.34, 1.60), v(-0.46, 0.96), v(-0.38, 0.54)),
            new THREE.CubicBezierCurve3(v(-0.38, 0.54), v(-0.30, 0.12), v(0.34, 0.12), v(0.38, 0.58)),
            new THREE.CubicBezierCurve3(v(0.38, 0.58), v(0.42, 1.02), v(-0.24, 1.08), v(-0.36, 0.68)),
          ], 52),
        ],
        wickPos: v(0.22, 1.84),
        pinX: 0.0,
        width: 1.08,
      };

    case '7':
      return {
        strokes: [
          makePathStroke([
            new THREE.LineCurve3(v(-0.38, 1.72), v(0.38, 1.72)),
            new THREE.CubicBezierCurve3(v(0.38, 1.72), v(0.18, 1.24), v(0.02, 0.72), v(-0.12, 0.18)),
          ], 34),
        ],
        wickPos: v(0.0, 1.84),
        pinX: -0.1,
        width: 1.04,
      };

    case '8':
      return {
        strokes: [
          makeClosedOval(0, 1.36, 0.33, 0.36, 32),
          makeClosedOval(0, 0.56, 0.39, 0.40, 34),
        ],
        wickPos: v(0, 1.84),
        pinX: 0,
        width: 1.08,
      };

    case '9':
    default:
      return {
        strokes: [
          makePathStroke([
            new THREE.CubicBezierCurve3(v(-0.22, 0.20), v(0.34, 0.32), v(0.46, 0.96), v(0.38, 1.38)),
            new THREE.CubicBezierCurve3(v(0.38, 1.38), v(0.30, 1.80), v(-0.34, 1.80), v(-0.38, 1.34)),
            new THREE.CubicBezierCurve3(v(-0.38, 1.34), v(-0.42, 0.90), v(0.24, 0.84), v(0.36, 1.24)),
          ], 52),
        ],
        wickPos: v(0.0, 1.86),
        pinX: -0.06,
        width: 1.08,
      };
  }
}

const digitCache = new Map<string, DigitCandleSpec>();

export function getDigitCandleSpec(digit: string): DigitCandleSpec {
  const cached = digitCache.get(digit);
  if (cached) return cached;
  const spec = buildDigitCurves(digit);
  digitCache.set(digit, spec);
  return spec;
}

export const DIGIT_TUBE_RADIUS = TUBE_RADIUS;
