import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeDepthParallax,
  analyzeFlashSpecularDelta,
  LIVENESS_FRAME_HEIGHT,
  LIVENESS_FRAME_WIDTH,
} from '../frontend/src/features/livenessCheck.js';
import { isScreenReplayDetected } from '../src/lib/gemini.js';

function createRgbaFrame(width, height, r, g, b) {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const off = i * 4;
    buf[off] = r;
    buf[off + 1] = g;
    buf[off + 2] = b;
    buf[off + 3] = 255;
  }
  return buf;
}

function paintTexturedBlock(buf, width, x0, y0, x1, y1, seed = 1, shiftX = 0, shiftY = 0) {
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const off = (y * width + x) * 4;
      const sx = x - shiftX;
      const sy = y - shiftY;
      const val = ((((sx * 29 + sy * 53 + seed * 17) % 180) + 180) % 180) + 30;
      buf[off] = val;
      buf[off + 1] = (val + 20) % 255;
      buf[off + 2] = (val + 40) % 255;
    }
  }
}

function paintRect(buf, width, x0, y0, x1, y1, r, g, b) {
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const off = (y * width + x) * 4;
      buf[off] = r;
      buf[off + 1] = g;
      buf[off + 2] = b;
    }
  }
}

test('analyzeFlashSpecularDelta flags contiguous clipped neutral-white specular hotspot as high glare', () => {
  const w = LIVENESS_FRAME_WIDTH;
  const h = LIVENESS_FRAME_HEIGHT;
  const base = createRgbaFrame(w, h, 90, 92, 95);
  const lit = createRgbaFrame(w, h, 94, 96, 99);

  // Glossy screen reflection patch (neutral clipped white jumping >40 luminance)
  paintRect(lit, w, 60, 45, 84, 63, 252, 254, 255);

  const result = analyzeFlashSpecularDelta({
    baselinePixels: base,
    litPixels: lit,
    width: w,
    height: h,
    method: 'torch',
  });

  assert.equal(result.supported, true);
  assert.equal(result.glareDetected, true);
  assert.equal(result.suspicionLevel, 'high');
});

test('analyzeFlashSpecularDelta passes real scenes under global webcam auto-exposure shift', () => {
  const w = LIVENESS_FRAME_WIDTH;
  const h = LIVENESS_FRAME_HEIGHT;
  const base = createRgbaFrame(w, h, 145, 148, 150);
  // Global AE boost raises the whole room by +32 and saturates a sunlit patch
  const lit = createRgbaFrame(w, h, 177, 180, 182);
  paintRect(lit, w, 40, 30, 85, 70, 250, 250, 250);

  const result = analyzeFlashSpecularDelta({
    baselinePixels: base,
    litPixels: lit,
    width: w,
    height: h,
    method: 'screen-flash',
  });

  assert.equal(result.glareDetected, false);
  assert.equal(result.suspicionLevel, 'clear');
});

test('analyzeFlashSpecularDelta passes real bright sunlit objects and warm colored surfaces', () => {
  const w = LIVENESS_FRAME_WIDTH;
  const h = LIVENESS_FRAME_HEIGHT;
  const base = createRgbaFrame(w, h, 218, 220, 215);
  const lit = createRgbaFrame(w, h, 224, 226, 220);

  // Bright sidewalk in sun (already 220, only shifts +24) and colored surface
  paintRect(lit, w, 50, 40, 80, 65, 245, 246, 240);

  const result = analyzeFlashSpecularDelta({
    baselinePixels: base,
    litPixels: lit,
    width: w,
    height: h,
    method: 'screen-flash',
  });

  assert.equal(result.glareDetected, false);
  assert.equal(result.suspicionLevel, 'clear');
});

test('analyzeFlashSpecularDelta passes matte outdoor diffuse illumination', () => {
  const w = LIVENESS_FRAME_WIDTH;
  const h = LIVENESS_FRAME_HEIGHT;
  const base = createRgbaFrame(w, h, 90, 92, 95);
  const lit = createRgbaFrame(w, h, 102, 104, 107);

  const result = analyzeFlashSpecularDelta({
    baselinePixels: base,
    litPixels: lit,
    width: w,
    height: h,
    method: 'torch',
  });

  assert.equal(result.supported, true);
  assert.equal(result.glareDetected, false);
  assert.equal(result.suspicionLevel, 'clear');
});

test('analyzeFlashSpecularDelta does not block unsupported camera contexts', () => {
  const result = analyzeFlashSpecularDelta({
    baselinePixels: null,
    litPixels: null,
    method: 'none',
  });

  assert.equal(result.supported, false);
  assert.equal(result.glareDetected, false);
  assert.equal(result.suspicionLevel, 'unsupported');
});

test('isScreenReplayDetected detects AI screen-capture verdict safely', () => {
  assert.equal(isScreenReplayDetected({ isScreenCapture: true }), true);
  assert.equal(isScreenReplayDetected({ isScreenCapture: false }), false);
  assert.equal(isScreenReplayDetected({}), false);
  assert.equal(isScreenReplayDetected(null), false);
});

test('analyzeDepthParallax distinguishes 3D differential parallax from rigid planar shift', () => {
  const w = LIVENESS_FRAME_WIDTH;
  const h = LIVENESS_FRAME_HEIGHT;

  // Frame A: 3 textured zones at different depths (top-left, middle, bottom-right)
  const frameA = createRgbaFrame(w, h, 80, 80, 80);
  paintTexturedBlock(frameA, w, 24, 18, 48, 38, 1);
  paintTexturedBlock(frameA, w, 66, 48, 92, 68, 2);
  paintTexturedBlock(frameA, w, 108, 78, 134, 98, 3);

  // Rigid 2D shift (all blocks move +3 px identically, as when shifting a flat display)
  const flatFrameB = createRgbaFrame(w, h, 80, 80, 80);
  paintTexturedBlock(flatFrameB, w, 27, 18, 51, 38, 1, 3, 0);
  paintTexturedBlock(flatFrameB, w, 69, 48, 95, 68, 2, 3, 0);
  paintTexturedBlock(flatFrameB, w, 111, 78, 137, 98, 3, 3, 0);

  const flatResult = analyzeDepthParallax({ frameAPixels: frameA, frameBPixels: flatFrameB });
  assert.equal(flatResult.depthCheckSupported, true);
  assert.equal(flatResult.depthStatus, 'planar-rigid');

  // True 3D parallax (background moves +1px while foreground moves +4px, vertical -1px)
  const real3dFrameB = createRgbaFrame(w, h, 80, 80, 80);
  paintTexturedBlock(real3dFrameB, w, 25, 18, 49, 38, 1, 1, 0);
  paintTexturedBlock(real3dFrameB, w, 68, 48, 94, 68, 2, 2, 0);
  paintTexturedBlock(real3dFrameB, w, 112, 77, 138, 97, 3, 4, -1);

  const real3dResult = analyzeDepthParallax({ frameAPixels: frameA, frameBPixels: real3dFrameB });
  assert.equal(real3dResult.depthCheckSupported, true);
  assert.equal(real3dResult.depthStatus, '3d-parallax');
  assert.ok(real3dResult.parallaxVariance >= 0.45);
});
