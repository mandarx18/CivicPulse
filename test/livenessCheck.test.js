import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeDepthParallax,
  analyzeFlashSpecularDelta,
  analyzeMovementSequence,
  analyzePhotoScreenForensics,
  LIVENESS_FRAME_HEIGHT,
  LIVENESS_FRAME_WIDTH,
  MOVEMENT_CHALLENGES,
  pickRandomMovementChallenge,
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

test('pickRandomMovementChallenge selects valid instructions and respects exclusion', () => {
  const validIds = new Set(MOVEMENT_CHALLENGES.map((c) => c.id));
  assert.equal(validIds.size, 4);
  for (let i = 0; i < 10; i += 1) {
    const picked = pickRandomMovementChallenge('left');
    assert.ok(validIds.has(picked.id));
    assert.notEqual(picked.id, 'left');
  }
});

test('analyzeMovementSequence validates 3s directional motion, closer/farther radial flow, and static rejection', () => {
  const w = LIVENESS_FRAME_WIDTH;
  const h = LIVENESS_FRAME_HEIGHT;

  // 1) Static sequence fails immediately
  const staticA = createRgbaFrame(w, h, 80, 80, 80);
  paintTexturedBlock(staticA, w, 24, 18, 48, 38, 1);
  paintTexturedBlock(staticA, w, 66, 48, 92, 68, 2);
  paintTexturedBlock(staticA, w, 108, 80, 134, 100, 3);
  const staticRes = analyzeMovementSequence({ frames: [staticA, staticA, staticA], instruction: 'left' });
  assert.equal(staticRes.passed, false);
  assert.equal(staticRes.status, 'static');

  // 2) Move Camera LEFT (scene blocks shift right +dx with depth parallax) -> passes 'left', rejects 'right'
  const leftB = createRgbaFrame(w, h, 80, 80, 80);
  paintTexturedBlock(leftB, w, 25, 18, 49, 38, 1, 1, 0);
  paintTexturedBlock(leftB, w, 68, 48, 94, 68, 2, 2, 0);
  paintTexturedBlock(leftB, w, 111, 80, 137, 100, 3, 3, 0);

  const leftC = createRgbaFrame(w, h, 80, 80, 80);
  paintTexturedBlock(leftC, w, 26, 18, 50, 38, 1, 2, 0);
  paintTexturedBlock(leftC, w, 70, 48, 96, 68, 2, 4, 0);
  paintTexturedBlock(leftC, w, 114, 80, 140, 100, 3, 6, 0);

  const leftPass = analyzeMovementSequence({ frames: [staticA, leftB, leftC], instruction: 'left' });
  assert.equal(leftPass.passed, true);
  assert.equal(leftPass.observedDirection, 'left');
  assert.equal(leftPass.depthStatus, '3d-parallax');

  const wrongDir = analyzeMovementSequence({ frames: [staticA, leftB, leftC], instruction: 'right' });
  assert.equal(wrongDir.passed, false);
  assert.equal(wrongDir.status, 'wrong_direction');

  // 3) Radial expansion (CLOSER vs FARTHER) across 4 corners around center
  const baseCorners = createRgbaFrame(w, h, 80, 80, 80);
  paintTexturedBlock(baseCorners, w, 22, 16, 48, 38, 1);
  paintTexturedBlock(baseCorners, w, 106, 16, 132, 38, 2);
  paintTexturedBlock(baseCorners, w, 22, 80, 48, 102, 3);
  paintTexturedBlock(baseCorners, w, 106, 80, 132, 102, 4);

  const expandedCorners = createRgbaFrame(w, h, 80, 80, 80);
  paintTexturedBlock(expandedCorners, w, 19, 14, 45, 36, 1, -3, -2);
  paintTexturedBlock(expandedCorners, w, 109, 14, 135, 36, 2, 3, -2);
  paintTexturedBlock(expandedCorners, w, 19, 82, 45, 104, 3, -3, 2);
  paintTexturedBlock(expandedCorners, w, 109, 82, 135, 104, 4, 3, 2);

  const closerPass = analyzeMovementSequence({
    frames: [baseCorners, expandedCorners],
    instruction: 'closer',
  });
  assert.equal(closerPass.passed, true);
  assert.equal(closerPass.observedDirection, 'closer');

  const fartherFailOnCloser = analyzeMovementSequence({
    frames: [baseCorners, expandedCorners],
    instruction: 'farther',
  });
  assert.equal(fartherFailOnCloser.passed, false);

  const fartherPass = analyzeMovementSequence({
    frames: [expandedCorners, baseCorners],
    instruction: 'farther',
  });
  assert.equal(fartherPass.passed, true);
  assert.equal(fartherPass.observedDirection, 'farther');
});

test('analyzePhotoScreenForensics distinguishes sharp real scenes from soft glare-veiled screen captures', () => {
  const w = 320;
  const h = 240;

  // 1) Genuine crisp outdoor photo: textured ground + deep shadows (lum down to ~4)
  const realBuf = createRgbaFrame(w, h, 96, 98, 102);
  paintTexturedBlock(realBuf, w, 10, 10, w - 10, h - 10, 5);
  paintRect(realBuf, w, 20, 150, 90, 210, 4, 4, 5);

  const realRes = analyzePhotoScreenForensics({ pixels: realBuf, width: w, height: h });
  assert.equal(realRes.supported, true);
  assert.equal(realRes.isFakeScreenPhoto, false);
  assert.equal(realRes.suspicionLevel, 'clear');
  assert.ok(realRes.score < 45);

  // 2) Fake screen capture: soft muted contrast, lifted shadows >= 15, horizontal tube light bars, dark bezel border
  const fakeBuf = createRgbaFrame(w, h, 105, 102, 100);
  paintRect(fakeBuf, w, 30, 140, 160, 220, 16, 16, 17); // lifted blacks (p5 >= 15)
  paintRect(fakeBuf, w, w - 5, 0, w, h, 10, 10, 10); // dark cropped right bezel
  // Horizontal ceiling tube reflection bar across top background
  paintRect(fakeBuf, w, 40, 24, 140, 26, 245, 245, 245);
  paintRect(fakeBuf, w, 170, 24, 260, 26, 245, 245, 245);

  const fakeRes = analyzePhotoScreenForensics({ pixels: fakeBuf, width: w, height: h });
  assert.equal(fakeRes.supported, true);
  assert.equal(fakeRes.isFakeScreenPhoto, true);
  assert.equal(fakeRes.suspicionLevel, 'high');
  assert.ok(fakeRes.score >= 70);

  // 3) Blown-out backlit glare screen capture (very soft hf, high p5 >= 25, >= 20% white screen glare haze)
  const glareBuf = createRgbaFrame(w, h, 130, 128, 126);
  paintRect(glareBuf, w, 0, 0, w, Math.floor(h * 0.3), 242, 243, 245); // blown-out top display glare
  const glareRes = analyzePhotoScreenForensics({ pixels: glareBuf, width: w, height: h });
  assert.equal(glareRes.supported, true);
  assert.equal(glareRes.isFakeScreenPhoto, true);
  assert.equal(glareRes.suspicionLevel, 'high');
  assert.ok(glareRes.score >= 70);
});
